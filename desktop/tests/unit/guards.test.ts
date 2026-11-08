import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseReply, hasInternalId, keepsMeaning, boardNumbers, leakFree, noteGuard, normFig, figIssues, worthDrawing, leadIdea, METHOD_WORDS } from '../../src/renderer/agents/guards'
import { derive } from '../../src/shared/derive'
import type { BoardNode, BoardState, Fig, Op } from '../../src/shared/types'

const fx = <T>(f: string): T => JSON.parse(readFileSync(join(__dirname, '../fixtures/calls', f), 'utf8'))

/** a state rebuilt from the "#id kind on #parent: text" lines the coach prompt printed (continuation lines belong to the card above) */
function stateFromBoard(board: string): BoardState {
  const st = derive([])
  let last: BoardNode | null = null
  for (const line of board.split('\n')) {
    const m = line.match(/^#(\w+) (problem|question|\w+)(?: on #\w+)?(?: \([^)]*\))*: ([\s\S]*)$/)
    if (m) {
      const type = m[1] === 'P' ? 'P' : m[2] === 'question' ? 'q' : 'i'
      last = { id: m[1], type, text: m[3], vis: true } as BoardNode
      st.nodes.set(last.id, last)
      st.order.push(last.id)
    } else if (last) last.text += '\n' + line
  }
  return st
}

const ops = (...o: Array<Omit<Op, 't'> & Record<string, unknown>>): Op[] => o.map((x, i) => ({ ...x, t: i }) as Op)
const board = (...extra: Array<Omit<Op, 't'> & Record<string, unknown>>) =>
  derive(ops({ op: 'problem', text: 'find the longest substring without repeating characters in a string of 26 letters' }, ...extra))

describe('parseReply', () => {
  it('returns null for "", "sorry", "{" and never throws', () => {
    expect(parseReply('')).toBeNull()
    expect(parseReply('sorry')).toBeNull()
    expect(parseReply('{')).toBeNull()
    expect(parseReply('{"a":')).toBeNull()
    expect(parseReply(undefined as unknown as string)).toBeNull()
  })
  it('takes the first [ or { to the last ] or }', () => {
    expect(parseReply('here you go: {"a":1} thanks')).toEqual({ a: 1 })
    expect(parseReply('[1,2]')).toEqual([1, 2])
  })
  it('parses the recorded row with the stray "}" key', () => {
    const rows = fx<Array<{ i: number; text: string }>>('coach.json')
    const r = rows.find((x) => x.i === 274)!
    const j = parseReply(r.text) as { moves: Array<Record<string, unknown>> }
    expect(j.moves[1]['}']).toBeNull()
    expect(j.moves[1].do).toBe('suggest_close')
  })
  it('parses every recorded reply of every role', () => {
    for (const f of ['coach.json', 'shape.json', 'visualizer.json', 'drawings.json'])
      for (const r of fx<Array<{ text: string }>>(f)) expect(parseReply(r.text), f).not.toBeNull()
  })
})

describe('keepsMeaning on the recorded Scribe rows', () => {
  const rows = fx<Array<{ i: number; raw: string | null; next: string | null; expected: boolean | null }>>('scribe.json')
  it('has every Scribe row', () => expect(rows.length).toBe(163))
  it('gives the prototype’s accept/reject on every one', () => {
    // 5 rows were cut at 6000 characters by the log before the raw line: they cannot be checked
    const whole = rows.filter((r) => r.raw !== null)
    expect(rows.length - whole.length).toBe(5)
    for (const r of whole) expect(keepsMeaning(r.raw!, r.next as string), 'row ' + r.i + ': ' + r.raw).toBe(r.expected)
    expect(whole.some((r) => r.expected) && whole.some((r) => !r.expected)).toBe(true) // both outcomes are exercised
  })
  it('rejects empty and non-string replies', () => {
    expect(keepsMeaning('a 1', '')).toBe(false)
    expect(keepsMeaning('a 1', null as unknown as string)).toBe(false)
  })
})

describe('noteGuard', () => {
  const coach = fx<Array<{ i: number; board: string; truncated: boolean; text: string }>>('coach.json')
  const notes: Array<{ i: number; text: string; st: BoardState; truncated: boolean }> = []
  for (const r of coach) {
    const j = parseReply(r.text) as { moves?: Array<{ do?: string; text?: string }> } | null
    const st = stateFromBoard(r.board)
    for (const m of j?.moves ?? []) if (m.do === 'note' && typeof m.text === 'string') notes.push({ i: r.i, text: m.text, st, truncated: r.truncated })
  }
  const leaks = notes.filter((n) => /#/.test(n.text))
  const rejected = notes.filter((n) => !noteGuard(n.text, n.st))

  it('found the recorded notes and the 4 id leaks', () => {
    expect(notes.length).toBe(269)
    expect(leaks.length).toBe(4)
  })
  it('rejects the 4 recorded id leaks', () => {
    for (const n of leaks) expect(noteGuard(n.text, n.st), n.text).toBe(false)
  })
  it('passes the other recorded coach notes, and rejects exactly the listed ones', () => {
    // notes whose board the log cut at 6000 characters cannot be judged on numbers: left out of the rate
    const others = notes.filter((n) => !leaks.includes(n) && !n.truncated)
    const bad = others.filter((n) => !noteGuard(n.text, n.st))
    // eslint-disable-next-line no-console
    if (process.env.SHOW_REJECTED) console.log(bad.map((n) => n.i + ' ' + n.text).join('\n'))
    // Rate is 95.5% (11 of 247 rejected): 8 are numbers that are not small case parameters ("n=100", "n=40", "0.01", counts),
    // 1 is "n = 1, 2, 3" (only the first is a parameter), 2 are method names the board never said (two pointers).
    expect(bad.map((n) => n.i)).toEqual([72, 199, 369, 390, 392, 393, 394, 430, 561, 621, 650])
    expect(1 - bad.length / others.length).toBeGreaterThanOrEqual(0.955)
    expect(rejected.length).toBe(leaks.length + bad.length)
  })

  it('rejects an id, written with # or as a standalone uN', () => {
    const st = board({ op: 'question', id: 'u1', parent: 'P', text: 'what is a substring?' })
    expect(noteGuard('Look at #u1 again.', st)).toBe(false)
    expect(noteGuard('Look at u1 again.', st)).toBe(false)
    expect(noteGuard('Your #P is clear.', st)).toBe(false)
    // an id that is not on the board is just as internal (undone or deleted cards)
    const three = board({ op: 'idea', id: 'u1', on: 'P', kind: 'example', text: 'abcabcbb gives 3' })
    expect(three.nodes.has('u3')).toBe(false)
    expect(boardNumbers(three).has('3')).toBe(true)
    expect(noteGuard('Look at #u3.', three)).toBe(false)
    expect(noteGuard('Look at #q2 again.', three)).toBe(false)
    expect(noteGuard('Look at u3 again.', three)).toBe(false)
    expect(noteGuard('A C# example with 3.', three)).toBe(true)
    expect(noteGuard('What does P look like for a short string?', st)).toBe(true)
    expect(noteGuard('Which of the unit cases?', st)).toBe(true)
  })
  it('rejects a method name the board does not say, case-insensitively and on whole words', () => {
    const plainBoard = board()
    expect(noteGuard('Try two pointers here.', plainBoard)).toBe(false)
    expect(noteGuard('Try TWO POINTERS here.', plainBoard)).toBe(false)
    expect(noteGuard('What about a Sliding   Window?', plainBoard)).toBe(false)
    expect(noteGuard('Is dp worth it?', plainBoard)).toBe(false)
    expect(noteGuard('A greedy choice, perhaps?', plainBoard)).toBe(false)
    const said = board({ op: 'idea', id: 'u1', on: 'P', kind: 'conjecture', text: 'maybe two pointers work' })
    expect(noteGuard('Try two pointers here.', said)).toBe(true)
    // whole words only
    expect(noteGuard('The greedyish mood, an inductionless day.', plainBoard)).toBe(true)
    expect(METHOD_WORDS).toContain('pigeonhole')
    expect(METHOD_WORDS).toContain('sliding window')
  })
  it('rejects a number the board lacks, and lets one the board has (including the learner’s own)', () => {
    const st = board({ op: 'idea', id: 'u1', on: 'P', kind: 'example', text: 'abcabcbb gives 3' })
    expect(noteGuard('Is 3 really the longest?', st)).toBe(true)
    expect(noteGuard('Is 26 the bound? Yes, 26 letters.', st)).toBe(true)
    expect(noteGuard('Try $n=100$ next.', st)).toBe(false)
    expect(noteGuard('Check the 7 cases.', st)).toBe(false)
    const ran = board({ op: 'idea', id: 'u1', on: 'P', kind: 'attempt', text: 'x = 1\nprint(x)' }, { op: 'out', id: 'u1', out: '42' })
    expect(noteGuard('It printed 42, as you wrote.', ran)).toBe(true)
    const claim = board({ op: 'question', id: 'u1', parent: 'P', text: 'why?' }, { op: 'close', id: 'u1', claim: 'it is 17' })
    expect(noteGuard('So 17 it is.', claim)).toBe(true)
  })
  it('lets a small case parameter through, and nothing else off the board', () => {
    const st = board()
    expect(noteGuard('Try n = 4.', st)).toBe(true)
    expect(noteGuard('Try $n=4$ by hand.', st)).toBe(true)
    expect(noteGuard('What if k is 5?', st)).toBe(true)
    expect(noteGuard('The answer is 8.', st)).toBe(false)
    expect(noteGuard('Try n = 40.', st)).toBe(false)
    expect(noteGuard('Try n = 4 and get 9.', st)).toBe(false)
    expect(noteGuard('What do 1, 2 and 3 give?', st)).toBe(false)
    expect(noteGuard('Try n = 13.', st)).toBe(false)
  })
  it('passes an ordinary sentence', () => {
    expect(noteGuard('Good. What is the smallest case you can check by hand?', board())).toBe(true)
  })
})

describe('boardNumbers and leakFree', () => {
  const st = board(
    { op: 'idea', id: 'u1', on: 'P', kind: 'example', text: 'abcabcbb gives 3' },
    { op: 'idea', id: 'u2', on: 'P', kind: 'attempt', text: 'print(7)' },
    { op: 'out', id: 'u2', out: '7' },
    { op: 'question', id: 'u3', parent: 'P', text: 'why 12?' },
    { op: 'close', id: 'u3', claim: 'because 4.5' }
  )
  it('collects every digit run on the board', () => {
    const have = boardNumbers(st)
    for (const d of ['26', '3', '7', '12', '4', '5']) expect(have.has(d), d).toBe(true)
    expect(have.has('99')).toBe(false)
  })
  it('drops figure text with an off-board number and keeps the rest', () => {
    const fig: Fig = {
      w: 100, h: 60,
      els: [
        { t: 'text', x: 5, y: 10, s: 'gives 3' },
        { t: 'text', x: 5, y: 30, s: 'wins 2 of 3' },
        { t: 'text', x: 5, y: 40, s: 'a plain label' },
        { t: 'line', x1: 0, y1: 0, x2: 9, y2: 9 },
        { t: 'text', x: 5, y: 50, s: 99 }
      ],
      caption: 'c'
    }
    const f = leakFree(fig, st)
    expect(f.els.map((e) => (e.t === 'text' ? String(e.s) : e.t))).toEqual(['gives 3', 'a plain label', 'line'])
    expect(f.caption).toBe('c')
    expect(fig.els.length).toBe(5) // the input is not changed
  })
})

describe('normFig and figIssues', () => {
  it('moves labels over 32 characters into the caption', () => {
    const f = normFig({ w: 100, h: 50, caption: 'Two staircases', els: [{ t: 'text', x: 1, y: 12, s: 'this label is far longer than thirty-two characters' }, { t: 'text', x: 1, y: 30, s: 'ok' }] })
    expect(f.els.length).toBe(1)
    expect(f.caption).toBe('Two staircases. this label is far longer than thirty-two characters.')
  })
  it('leaves a figure with no long label, and a non-figure, alone', () => {
    const f: Fig = { w: 10, h: 10, els: [{ t: 'text', x: 1, y: 12, s: 'ok' }] }
    expect(normFig(f)).toBe(f)
    expect(normFig(null as unknown as Fig)).toBeNull()
  })
  it('gives 0 for a clean figure, and for a label on a line that tidying moves clear', () => {
    const clean: Fig = { w: 200, h: 100, els: [{ t: 'rect', x: 10, y: 40, w: 40, h: 20 }, { t: 'text', x: 100, y: 20, s: 'a' }] }
    expect(figIssues(clean)).toBe(0)
    expect(figIssues(undefined as unknown as Fig)).toBe(0)
    const onLine: Fig = { w: 200, h: 100, els: [{ t: 'line', x1: 0, y1: 50, x2: 200, y2: 50 }, { t: 'text', x: 100, y: 50, s: 'label', anchor: 'middle' }] }
    expect(figIssues(onLine)).toBe(0)
    const stacked: Fig = { w: 200, h: 100, els: [{ t: 'text', x: 100, y: 50, s: 'alpha' }, { t: 'text', x: 100, y: 50, s: 'alpha' }] }
    expect(figIssues(stacked)).toBe(0)
  })
  it('counts labels that still touch a line or each other after tidying (found by searching small figures, as the prototype’s lint would count them)', () => {
    // the label is moved to the top margin (y 12) and lands on the sloping line
    const touchesLine: Fig = { w: 60, h: 40, els: [{ t: 'line', x1: 0, y1: 12, x2: 60, y2: 16 }, { t: 'text', x: 19, y: 8, s: 'lab0' }] }
    expect(figIssues(touchesLine)).toBeGreaterThan(0)
    const touchesLine2: Fig = { w: 60, h: 40, els: [{ t: 'line', x1: 0, y1: 7, x2: 60, y2: 21 }, { t: 'text', x: 15, y: 18, s: 'lab0' }] }
    expect(figIssues(touchesLine2)).toBeGreaterThan(0)
    const overlap: Fig = { w: 60, h: 40, els: [{ t: 'text', x: 10, y: 23, s: 'lab0' }, { t: 'text', x: 9, y: 23, s: 'lab1' }, { t: 'text', x: 6, y: 1, s: 'lab2' }] }
    expect(figIssues(overlap)).toBeGreaterThan(0)
  })
  it('runs on every recorded figure reply without throwing', () => {
    for (const f of ['visualizer.json', 'drawings.json'])
      for (const r of fx<Array<{ text: string }>>(f)) {
        const fig = parseReply(r.text) as Fig | null
        if (fig && Array.isArray(fig.els)) expect(typeof figIssues(fig)).toBe('number')
      }
  })
})

describe('worthDrawing and leadIdea', () => {
  const n = (o: Partial<BoardNode>): BoardNode => ({ id: 'u1', type: 'i', kind: 'observation', text: '', vis: true, ...o })
  it('no picture for the problem, short lines, imports or one-line code', () => {
    expect(worthDrawing(undefined)).toBe(false)
    expect(worthDrawing(n({ type: 'P', text: 'a long problem statement of many words here' }))).toBe(false)
    expect(worthDrawing(n({ text: 'too short here' }))).toBe(false)
    expect(worthDrawing(n({ text: 'import collections as c' }))).toBe(false)
    expect(worthDrawing(n({ text: 'x', src: 'import os\nx = 1' }))).toBe(false)
    expect(worthDrawing(n({ text: 'x', src: 'x = 1\ny = 2' }))).toBe(true)
    expect(worthDrawing(n({ text: 'the window grows when a new letter arrives' }))).toBe(true)
  })
  it('the lead idea is the latest drawable one, never struck, refuted, counter, check, open question or red-penned', () => {
    const st = board(
      { op: 'idea', id: 'u1', on: 'P', kind: 'observation', text: 'the window grows when a new letter arrives' },
      { op: 'idea', id: 'u2', on: 'P', kind: 'counter', text: 'but the window shrinks when a letter repeats' },
      { op: 'question', id: 'u3', parent: 'P', text: 'what happens when a letter repeats in the window' },
      { op: 'idea', id: 'u4', on: 'u3', kind: 'conjecture', text: 'drop everything before the old copy of it' },
      { op: 'strike', id: 'u4' }
    )
    expect(leadIdea(st, () => true)?.id).toBe('u1')
    expect(leadIdea(st, () => false)).toBeNull()
  })
})

describe('hasInternalId', () => {
  const st = board({ op: 'question', id: 'q1', parent: 'P', text: 'what?' })
  it('finds #u6, #P, a board id, a bare u6, and nothing in plain text with numbers', () => {
    for (const s of ['from #u6', 'your #P', 'see #q1', 'like u12 did']) expect(hasInternalId(s, st), s).toBe(true)
    for (const s of ['it returns 0, not 4', 'the u-turn', 'P is the problem', 'call f(3)']) expect(hasInternalId(s, st), s).toBe(false)
  })
  it('is what noteGuard checks first', () => {
    expect(noteGuard('Try 3 from #u6.', st)).toBe(false)
  })
})
