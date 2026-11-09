/**
 * The coach, Flutter: the request (board → prompt), the reply validator (JSON → safe ops), sentence streaming through
 * noteGuard, the offline habits and the queue's merge rule. Pure: Task 8 wires it to the Brain and the session.
 * Ported from the prototype (app/lantern/lantern.html): PROMPT L708-714, respond L715-722, applyMove L723-726,
 * closable L730-731, habits L733-760. The prompt text is copied, not reworded.
 */
import type { BoardNode, BoardState, Fig, Op } from '../../shared/types'
import { boardText, eventText, plainText, type CoachEvent, type FailedRun } from './board'
import { leakFree, noteGuard, normFig, parseReply, worthDrawing } from './guards'
import { FIGFMT, OWN_WORDS } from './prompts'
import { pictureOf } from './visual'
import { trim } from '../pen/label'
import { liveReds } from './redtest'

/** a call or an input written out (`f(`, `two_sum(`, `n = 3`): a test, which Flutter's red pen never gives */
const CALL_IN = /[A-Za-z_]\w*\(|\b[A-Za-z_]\w*\s*=\s*[-\w'"[({]/

type Think = Extract<Op, { op: 'think' }>

const PHASES: readonly string[] = ['gathering', 'exploring', 'building', 'resting', 'back']
const TONES: readonly string[] = ['warmer', 'colder', 'plain']
/** L713 says "<=18 words"; a deliberate deviation from the prototype, Eric's decision (2026-11-08): Flutter's notes
 *  may run to 25 words (the prompt says so too) */
export const NOTE_WORDS = 25

const byId = (st: BoardState, id: unknown): BoardNode | undefined => st.nodes.get(String(id ?? '').replace(/^#/, ''))
const kidsOf = (st: BoardState, id: string): BoardNode[] =>
  st.order.map((k) => st.nodes.get(k)).filter((n): n is BoardNode => !!n && n.parent === id && n.vis)
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/** L708-714: the coach prompt, with Flutter's red pen reworded on purpose (a deliberate deviation from the
 *  prototype's "a test or counterexample that breaks it" and the audit build's {test, expect}): Flutter never names
 *  the breaking case (Eric, app/living/wordle/DISCOVERY.md rule 6, app/living/DECISIONS.md "Discovery"); his red pen
 *  is only a question that sends the learner back to their own examples. The prompt, also with Flutter's last 4 notes ("Flutter already said") and the editor's failed runs
 *  (Plan 3 Task 4a: context, never a fix) */
export function coachRequest(ev: CoachEvent, st: BoardState, lastNotes: string[], failed: readonly FailedRun[] = []): string {
  const said = lastNotes.slice(-4).map((t) => '"' + String(t).replace(/\s+/g, ' ').slice(0, 90) + '"').join('; ')
  return 'You are Flutter, a small ink butterfly who coaches on a learning board. Persona: Pólya + Po-Shen Loh + von Neumann + a Jane Street quant: very sharp, humble, warm, brief.\n' +
    'The learner must feel they discovered the idea themselves. Never give the answer and never say where it lies. ' + OWN_WORDS + ' Give only local slope ("warmer"/"colder") and Pólya questions: the unknown, the data, a smaller case, a related problem, a picture, check the result, look back. One rung at a time. Silence is fine.\n' +
    'Phase now: ' + st.phase + '. gathering: ask for the unknown and examples, no red pen. exploring: warmer/colder on attempts. building: the red pen is awake for real errors (a question back to their own examples, never a test, an input or the line). back: what was key, where else it works.\n' +
    'The board (questions organise ideas; each idea serves a question):\n' + boardText(st, failed) + '\n\nFlutter already said: ' + (said || 'nothing') + '\n\nEvent: ' + eventText(ev, st) + '\n\n' +
    'Reply with only JSON {"phase":null,"moves":[]}. "phase": a new phase name only if the work has clearly moved on. "moves": 0 to 2 of:\n' +
    '{"do":"note","about":"#id","text":"<=25 words, may use $latex$","tone":"warmer"|"colder"|"plain","picture":false} (set picture true only when seeing that card picture beside your words really helps)\n{"do":"redpen","about":"#id","text":"<=16 words: a question that sends them back to their own examples; never an input, a test or the line"}\n' +
    '{"do":"sketch","about":"#id","figure":FIG} (a picture of what they already wrote, never a reveal)\n{"do":"insight","about":"#id"} (they just had a key idea)\n{"do":"suggest_close","q":"#id","claim":"their answer in <=14 words, in their own words"} (only when they have effectively answered that question; #id must be an open question, never #P; also write a note)\n' + FIGFMT
}

// ---------- sentences ----------

const CLOSERS = '"”\'’)'
/** a "." that ends one of these is not the end of a sentence */
const ABBR = /(?:^|[\s(])(?:e\.g|i\.e|vs|cf)\.$/i

/**
 * Splits a note into its finished sentences. A sentence ends at `.`, `?` or `!` (with any closing quotes) followed by
 * whitespace, or by the end of the text when `final`. Never inside `$…$` maths, never after "e.g." / "i.e.".
 * Prefix-stable: the sentences found in a prefix of a text are the first sentences of the whole text.
 */
export function splitSentences(text: string, final: boolean): { done: string[]; rest: string } {
  const done: string[] = []
  let start = 0
  let math = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '$' && text[i - 1] !== '\\') math = !math
    if (math || (c !== '.' && c !== '?' && c !== '!')) continue
    if (c === '.' && ABBR.test(text.slice(start, i + 1))) continue
    let j = i + 1
    while (j < text.length && CLOSERS.includes(text[j])) j++
    if (j < text.length ? /\s/.test(text[j]) : final) {
      const s = text.slice(start, j).trim()
      if (s) done.push(s)
      start = j
      i = j - 1
    }
  }
  let rest = text.slice(start).trim()
  if (final && rest) {
    done.push(rest)
    rest = ''
  }
  return { done, rest }
}

/** the first k words of s, never ending inside `$…$` maths */
function cutWords(s: string, k: number): string {
  const w = s.split(/\s+/).filter(Boolean).slice(0, k)
  while (w.length && (w.join(' ').match(/(?<!\\)\$/g) || []).length % 2) w.pop()
  return w.join(' ')
}

/**
 * Builds a note sentence by sentence: a sentence that fails noteGuard is left out, and the note stops at 25 words.
 * A first sentence over 25 words is cut at a word boundary; a later one that would pass 25 words ends the note
 * instead, so the note never ends in half a sentence after a whole one.
 */
class NoteBuilder {
  private words = 0
  private full = false
  readonly kept: string[] = []
  constructor(private st: BoardState) {}
  /** the sentence as it may be shown, or null */
  add(sentence: string): string | null {
    if (this.full || !noteGuard(sentence, this.st)) return null
    const n = sentence.split(/\s+/).filter(Boolean).length
    if (this.words + n <= NOTE_WORDS) {
      this.words += n
      this.kept.push(sentence)
      return sentence
    }
    this.full = true
    const s = this.kept.length ? '' : cutWords(sentence, NOTE_WORDS)
    if (!s) return null
    this.kept.push(s)
    return s
  }
}

/** A note's text as it may be shown: guarded sentence by sentence and cut to 25 words ('' when nothing is left). */
export function noteText(text: string, st: BoardState): string {
  const b = new NoteBuilder(st)
  for (const s of splitSentences(String(text ?? ''), true).done) b.add(s)
  return b.kept.join(' ')
}

// ---------- the reply ----------

const think = (t: number, at: string, text: string, tone: string | null, fig: Fig | null = null): Think => ({ t, op: 'think', at, text, tone, red: false, fig })

/** the card a move is about: the named card, else the event's target, else the problem (L723) */
const aboutOf = (st: BoardState, about: unknown, ev: CoachEvent): string => byId(st, about)?.id ?? (ev.id && st.nodes.has(ev.id) ? ev.id : 'P')

/** L857 as the board now keeps pictures (Plan 3 Task 2): the card's own figure, else its picture card's (the
 *  Visualizer's ◫ card that `uses` it), else an old recording's live picture */
function shownFig(st: BoardState, n: BoardNode | undefined): Fig | null {
  if (!n || !worthDrawing(n)) return null
  return n.fig ?? pictureOf(st, n.id)?.fig ?? st.liveFigs['i:' + n.id + ':' + (n.claim || n.text || '')] ?? null
}

/** L730-731: the named question if open, else the idea's question, else its parent, else the event's card, else the newest open question; never P */
function closable(st: BoardState, id: unknown, about: string, ev: CoachEvent): string | null {
  const oq = (x: BoardNode | undefined) => (x && x.type === 'q' && x.open ? x.id : null)
  const a = byId(st, about)
  const open = st.order.map((k) => st.nodes.get(k)).filter((x): x is BoardNode => !!x && x.type === 'q' && !!x.open)
  return oq(byId(st, id)) || oq(a) || oq(a?.parent ? st.nodes.get(a.parent) : undefined) || oq(byId(st, ev.id)) || open.map((x) => x.id).pop() || null
}

const isFig = (f: unknown): f is Fig => isObj(f) && typeof f.w === 'number' && typeof f.h === 'number' && Array.isArray(f.els) && f.els.every(isObj)

/**
 * The coach's reply as ops (L718-719, applyMove L723-726). Everything is checked: unknown phases and moves are ignored,
 * "back" needs a non-struck answer card, note text passes noteGuard sentence by sentence and is cut to 25 words,
 * a red pen is a question (red only while one of the learner's own checks fails on the card, else a plain note), sketches lose labels with numbers the board does not have.
 * A reply that is not an object yields no ops (the caller then falls back to `habits`).
 */
export function coachOps(reply: unknown, ev: CoachEvent, st: BoardState, t: number = Date.now()): Op[] {
  if (!isObj(reply)) return []
  const out: Op[] = []
  const p = reply.phase
  if (typeof p === 'string' && PHASES.includes(p) && p !== st.phase) {
    // no Looking back before the learner has written an answer to the problem (trial 5); a struck answer does not count
    const answered = [...st.nodes.values()].some((n) => n.type === 'i' && n.kind === 'answer' && !n.struck)
    if (p !== 'back' || answered) out.push({ t, op: 'phase', p })
  }
  const moves = Array.isArray(reply.moves) ? reply.moves.slice(0, 2) : []
  let noted = false
  let closeQ: string | null = null
  for (const m of moves) {
    if (!isObj(m)) continue
    const about = aboutOf(st, m.about, ev)
    if (m.do === 'note') {
      const text = noteText(String(m.text ?? ''), st)
      if (!text) continue
      const tone = typeof m.tone === 'string' && TONES.includes(m.tone) ? m.tone : 'plain'
      out.push(think(t, about, text, tone, m.picture === true ? shownFig(st, st.nodes.get(about)) : null))
      noted = true
    } else if (m.do === 'redpen') {
      // Flutter never names the breaking case (Eric's rule): his red pen is a question, guarded as a note (no
      // off-board number, no id), with any sentence that writes a call taken out, and never a line: whatever `line`
      // he gives is dropped, so nothing he picks is underlined. Red only means wrong, so it is red only while one of
      // the learner's own checks is failing on that card (agents/redtest.ts); otherwise it is a plain note
      const n = st.nodes.get(about)
      if (!n) continue
      const text = noteText(String(m.text ?? '').split(/(?<=[.?!])\s+/).filter((x) => !CALL_IN.test(x)).join(' '), st)
      if (!text) continue
      if (n.src != null && liveReds(st, n).size) out.push({ t, op: 'redpen', id: n.id, line: '', text })
      else out.push(think(t, n.id, text, 'plain'))
      noted = true
    } else if (m.do === 'sketch') {
      if (!isFig(m.figure)) continue
      out.push(think(t, about, '', null, leakFree(normFig(m.figure), st)))
    } else if (m.do === 'insight') {
      out.push({ t, op: 'sig', id: about, ch: '!' })
    } else if (m.do === 'suggest_close') {
      const q = closable(st, m.q, about, ev)
      const claim = String(m.claim ?? '').trim().slice(0, 140)
      // the claim is shown on the question ("close as: …"), so it passes the same guard as a note
      if (!q || !claim || !noteGuard(claim, st)) continue
      out.push({ t, op: 'suggest', id: q, claim })
      closeQ = closeQ ?? q
    }
  }
  // a suggestion to close is a turning point: if he wrote no note, say where to look, so the margin is never blank there (trial 2)
  if (closeQ && !noted) {
    const q = st.nodes.get(closeQ)!
    out.push(think(t, q.id, 'That answers “' + trim(plainText(q.text), 40) + '”. Close it in your words, or take the suggestion under it.', 'warmer'))
  }
  return out
}

// ---------- streaming ----------

/** A tolerant parser for a JSON prefix: it returns what has arrived so far and remembers the string still being written. */
class PartialJson {
  private i = 0
  open: { holder: unknown; key: string | number } | null = null
  readonly closed = new WeakSet<object>()
  constructor(private s: string) {}
  parse(): unknown {
    return this.value(null, '')
  }
  private ws(): void {
    while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++
  }
  private end(): void {
    this.i = this.s.length
  }
  private value(holder: unknown, key: string | number): unknown {
    this.ws()
    const c = this.s[this.i]
    if (c === '{') return this.obj()
    if (c === '[') return this.arr()
    if (c === '"') return this.str(holder, key)
    const m = /^(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?(?=[\s,\]}])|true|false|null)/.exec(this.s.slice(this.i))
    if (m) {
      this.i += m[0].length
      return JSON.parse(m[0])
    }
    this.end()
    return undefined
  }
  private str(holder: unknown, key: string | number): string {
    this.i++
    let out = ''
    while (this.i < this.s.length) {
      const c = this.s[this.i]
      if (c === '"') {
        this.i++
        return out
      }
      if (c === '\\') {
        const e = this.s[this.i + 1]
        if (e === undefined) break
        if (e === 'u') {
          const hex = this.s.slice(this.i + 2, this.i + 6)
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) break
          out += String.fromCharCode(parseInt(hex, 16))
          this.i += 6
          continue
        }
        out += ({ n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' } as Record<string, string>)[e] ?? e
        this.i += 2
        continue
      }
      out += c
      this.i++
    }
    this.end()
    this.open = { holder, key }
    return out
  }
  private obj(): Record<string, unknown> {
    this.i++
    const o: Record<string, unknown> = {}
    for (;;) {
      this.ws()
      if (this.i >= this.s.length) return o
      const c = this.s[this.i]
      if (c === '}') {
        this.i++
        this.closed.add(o)
        return o
      }
      if (c === ',') {
        this.i++
        continue
      }
      if (c !== '"') {
        this.end()
        return o
      }
      const key = this.str(null, '')
      if (this.open) {
        this.open = null // the key itself is not finished
        return o
      }
      this.ws()
      if (this.s[this.i] !== ':') {
        this.end()
        return o
      }
      this.i++
      const v = this.value(o, key)
      if (v !== undefined) o[key] = v
    }
  }
  private arr(): unknown[] {
    this.i++
    const a: unknown[] = []
    for (;;) {
      this.ws()
      if (this.i >= this.s.length) return a
      const c = this.s[this.i]
      if (c === ']') {
        this.i++
        this.closed.add(a)
        return a
      }
      if (c === ',') {
        this.i++
        continue
      }
      const v = this.value(a, a.length)
      if (v === undefined) return a
      a.push(v)
    }
  }
}

/**
 * Flutter's reply as it streams. Push the text deltas; each finished sentence of the FIRST note move that passes
 * noteGuard (and fits the 25 words) is given to `onSentence` once, before the reply ends. Later notes appear when the
 * final reply validates. `finish` runs the whole reply through `coachOps`: its first note's text is exactly the shown
 * sentences (plus any the stream had not finished), so the margin completes the streamed note instead of repeating it.
 * If the final reply does not validate, the sentences already shown are kept as a plain note.
 */
export class CoachStream {
  private buf = ''
  private fns: Array<(sentence: string, about: string) => void> = []
  private seen = 0
  private builder: NoteBuilder
  /** the sentences shown so far */
  readonly shown: string[] = []
  /** the card the streamed note is about (resolved like the final note); the event's target until the model names one */
  about: string
  /** the streamed note's tone, once the model has written a valid one */
  tone: string | null = null
  constructor(private ev: CoachEvent, private st: BoardState) {
    this.builder = new NoteBuilder(st)
    this.about = aboutOf(st, undefined, ev)
  }
  onSentence(fn: (sentence: string, about: string) => void): () => void {
    this.fns.push(fn)
    return () => {
      this.fns = this.fns.filter((f) => f !== fn)
    }
  }
  push(delta: string): void {
    this.buf += delta
    const at = this.buf.indexOf('{')
    if (at < 0) return
    const pj = new PartialJson(this.buf.slice(at))
    const r = pj.parse()
    if (!isObj(r) || !Array.isArray(r.moves)) return
    for (const m of r.moves.slice(0, 2)) {
      if (!isObj(m)) continue
      if (m.do === undefined || (pj.open?.holder === m && pj.open.key === 'do')) {
        if (m.do === undefined && pj.closed.has(m)) continue // a move with no "do": not a note
        return // "do" may still come (or is still being written): wait
      }
      if (m.do !== 'note') continue
      if (typeof m.about === 'string' && !(pj.open?.holder === m && pj.open.key === 'about')) this.about = aboutOf(this.st, m.about, this.ev)
      if (typeof m.tone === 'string' && TONES.includes(m.tone) && !(pj.open?.holder === m && pj.open.key === 'tone')) this.tone = m.tone
      if (typeof m.text !== 'string') return
      const done = !(pj.open?.holder === m && pj.open.key === 'text')
      const { done: ss } = splitSentences(m.text, done)
      for (; this.seen < ss.length; this.seen++) {
        const s = this.builder.add(ss[this.seen])
        if (s === null) continue
        this.shown.push(s)
        for (const f of this.fns) f(s, this.about)
      }
      return
    }
  }
  /** the ops of the whole reply (`text` defaults to everything pushed) */
  finish(t: number = Date.now(), text: string = this.buf): Op[] {
    const ops = coachOps(parseReply(text), this.ev, this.st, t)
    if (!this.shown.length) return ops
    const lead = this.shown.join(' ')
    if (ops.some((o) => o.op === 'think' && o.text.startsWith(lead))) return ops
    // the final reply did not validate the note the stream showed: keep what is on screen
    return [think(t, this.about, lead, this.tone ?? 'plain'), ...ops]
  }
}

// ---------- offline ----------

/** L733-760: Pólya's habits without Claude, each at the right moment and only once (`once` holds the keys already used, per board).
 *  `fx.select` is set to a question the Pen should move to (the prototype's `select`, not an op): the coordinator does it. */
export function habits(ev: CoachEvent, st: BoardState, once: Set<string>, t: number = Date.now(), fx?: { select?: string }): Op[] {
  const out: Op[] = []
  const first = (k: string): boolean => (once.has(k) ? false : (once.add(k), true))
  const say = (at: string, text: string, tone: string | null = null): Op[] => (out.push(think(t, at, text, tone)), out)
  const setPhase = (p: string) => out.push({ t, op: 'phase', p })
  const n = ev.id ? st.nodes.get(ev.id) : undefined
  const q = n?.parent ? st.nodes.get(n.parent) : undefined
  const on = q && q.type === 'q' ? kidsOf(st, q.id).filter((k) => k.type === 'i') : []
  const phase = st.phase
  if (ev.type === 'problem') return first('problem') ? say('P', 'What is the unknown? What are you given? Try the smallest case you can.') : out
  if (ev.type === 'hint') {
    const L: Record<string, string[]> = {
      gathering: ['Write down one tiny example, by hand.', 'What exactly is unknown here? Say it in your own words.'],
      exploring: ['Solve a smaller version first. What changes?', 'Is there a related problem you already know how to solve?', 'Draw it.'],
      building: ['Test the edge cases: empty, one item, duplicates.', 'Which line would you bet is wrong?'],
      back: ['Could you get this result differently?', 'Where else would this idea work?'],
      resting: ['Rest. It will keep.']
    }
    const rungs = L[phase] ?? L.gathering
    const k = 'hint' + phase + '#'
    let used = 0
    for (const x of once) if (x.startsWith(k)) used++
    once.add(k + (used + 1))
    return say(n ? n.id : 'P', rungs[used % rungs.length], 'hint')
  }
  if (ev.type === 'answered') return say(n ? n.id : 'P', 'Your answer. Check it on your examples, then look back: what was the one move that made it work?', 'warmer')
  if (ev.type === 'subclosed') return say('P', 'That settles one part. What is the next question between you and the answer?')
  if (ev.type === 'allclosed') return say('P', 'Look back. What was the one idea that made it work? Where else would it work?')
  if (ev.type === 'ran') {
    if (!n) return out
    if (n.err) return say(n.id, 'It stops here: ' + (n.out ?? '').slice(0, 80) + '. Which line does it point at?', 'colder')
    say(n.id, 'It runs. Does it hold on the edge cases: empty, duplicates, negatives?', 'warmer')
    if (phase === 'gathering') setPhase('exploring')
    return out
  }
  if (!n) return out
  if (n.type === 'q') return first('q1') ? say(n.id, 'Good question. What would answering it give you?') : out
  if (n.kind === 'example' && first('ex')) return say(n.id, 'A concrete case. What do you notice in it?')
  if (n.kind === 'attempt') {
    if (phase === 'gathering') setPhase('exploring')
    if (n.src && first('run')) return say(n.id, 'Run it on your example. Does it do what you think?')
  }
  if (n.kind === 'counter' && first('cx')) return say(n.id, 'A counterexample is a gift. Which question does it raise?', 'warmer')
  if (n.kind === 'reframing') {
    out.push({ t, op: 'sig', id: n.id, ch: '!' })
    return say(n.id, 'That changes the question. Follow it.', 'warmer')
  }
  if (q && q.type === 'q') {
    const tries = on.filter((k) => k.kind === 'attempt' || k.kind === 'conjecture').length
    const checks = on.filter((k) => k.kind === 'check').length
    if (tries >= 3 && !checks && first('cold' + q.id)) return say(q.id, 'Several tries and no checks yet. What is each attempt really asking?', 'colder')
    // the prototype also selected the question here: a Pen action, not an op, so it is handed back in `fx`
    if (n.kind === 'check' && /✓|works|passes|yes/i.test(n.text) && tries && first('close' + q.id)) {
      if (fx) fx.select = q.id
      return say(q.id, 'That check holds. Can you close this question? Write “claim: …” in your own words.', 'warmer')
    }
    if (on.length === 3 && !on.some((k) => k.kind === 'example') && first('ex' + q.id)) return say(q.id, 'Try one small example on this question.')
  }
  return out
}

// ---------- the queue ----------

/** which event wins a queue slot: the latest of the highest weight */
export const COACH_WEIGHT: Record<CoachEvent['type'], number> = {
  problem: 0, placed: 1, hint: 2, ran: 3, closed: 4, subclosed: 5, allclosed: 6, answered: 7
}

/**
 * The coach runs one event and queues one. A newer event merges into the queued one: the latest event of the highest
 * weight wins, and every other event on either side is kept in `also`, in the order they were outranked (eventText
 * mentions each one), so nothing is dropped silently. The winner itself is never in `also`; repeats of the same event are kept once.
 */
export function mergeCoachEvent(queued: CoachEvent | null, next: CoachEvent): CoachEvent {
  if (!queued) return next
  const win = COACH_WEIGHT[next.type] >= COACH_WEIGHT[queued.type] ? next : queued
  const all: Array<{ type: CoachEvent['type']; id?: string }> = []
  for (const e of [queued, next]) {
    for (const x of e.also ?? []) all.push(x)
    all.push({ type: e.type, ...(e.id !== undefined ? { id: e.id } : {}) })
  }
  const seen = new Set<string>([win.type + ':' + (win.id ?? '')])
  const also = all.filter((e) => {
    const k = e.type + ':' + (e.id ?? '')
    if (seen.has(k) || (e.type === 'placed' && e.id === win.id)) return false
    seen.add(k)
    return true
  })
  return { type: win.type, ...(win.id !== undefined ? { id: win.id } : {}), also }
}
