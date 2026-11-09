/**
 * Placing a line from the Pen (the prototype's `place`, without the Claude parts). One user action is ONE step:
 * `beginStep()` once, then all of its ops. The agents (agents/agents.ts) hear that step through the session's
 * `onApplied` and answer on it: Flutter's reply (`placed`, `answered`, a claim's `closed` after 1200 ms), and later the
 * Scribe, Shape and the Visualizer. Nothing here waits on them, so typing never blocks.
 *  - the first line is the problem (as written); `restate` rewrites it;
 *  - the line is tidied (code and the problem are kept as written);
 *  - `claim:` closes the target question; a claim on the problem is the learner's answer, an `answer` card (trial 4);
 *  - a question hangs on the target (on an idea's question when the target is an idea) and becomes the target;
 *  - a `diagram` ("draw …") that asks for nothing but data (an array) gets the board's own figure at once
 *    (render/figof.ts `placedFig`); anything more is Claude's to draw; pictures of other lines are cards the
 *    Visualizer proposes (Plan 3 Task 2), so an `example` carries no figure of its own;
 *  - an `attempt` that replaces a red-penned attempt `corrects` it and strikes it;
 *  - a `counter` refutes the latest conjecture or attempt on that question, unless the Scribe will read it (`scribe`):
 *    then the Scribe names what it refutes, if anything, so red never lands on a guess (L968, trial 3);
 *  - a question asked within 2 minutes of a counter on its question hangs from that counter (`from`);
 *  - a line written on the problem moves to the open question it shares the most words with (`localPlace`).
 */
import type { BoardNode, BoardState, Fig, Op } from '../../shared/types'
import { diagramDesc, placedFig } from '../render/figof'
import { isCode, localPlace, tidy, type PenKind } from './sniff'
import { redpenOps } from '../agents/redtest'
import { codeName } from '../model/program'
import type { CheckResult } from './runcode'

/** `n` is code of another named piece than `name` */
const otherPiece = (n: BoardNode, name: string | null): boolean => {
  const m = n.src != null ? codeName(n.src) : null
  return !!(name && m && m !== name)
}

/** a question this soon after a counter on its question grows out of it */
const GROW_MS = 120000

export interface PlaceSession {
  readonly state: BoardState
  beginStep(): void
  apply(op: Op): void
  /** every card id the board's log has ever used, undone and dead ops included (ids are never handed out twice) */
  usedIds?(): Iterable<string>
}

export interface Placed {
  /** the Pen's target after the step */
  target: string
  /** the card or question this step made, if any */
  id?: string
  /** set when the local Placer moved the line away from where it was written */
  movedFrom?: string
}

/** the next free user id (u1, u2, …): above every live id and every id in `used` (the whole log, undone and dead
 *  ops too), so a card written after an undo is never mistaken for the one undone */
export function nextId(st: BoardState, used: Iterable<string> = []): string {
  let max = 0
  const see = (id: string) => {
    const m = /^u(\d+)$/.exec(id)
    if (m) max = Math.max(max, +m[1])
  }
  for (const id of st.nodes.keys()) see(id)
  for (const id of used) see(id)
  return 'u' + (max + 1)
}

const kidsOf = (st: BoardState, qid: string): BoardNode[] =>
  st.order.map((id) => st.nodes.get(id)!).filter((n) => n.parent === qid && n.vis)

export interface PlaceOpts {
  /** Claude is there: the Scribe reads this line (it names what a counter refutes) */
  scribe?: boolean
}

