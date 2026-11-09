import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { coachRequest, coachOps, CoachStream, habits, mergeCoachEvent, COACH_WEIGHT, splitSentences, noteText, NOTE_WORDS } from '../../src/renderer/agents/coach'
import { eventText, type CoachEvent } from '../../src/renderer/agents/board'
import { parseReply, noteGuard } from '../../src/renderer/agents/guards'
import { OWN_WORDS, FIGFMT } from '../../src/renderer/agents/prompts'
import { derive } from '../../src/shared/derive'
import type { BoardState, Op } from '../../src/shared/types'

const fx = <T>(f: string): T => JSON.parse(readFileSync(join(__dirname, '../fixtures/calls', f), 'utf8'))
type Row = { i: number; board: string; truncated: boolean; text: string }
type O = Omit<Op, 't'> & Record<string, unknown>
const ops = (...o: O[]): Op[] => o.map((x, i) => ({ ...x, t: i }) as Op)

/** the ops that rebuild a board the coach prompt printed (`#id kind on #parent (flags): text`, continuation lines belong to the card above) */
function opsFromBoard(board: string): { ops: Op[]; last: string } {
  const out: O[] = []
  let last = 'P'
  let cur: O | null = null
  const flush = () => {
    if (cur) out.push(cur)
    cur = null
  }
  const tail: O[] = []
  for (const line of board.split('\n')) {
    const m = line.match(/^#(\w+) (problem|question|\w+)(?: on #(\w+))?((?: \([^)]*\))*): ([\s\S]*)$/)
    if (m) {
      flush()
      const [, id, kind, parent, flags, text] = m
      last = id
      if (id === 'P') cur = { op: 'problem', text }
      else if (kind === 'question') {
        cur = { op: 'question', id, parent: parent ?? 'P', text: flags.includes('closed') ? '(closed)' : text }
        if (flags.includes('closed')) tail.push({ op: 'close', id, claim: text })
      } else {
        cur = { op: 'idea', id, on: parent ?? 'P', kind, text }
        if (flags.includes('struck out')) tail.push({ op: 'strike', id })
      }
    } else if (cur && /^ {3}it ran and printed: /.test(line)) tail.push({ op: 'out', id: last, out: line.replace(/^ {3}it ran and printed: /, '') })
    else if (cur && /^ {3}\(code, not run yet/.test(line)) continue
    else if (cur && 'text' in cur) cur.text += '\n' + line
  }
  flush()
  return { ops: ops(...out, ...tail), last }
}

const board = (...extra: O[]): BoardState =>
  derive(ops({ op: 'problem', text: 'find the longest substring without repeating characters in "abcabcbb"' }, ...extra))
const reply = (o: unknown) => JSON.stringify(o)
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length

describe('coachRequest', () => {
  it('is the prototype PROMPT with the board, the last 4 notes and the event', () => {
    const st = board({ op: 'question', id: 'u1', parent: 'P', text: 'what is a substring?' })
    const p = coachRequest({ type: 'placed', id: 'u1' }, st, ['one', 'two', 'three   four', 'five', 'six'])
    expect(p.startsWith('You are Flutter, a small ink butterfly who coaches on a learning board. Persona: Pólya + Po-Shen Loh + von Neumann + a Jane Street quant: very sharp, humble, warm, brief.\n')).toBe(true)
    expect(p).toContain('Never give the answer and never say where it lies. ' + OWN_WORDS + ' Give only local slope')
    expect(p).toContain('Phase now: gathering. gathering: ask for the unknown')
    expect(p).toContain('The board (questions organise ideas; each idea serves a question):\n#P problem: find the longest')
    expect(p).toContain('\n\nFlutter already said: "two"; "three four"; "five"; "six"\n\nEvent: The learner just wrote #u1 (question).\n\n')
    expect(p).toContain('Reply with only JSON {"phase":null,"moves":[]}.')
    expect(p.endsWith('also write a note)\n' + FIGFMT)).toBe(true)
  })
  it('says "nothing" when Flutter has not spoken', () => {
    expect(coachRequest({ type: 'problem' }, board(), [])).toContain('Flutter already said: nothing\n\n')
  })
})

describe('coachOps on the recorded replies', () => {
  const rows = fx<Row[]>('coach.json')
  it('every recorded coach reply yields ops that derive', () => {
    let notes = 0
    for (const r of rows) {
      const { ops: base, last } = opsFromBoard(r.board)
      const st = derive(base)
      const ev: CoachEvent = { type: last === 'P' ? 'problem' : 'placed', id: last === 'P' ? undefined : last }
      const out = coachOps(parseReply(r.text), ev, st, 1000)
      const before = st.notes.length
      const after = derive(base.concat(out))
      expect(after.notes.length - before, 'row ' + r.i).toBe(out.filter((o) => o.op === 'think' || o.op === 'redpen').length)
      for (const o of out) {
        expect(o.t).toBe(1000)
        if (o.op === 'think') {
          expect(st.nodes.has(o.at), 'row ' + r.i).toBe(true)
          expect(['warmer', 'colder', 'plain'], 'row ' + r.i).toContain(o.tone)
          if (o.text && !o.text.startsWith('That answers “')) {
            notes++
            expect(words(o.text), 'row ' + r.i).toBeLessThanOrEqual(NOTE_WORDS)
            for (const s of splitSentences(o.text, true).done) expect(noteGuard(s, st), 'row ' + r.i + ': ' + s).toBe(true)
          }
        }
        if (o.op === 'sig') expect(st.nodes.has(o.id)).toBe(true)
        if (o.op === 'redpen') expect(st.nodes.get(o.id)?.src).toBeTruthy()
        if (o.op === 'suggest') expect(st.nodes.get(o.id)).toMatchObject({ type: 'q', open: true })
        if (o.op === 'phase') expect(['gathering', 'exploring', 'building', 'resting', 'back']).toContain(o.p)
      }
    }
    // nearly every note survives the guards (the id leaks and off-board numbers lose a sentence, rarely the whole note)
    expect(notes).toBeGreaterThan(230)
  })
  it('a recorded red pen is a question now: with none of the learner\'s checks failing it is a plain note, never red, never a line (rows 48, 192)', () => {
    for (const i of [48, 192]) {
      const r = rows.find((x) => x.i === i)!
      const { ops: base, last } = opsFromBoard(r.board)
      const st = derive(base)
      const out = coachOps(parseReply(r.text), { type: 'placed', id: last }, st)
      expect(out.filter((o) => o.op === 'redpen').length, 'row ' + i).toBe(0)
      const after = derive(base.concat(out))
      expect(after.notes.some((n) => n.red), 'row ' + i).toBe(false)
      expect([...after.nodes.values()].some((n) => n.redl?.length), 'row ' + i).toBe(false)
    }
  })
})

describe('coachOps', () => {
  const st = board(
    { op: 'question', id: 'u1', parent: 'P', text: 'what is a substring?' },
    { op: 'idea', id: 'u2', on: 'u1', kind: 'example', text: 'abc has no repeats, length 3' },
    { op: 'idea', id: 'u3', on: 'u1', kind: 'attempt', text: 'def f(s):\n    best = 0\n    return best' }
  )
  const ev: CoachEvent = { type: 'placed', id: 'u2' }
  const ops0: Op[] = [
    { t: 1, op: 'problem', text: 'find the longest substring without repeats' },
    { t: 1, op: 'question', id: 'u1', parent: 'P', text: 'what is a substring?' },
    { t: 1, op: 'idea', id: 'u2', on: 'u1', kind: 'example', text: 'abc has no repeats, length 3' },
    { t: 1, op: 'idea', id: 'u3', on: 'u1', kind: 'attempt', text: 'def f(s):\n    best = 0\n    return best' }
  ]
  it('phase "look back" is ignored', () => {
    expect(coachOps({ phase: 'look back', moves: [] }, ev, st).filter((o) => o.op === 'phase')).toEqual([])
    expect(coachOps({ phase: 'exploring', moves: [] }, ev, st, 5)).toEqual([{ t: 5, op: 'phase', p: 'exploring' }])
    expect(coachOps({ phase: 'gathering', moves: [] }, ev, st)).toEqual([]) // already the phase
  })
  it('back before any answer card is refused', () => {
    expect(coachOps({ phase: 'back', moves: [] }, { type: 'allclosed' }, st)).toEqual([])
    const ans = board({ op: 'idea', id: 'u1', on: 'P', kind: 'answer', text: 'abc, 3' })
    expect(coachOps({ phase: 'back', moves: [] }, { type: 'answered', id: 'u1' }, ans, 1)).toEqual([{ t: 1, op: 'phase', p: 'back' }])
  })
  it('back after a struck-only answer is refused', () => {
    const s = board({ op: 'idea', id: 'u1', on: 'P', kind: 'answer', text: 'abc, 3' }, { op: 'strike', id: 'u1' })
    expect(coachOps({ phase: 'back', moves: [] }, { type: 'answered', id: 'u1' }, s)).toEqual([])
  })
  it('a note with "#u6" loses that sentence', () => {
    const out = coachOps({ moves: [{ do: 'note', about: '#u2', text: 'Keep the lever from #u6 in hand. What repeats first?', tone: 'warmer' }] }, ev, st, 2)
    expect(out).toEqual([{ t: 2, op: 'think', at: 'u2', text: 'What repeats first?', tone: 'warmer', red: false, fig: null }])
    expect(coachOps({ moves: [{ do: 'note', text: 'Look at #u6.' }] }, ev, st)).toEqual([]) // nothing left: dropped
  })
  it('resolves about: the named card, else the event target, else P', () => {
    const at = (about: unknown, e: CoachEvent) => (coachOps({ moves: [{ do: 'note', about, text: 'What repeats?' }] }, e, st)[0] as { at: string }).at
    expect(at('#u1', ev)).toBe('u1')
    expect(at('u3', ev)).toBe('u3')
    expect(at('#u99', ev)).toBe('u2')
    expect(at(undefined, { type: 'hint', id: 'u77' })).toBe('P')
  })
  it('the cap is 25 words (Eric\'s decision, 2026-11-08; the prototype said 18), and the prompt says so', () => {
    expect(NOTE_WORDS).toBe(25)
    const p = coachRequest({ type: 'problem' }, st, [])
    expect(p).toContain('"text":"<=25 words, may use $latex$"')
    expect(p).not.toContain('<=18 words')
  })
  it('cuts a note to 25 words at a word boundary and coerces an unknown tone to plain', () => {
    const w = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twentyone twentytwo twentythree twentyfour twentyfive twentysix twentyseven'.split(' ')
    const o = coachOps({ moves: [{ do: 'note', text: w.join(' ') + '.', tone: 'loud' }] }, ev, st)[0] as { text: string; tone: string }
    expect(o.text).toBe(w.slice(0, 25).join(' '))
    expect(o.tone).toBe('plain')
  })
  it('keeps a 25-word note whole, which 18 words would have cut', () => {
    const t = 'Warmer. Your first pick keeps its share. Where does the other share go once the host opens all the other doors?'
    expect(t.split(/\s+/).length).toBe(21)
    expect(noteText(t, st)).toBe(t)
  })
  it('ends the note before a later sentence that would pass 25 words, instead of cutting it in half', () => {
    expect(noteText('Warmer. Your first pick keeps its share. Where does the other share go once the host opens all the other doors? And what if there were a hundred?', st))
      .toBe('Warmer. Your first pick keeps its share. Where does the other share go once the host opens all the other doors?')
  })
  it('never cuts inside $…$ maths', () => {
    expect(noteText('a b c d e f g h i j k l m n o p q r s t u v w x $y + z = w$ now.', st)).toBe('a b c d e f g h i j k l m n o p q r s t u v w x')
  })
  it('attaches the card picture only with picture:true and only when the card has one', () => {
    const fig = { w: 100, h: 50, els: [{ t: 'dot' as const, cx: 5, cy: 5 }] }
    const s = board({ op: 'idea', id: 'u1', on: 'P', kind: 'example', text: 'abc has no repeats, length 3', fig })
    const m = (picture: boolean, about = '#u1') => coachOps({ moves: [{ do: 'note', about, text: 'See it.', picture }] }, ev, s)[0] as { fig: unknown }
    expect(m(true).fig).toEqual(fig)
    expect(m(false).fig).toBeNull()
    expect(m(true, '#P').fig).toBeNull()
  })
  it('red pen: a question, a plain note when none of the learner\'s checks fails on the card; never a line', () => {
    const rp = (about: string, line: string, text = 'What does your own example say it should give?') => coachOps({ moves: [{ do: 'redpen', about, line, text }] }, ev, st, 3)
    expect(rp('#u3', '  best = 0')).toEqual([{ t: 3, op: 'think', at: 'u3', text: 'What does your own example say it should give?', tone: 'plain', red: false, fig: null }])
    expect(rp('#u2', 'abc')).toMatchObject([{ op: 'think', at: 'u2', tone: 'plain', red: false }])
    // the line he names is never underlined
    expect(derive([...ops0, ...rp('#u3', '  best = 0')]).nodes.get('u3')!.redl).toBeUndefined()
  })
  it('red pen: red only while one of the learner\'s own checks is failing on that card, and still no line', () => {
    const fails: Op[] = [
      ...ops0,
      { t: 2, op: 'idea', id: 'u4', on: 'u1', kind: 'counter', text: "f('ab') → 2" },
      { t: 3, op: 'redpen', id: 'u3', line: 'def f(s):', text: "your counter: f('ab') gives 0, not 2", from: 'u4', test: "f('ab')", result: '0', want: '2' }
    ]
    const s2 = derive(fails)
    const out = coachOps({ moves: [{ do: 'redpen', about: '#u3', line: '    best = 0', text: 'Which of your examples does this disagree with?' }] }, ev, s2, 4)
    expect(out).toEqual([{ t: 4, op: 'redpen', id: 'u3', line: '', text: 'Which of your examples does this disagree with?' }])
    const after = derive([...fails, ...out])
    expect(after.notes.at(-1)).toMatchObject({ red: true, tone: 'red pen' })
    // only the learner's check underlines: no line of his
    expect(after.nodes.get('u3')!.redl).toBeUndefined()
  })
  it('red pen: never an input, a test or an id; off-board numbers are cut as in a note', () => {
    const rp = (text: string) => coachOps({ moves: [{ do: 'redpen', about: '#u3', line: 'best = 0', text }] }, ev, st)
    for (const bad of ['Run f("abcd").', 'Try n = 3: you counted three ways.', 'Set s = "aa".', 'It returns 0, not 4.', 'Compare with #u6.', 'Your #P says longest.', 'See #u2.', '  ']) expect(rp(bad), bad).toEqual([])
    expect(rp('Run f("abcd"). What did your own example say?')).toMatchObject([{ op: 'think', text: 'What did your own example say?' }])
  })
  it('the prompt asks for no test, no counterexample and no line in a red pen', () => {
    const p = coachRequest({ type: 'placed', id: 'u3' }, st, [])
    expect(p).toContain('{"do":"redpen","about":"#id","text":"<=16 words: a question that sends them back to their own examples; never an input, a test or the line"}')
    expect(p).not.toMatch(/counterexample that breaks|failing test|the exact wrong line|"line":/)
  })
  it('sketch: a think with the figure, labels with off-board numbers removed and long labels in the caption', () => {
    const figure = { w: 200, h: 100, els: [{ t: 'text', x: 10, y: 20, s: 'len 3' }, { t: 'text', x: 10, y: 40, s: 'len 7' }, { t: 'text', x: 10, y: 60, s: 'a label that is much longer than thirty-two characters' }], caption: 'abc' }
    const [o] = coachOps({ moves: [{ do: 'sketch', about: '#u2', figure }] }, ev, st, 4) as Array<Extract<Op, { op: 'think' }>>
    expect(o).toMatchObject({ op: 'think', at: 'u2', text: '' })
    expect(o.fig!.els.map((e) => (e as { s: string }).s)).toEqual(['len 3'])
    expect(o.fig!.caption).toBe('abc. a label that is much longer than thirty-two characters.')
    expect(coachOps({ moves: [{ do: 'sketch', about: '#u2', figure: { w: 1 } }] }, ev, st)).toEqual([])
  })
  it('insight: a ! on the card', () => {
    expect(coachOps({ moves: [{ do: 'insight', about: '#u2' }] }, ev, st, 6)).toEqual([{ t: 6, op: 'sig', id: 'u2', ch: '!' }])
  })
  it('suggest_close lands on an open question and adds a note when he wrote none', () => {
    const out = coachOps({ moves: [{ do: 'suggest_close', q: '#P', claim: 'a run with no repeats', about: '#u2' }] }, ev, st, 7)
    expect(out).toEqual([
      { t: 7, op: 'suggest', id: 'u1', claim: 'a run with no repeats' },
      { t: 7, op: 'think', at: 'u1', text: 'That answers “what is a substring?”. Close it in your words, or take the suggestion under it.', tone: 'warmer', red: false, fig: null }
    ])
    const two = coachOps({ moves: [{ do: 'note', text: 'Yes.' }, { do: 'suggest_close', q: '#u1', claim: 'a run' }] }, ev, st)
    expect(two.map((o) => o.op)).toEqual(['think', 'suggest'])
    const closed = board({ op: 'question', id: 'u1', parent: 'P', text: 'q' }, { op: 'close', id: 'u1', claim: 'c' })
    expect(coachOps({ moves: [{ do: 'suggest_close', q: '#u1', claim: 'x' }] }, { type: 'placed' }, closed)).toEqual([])
  })
  it('takes at most 2 moves and ignores junk', () => {
    const m = { do: 'insight', about: '#u2' }
    expect(coachOps({ moves: [m, m, m] }, ev, st).length).toBe(2)
    for (const r of [null, 'x', 3, [], { moves: 'no' }, { moves: [null, 5, { do: 'dance' }] }]) expect(coachOps(r, ev, st)).toEqual([])
  })
})

describe('splitSentences', () => {
  it('ends a sentence at . ? ! followed by space or a closing quote, never inside $…$ or after e.g./i.e.', () => {
    expect(splitSentences('Yes. Is $a. b$ odd? Try e.g. two. Then', false)).toEqual({ done: ['Yes.', 'Is $a. b$ odd?', 'Try e.g. two.'], rest: 'Then' })
    expect(splitSentences('He said “stop.” Then go!', true)).toEqual({ done: ['He said “stop.”', 'Then go!'], rest: '' })
    expect(splitSentences('Pi is 3.14. ok', false).done).toEqual(['Pi is 3.14.'])
    expect(splitSentences('Wait.', false)).toEqual({ done: [], rest: 'Wait.' })
  })
})

describe('CoachStream', () => {
  const st = board({ op: 'question', id: 'u1', parent: 'P', text: 'what is a substring?' })
  const chunks = (s: string, k = 3) => Array.from({ length: Math.ceil(s.length / k) }, (_, i) => s.slice(i * k, i * k + k))
  it('CoachStream emits sentence 1 before the reply ends and never emits a guarded sentence', () => {
    const text = reply({ phase: null, moves: [{ do: 'note', about: '#u1', text: 'Good "start". Recall #u6 here. What repeats first in abcabcbb?', tone: 'warmer', picture: false }] })
    const cs = new CoachStream({ type: 'placed', id: 'u1' }, st)
    const got: Array<[string, number]> = []
    const ds = chunks(text)
    let k = 0
    cs.onSentence((s) => got.push([s, k]))
    for (; k < ds.length; k++) cs.push(ds[k])
    expect(got.map((g) => g[0])).toEqual(['Good "start".', 'What repeats first in abcabcbb?'])
    expect(got[0][1]).toBeLessThan(ds.length - 10)
    expect(cs.about).toBe('u1')
    expect(cs.tone).toBe('warmer')
    const out = cs.finish(100)
    expect(out).toEqual([{ t: 100, op: 'think', at: 'u1', text: 'Good "start". What repeats first in abcabcbb?', tone: 'warmer', red: false, fig: null }])
    expect(cs.shown).toEqual(['Good "start".', 'What repeats first in abcabcbb?'])
  })
  it('streams only the first note, waits for "do", and gives the same text as the final reply on every recorded row', () => {
    const rows = fx<Row[]>('coach.json')
    for (const r of rows) {
      const { ops: base, last } = opsFromBoard(r.board)
      const s = derive(base)
      const ev: CoachEvent = { type: 'placed', id: last }
      const cs = new CoachStream(ev, s)
      const seen: string[] = []
      cs.onSentence((x) => seen.push(x))
      for (const d of chunks(r.text, 7)) cs.push(d)
      const out = cs.finish(1)
      const r0 = parseReply(r.text) as { moves?: Array<{ do?: string; text?: string }> }
      const note = (r0.moves ?? []).slice(0, 2).find((m) => m && m.do === 'note')
      const want = note ? noteText(String(note.text ?? ''), s) : ''
      // the streamed sentences are the final note, once each, in order
      expect(seen.join(' '), 'row ' + r.i).toBe(want)
      expect(out, 'row ' + r.i).toEqual(coachOps(parseReply(r.text), ev, s, 1))
    }
  })
  it('a redpen text before the note is not streamed; a note whose "do" comes after its text streams once "do" arrives', () => {
    const cs = new CoachStream({ type: 'placed', id: 'u1' }, st)
    const seen: string[] = []
    cs.onSentence((x) => seen.push(x))
    cs.push('```json\n{"moves":[{"text":"Break it. Now.","do":"redpen","about":"#u1","line":"x"},{"text":"Look again. What')
    expect(seen).toEqual([])
    cs.push(' repeats?","do":"note"}]}\n```')
    expect(seen).toEqual(['Look again.', 'What repeats?'])
  })
  it('waits while "do" is still being written', () => {
    const cs = new CoachStream({ type: 'placed', id: 'u1' }, st)
    const seen: string[] = []
    cs.onSentence((x) => seen.push(x))
    cs.push('{"moves":[{"text":"Look again. Now","do":"no')
    expect(seen).toEqual([])
    cs.push('te"')
    expect(seen).toEqual(['Look again.', 'Now'])
  })
  it('keeps what it showed when the final reply does not parse', () => {
    const cs = new CoachStream({ type: 'placed', id: 'u1' }, st)
    cs.push('{"moves":[{"do":"note","about":"#u1","text":"Look again. What rep')
    expect(cs.shown).toEqual(['Look again.'])
    expect(cs.finish(9)).toEqual([{ t: 9, op: 'think', at: 'u1', text: 'Look again.', tone: 'plain', red: false, fig: null }])
    const empty = new CoachStream({ type: 'placed', id: 'u1' }, st)
    empty.push('sorry')
    expect(empty.finish()).toEqual([])
  })
})

describe('habits (offline)', () => {
  const thinks = (o: Op[]) => o.filter((x) => x.op === 'think').map((x) => (x as { text: string }).text)
  it('habits gives the problem note once', () => {
    const st = board()
    const once = new Set<string>()
    const a = habits({ type: 'problem' }, st, once, 1)
    expect(a).toEqual([{ t: 1, op: 'think', at: 'P', text: 'What is the unknown? What are you given? Try the smallest case you can.', tone: null, red: false, fig: null }])
    expect(habits({ type: 'problem' }, st, once, 2)).toEqual([])
  })
  it('rotates the hint rungs of the phase', () => {
    const st = board({ op: 'phase', p: 'building' }, { op: 'question', id: 'u1', parent: 'P', text: 'q' })
    const once = new Set<string>()
    const h = () => habits({ type: 'hint', id: 'u1' }, st, once)[0] as { text: string; at: string; tone: string }
    expect(h()).toMatchObject({ at: 'u1', tone: 'hint', text: 'Test the edge cases: empty, one item, duplicates.' })
    expect(h().text).toBe('Which line would you bet is wrong?')
    expect(h().text).toBe('Test the edge cases: empty, one item, duplicates.')
  })
  it('ran: an error points at the line; a clean run asks for edge cases and leaves gathering', () => {
    const err = board({ op: 'idea', id: 'u1', on: 'P', kind: 'attempt', text: 'print(x)' }, { op: 'out', id: 'u1', out: 'NameError: x', err: true })
    expect(habits({ type: 'ran', id: 'u1' }, err, new Set())).toMatchObject([{ op: 'think', at: 'u1', text: 'It stops here: NameError: x. Which line does it point at?', tone: 'colder' }])
    const ok = board({ op: 'idea', id: 'u1', on: 'P', kind: 'attempt', text: 'print(1)' }, { op: 'out', id: 'u1', out: '1' })
    expect(habits({ type: 'ran', id: 'u1' }, ok, new Set()).map((o) => o.op)).toEqual(['think', 'phase'])
  })
  it('answered, subclosed and allclosed each have their line', () => {
    const st = board({ op: 'idea', id: 'u1', on: 'P', kind: 'answer', text: '3' })
    expect(thinks(habits({ type: 'answered', id: 'u1' }, st, new Set()))).toEqual(['Your answer. Check it on your examples, then look back: what was the one move that made it work?'])
    expect(thinks(habits({ type: 'subclosed', id: 'u1' }, st, new Set()))).toEqual(['That settles one part. What is the next question between you and the answer?'])
    expect(thinks(habits({ type: 'allclosed' }, st, new Set()))).toEqual(['Look back. What was the one idea that made it work? Where else would it work?'])
  })
  it('placed: first question, first example, code attempt, counter, reframing, each once', () => {
    const st = board(
      { op: 'question', id: 'u1', parent: 'P', text: 'q' },
      { op: 'idea', id: 'u2', on: 'u1', kind: 'example', text: 'abc' },
      { op: 'idea', id: 'u3', on: 'u1', kind: 'attempt', text: 'def f():\n  pass' },
      { op: 'idea', id: 'u4', on: 'u1', kind: 'counter', text: 'aa' },
      { op: 'idea', id: 'u5', on: 'u1', kind: 'reframing', text: 'it is a window' }
    )
    const once = new Set<string>()
    const p = (id: string) => habits({ type: 'placed', id }, st, once)
    expect(thinks(p('u1'))).toEqual(['Good question. What would answering it give you?'])
    expect(p('u1')).toEqual([])
    expect(thinks(p('u2'))).toEqual(['A concrete case. What do you notice in it?'])
    expect(p('u3').map((o) => o.op)).toEqual(['phase', 'think'])
    expect(thinks(p('u4'))).toEqual(['A counterexample is a gift. Which question does it raise?'])
    expect(p('u5').map((o) => o.op)).toEqual(['sig', 'think'])
    expect(p('u5').map((o) => o.op)).toEqual(['sig', 'think']) // a reframing always gets its word
  })
  it('three tries and no checks is colder; a passing check invites closing the question', () => {
    const st = board(
      { op: 'question', id: 'u1', parent: 'P', text: 'q' },
      { op: 'idea', id: 'u2', on: 'u1', kind: 'conjecture', text: 'a' },
      { op: 'idea', id: 'u3', on: 'u1', kind: 'conjecture', text: 'b' },
      { op: 'idea', id: 'u4', on: 'u1', kind: 'conjecture', text: 'c' }
    )
    expect(habits({ type: 'placed', id: 'u4' }, st, new Set())).toMatchObject([{ at: 'u1', tone: 'colder', text: 'Several tries and no checks yet. What is each attempt really asking?' }])
    const ck = board({ op: 'question', id: 'u1', parent: 'P', text: 'q' }, { op: 'idea', id: 'u2', on: 'u1', kind: 'conjecture', text: 'a' }, { op: 'idea', id: 'u3', on: 'u1', kind: 'check', text: 'works on abc ✓' })
    const fxs: { select?: string } = {}
    expect(thinks(habits({ type: 'placed', id: 'u3' }, ck, new Set(), 0, fxs))).toEqual(['That check holds. Can you close this question? Write “claim: …” in your own words.'])
    expect(fxs.select).toBe('u1') // the prototype also selected the question (a Pen action: the coordinator does it)
    const none: { select?: string } = {}
    habits({ type: 'placed', id: 'u4' }, st, new Set(), 0, none)
    expect(none.select).toBeUndefined()
  })
})

describe('the coach queue', () => {
  it('has the weight order answered > allclosed > subclosed > closed > ran > hint > placed > problem', () => {
    const order = ['answered', 'allclosed', 'subclosed', 'closed', 'ran', 'hint', 'placed', 'problem'] as const
    for (let i = 1; i < order.length; i++) expect(COACH_WEIGHT[order[i - 1]]).toBeGreaterThan(COACH_WEIGHT[order[i]])
  })
  it('queue merges placed+ran into one queued ran listing both targets', () => {
    const st = board(
      { op: 'idea', id: 'u1', on: 'P', kind: 'example', text: 'abc' },
      { op: 'idea', id: 'u2', on: 'P', kind: 'attempt', text: 'print(1)' },
      { op: 'out', id: 'u2', out: '1' }
    )
    let q: CoachEvent | null = null
    q = mergeCoachEvent(q, { type: 'placed', id: 'u1' })
    q = mergeCoachEvent(q, { type: 'ran', id: 'u2' })
    expect(q).toEqual({ type: 'ran', id: 'u2', also: [{ type: 'placed', id: 'u1' }] })
    const t = eventText(q, st)
    expect(t).toContain('#u2')
    expect(t).toContain('#u1')
    expect(t).toBe('The learner ran #u2. Output: 1 They also just wrote #u1.')
  })
  it('keeps the latest of the highest weight, lists every placed target, and never lists the winner itself', () => {
    let q: CoachEvent | null = null
    for (const e of [{ type: 'placed', id: 'u1' }, { type: 'placed', id: 'u2' }, { type: 'hint', id: 'u2' }, { type: 'placed', id: 'u3' }, { type: 'placed', id: 'u1' }] as CoachEvent[]) q = mergeCoachEvent(q, e)
    expect(q).toEqual({ type: 'hint', id: 'u2', also: [{ type: 'placed', id: 'u1' }, { type: 'placed', id: 'u3' }] })
    expect(mergeCoachEvent(null, { type: 'problem' })).toEqual({ type: 'problem' })
    expect(mergeCoachEvent({ type: 'ran', id: 'u2' }, { type: 'ran', id: 'u2' })).toEqual({ type: 'ran', id: 'u2', also: [] })
    const st = board({ op: 'idea', id: 'u1', on: 'P', kind: 'example', text: 'abc' }, { op: 'idea', id: 'u2', on: 'P', kind: 'example', text: 'abd' })
    expect(eventText(mergeCoachEvent({ type: 'placed', id: 'u1' }, { type: 'placed', id: 'u2' }), st)).toBe('The learner just wrote #u2 (example). They also just wrote #u1.')
  })
  describe('nothing outranked is dropped silently', () => {
    const st = board(
      { op: 'question', id: 'u1', parent: 'P', text: 'what is a substring?' },
      { op: 'idea', id: 'u2', on: 'u1', kind: 'attempt', text: 'print(len("abc"))' },
      { op: 'out', id: 'u2', out: '3\n' },
      { op: 'idea', id: 'u3', on: 'P', kind: 'answer', text: 'abc, 3' },
      { op: 'idea', id: 'u4', on: 'u1', kind: 'attempt', text: 'print(x)' },
      { op: 'out', id: 'u4', out: 'NameError: x', err: true },
      { op: 'question', id: 'u5', parent: 'P', text: 'is it unique?' },
      { op: 'close', id: 'u5', claim: 'no' }
    )
    const merged = (...es: CoachEvent[]) => es.reduce<CoachEvent | null>((q, e) => mergeCoachEvent(q, e), null)!
    it('queued ran u2 + answered u3 → answered u3 whose text still mentions u2’s run', () => {
      const q = merged({ type: 'ran', id: 'u2' }, { type: 'answered', id: 'u3' })
      expect(q).toEqual({ type: 'answered', id: 'u3', also: [{ type: 'ran', id: 'u2' }] })
      const t = eventText(q, st)
      expect(t.startsWith('The learner wrote #u3 as their answer to the whole problem.')).toBe(true)
      expect(t.endsWith(' They also ran #u2: it printed 3.')).toBe(true)
    })
    it('an error run, a hint, a closed and a subclosed each keep their line, in the order they were outranked', () => {
      const q = merged({ type: 'hint', id: 'u1' }, { type: 'ran', id: 'u4' }, { type: 'closed', id: 'u5' }, { type: 'placed', id: 'u2' }, { type: 'subclosed', id: 'u1' }, { type: 'answered', id: 'u3' })
      expect(q.type).toBe('answered')
      expect(q.also).toEqual([
        { type: 'hint', id: 'u1' }, { type: 'ran', id: 'u4' }, { type: 'placed', id: 'u2' }, { type: 'closed', id: 'u5' }, { type: 'subclosed', id: 'u1' }
      ])
      expect(eventText(q, st).startsWith(eventText({ type: 'answered', id: 'u3' }, st) + ' They also')).toBe(true)
      expect(eventText(q, st)).toContain(
        ' They also asked for a hint on #u1. They also ran #u4: Error: NameError: x. They also just wrote #u2. They also closed #u5 with the claim "no". They also closed #u1.'
      )
    })
    it('a lighter event arriving later is kept too', () => {
      const q = merged({ type: 'allclosed' }, { type: 'hint' }, { type: 'problem' })
      expect(q).toEqual({ type: 'allclosed', also: [{ type: 'hint' }, { type: 'problem' }] })
      expect(eventText(q, st)).toBe(eventText({ type: 'allclosed' }, st) + ' They also asked for a hint on #P. They also just wrote the problem.')
    })
  })
})