export function place(s: PlaceSession, raw: string, kind: PenKind, on: string, now: number = Date.now(), opts: PlaceOpts = {}): Placed {
  if (!raw.trim()) return { target: on }
  const st0 = s.state
  const hasP = st0.nodes.has('P')
  const code = kind === 'attempt' && isCode(raw)
  const text = code || kind === 'problem' || !hasP ? raw : tidy(raw)
  s.beginStep()
  const t = now
  if (!hasP) {
    s.apply({ t, op: 'problem', text })
    return { target: 'P' }
  }
  // 'problem' is never offered once there is one; a forced one rewrites it
  if (kind === 'restate' || kind === 'problem') {
    s.apply({ t, op: 'restate', text })
    return { target: on }
  }
  const id = nextId(st0, s.usedIds?.() ?? [])
  const from = st0.nodes.has(on) ? on : 'P'
  const fq = st0.nodes.get(from)!
  if (kind === 'claim') {
    const c = text.replace(/^(claim|answer)\s*:\s*/i, '')
    if (fq.type === 'q' && fq.open) {
      s.apply({ t, op: 'close', id: fq.id, claim: c })
      return { target: fq.parent ?? 'P' }
    }
    // "claim:" on the problem is their answer to it: shown as their answer, never re-filed as a guess (trial 4)
    if (fq.type === 'P') {
      s.apply({ t, op: 'idea', id, on: 'P', kind: 'answer', text: c, fig: null })
      return { target: from, id }
    }
    kind = 'observation'
  }
  const at = kind === 'question' ? from : localPlace(text, from, st0)
  const q = st0.nodes.get(at)!
  if (kind === 'question') {
    s.apply({ t, op: 'question', id, parent: q.type === 'i' ? q.parent ?? 'P' : q.id, text })
    // a question asked right after a counter grows out of it: it hangs from that counter (the prototype's growFrom)
    const lc = kidsOf(st0, q.id).filter((n) => n.kind === 'counter').pop()
    if (lc && lc.t != null && now - lc.t < GROW_MS) s.apply({ t, op: 'from', q: id, from: lc.id })
    return { target: id, id }
  }
  // the PenKind union has narrowed to the card kinds here
  const k = kind as Exclude<PenKind, 'question' | 'problem' | 'claim' | 'restate'>
  if (k === 'attempt') {
    // a red-penned attempt there is corrected by this one: never code of another piece (a check's red pen on `score`
    // is not corrected by `def valid`)
    const name = isCode(text) ? codeName(text) : null
    const old = kidsOf(st0, q.id).filter((n) => n.kind === 'attempt' && n.redpen && !n.struck && !otherPiece(n, name)).pop()
    if (old) {
      s.apply({ t, op: 'idea', id, on: q.id, kind: k, text, fig: null })
      s.apply({ t, op: 'rel', a: id, b: old.id, t2: 'corrects' })
      s.apply({ t, op: 'strike', id: old.id })
      // a correction is never offered back: "put it back" would leave its corrects and strike behind
      return { target: from, id }
    }
  }
  // a "draw …" card that asks for nothing but data gets the board's own figure at once (anything more: Claude draws it,
  // the board's own figure is the fallback); an example's
  // picture is a card of its own (the Visualizer's, agents/visual.ts), never drawn inside the example
  const fig: Fig | null = k === 'diagram' ? placedFig(st0, diagramDesc(text)) : null
  s.apply({ t, op: 'idea', id, on: q.id, kind: k, text, fig })
  if (k === 'counter' && !opts.scribe) {
    const v = kidsOf(st0, q.id).filter((n) => n.kind === 'conjecture' || n.kind === 'attempt').pop()
    if (v) s.apply({ t, op: 'rel', a: id, b: v.id, t2: 'refutes' })
  }
  return placed()

  function placed(): Placed {
    return at !== from ? { target: from, id, movedFrom: from } : { target: from, id }
  }
}

/** a run's result as the card's `out` op holds it (null: placed without a run) */
export type PlacedRun = { out: string; err: boolean; checks?: readonly CheckResult[]; cut?: boolean } | null

/** a run's `run` and `out` on card `id`, then the red pen for the learner's own checks that failed (agents/redtest.ts).
 *  No beginStep here: it all joins the caller's step, so one undo takes the card, its run and its red pen back */
function ranOps(s: PlaceSession, id: string, run: NonNullable<PlacedRun>, now: number): void {
  s.apply({ t: now, op: 'run', id })
  s.apply({ t: now, op: 'out', id, out: run.out, err: run.err })
  if ((run.err && !run.cut) || !run.checks?.length) return
  for (const o of redpenOps(s.state, id, run.checks, now)) s.apply(o)
}

/**
 * Code from the editor (Plan 3 Task 4a): one step that places the attempt on `on` as `place` does (a red-penned
 * attempt there is still corrected and struck), then, when it ran, `run` and `out` on that same step, so the card
 * lands with its output (as a run of a card does, model/runs.ts).
 */
export function placeCode(s: PlaceSession, src: string, on: string, run: PlacedRun, now: number = Date.now()): Placed {
  const code = src.replace(/\s+$/, '')
  const r = place(s, code, 'attempt', on, now)
  if (r.id && run) ranOps(s, r.id, run, now)
  return r
}

/**
 * A new version of code card `old` (Plan 3 Task 4a): one step, an `attempt` on the old card's question, `rel corrects`
 * to the old card (derive folds it behind the new one, with its own earlier versions: `N earlier versions`), then the
 * run's `run` and `out`. No new op type.
 */
export function placeVersion(s: PlaceSession, src: string, old: string, run: PlacedRun, now: number = Date.now()): Placed {
  const st0 = s.state
  const o = st0.nodes.get(old)
  const on = o?.parent && st0.nodes.has(o.parent) ? o.parent : 'P'
  if (!o || o.src == null || !o.vis) return placeCode(s, src, on, run, now)
  const code = src.replace(/\s+$/, '')
  const id = nextId(st0, s.usedIds?.() ?? [])
  s.beginStep()
  s.apply({ t: now, op: 'idea', id, on, kind: 'attempt', text: code, fig: null })
  s.apply({ t: now, op: 'rel', a: id, b: old, t2: 'corrects' })
  if (run) ranOps(s, id, run, now)
  return { target: on, id }
}

/**
 * A small fix to code card `id` (Plan 3 Task 4b, "a small fix or a new version?", pen-states row 6): one step that
 * updates that version in place (a `text` op: derive takes it as the card's code) with the run's `run` and `out`. No
 * new card, nothing folds.
 */
export function placeFix(s: PlaceSession, src: string, id: string, run: PlacedRun, now: number = Date.now()): Placed {
  const n = s.state.nodes.get(id)
  if (!n || n.src == null) return placeCode(s, src, n?.parent ?? 'P', run, now)
  const code = src.replace(/\s+$/, '')
  s.beginStep()
  s.apply({ t: now, op: 'text', id, text: code })
  if (run) ranOps(s, id, run, now)
  return { target: n.parent ?? 'P', id }
}
