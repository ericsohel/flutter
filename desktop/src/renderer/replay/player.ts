/**
 * The replay player (the prototype's `replay`): a recorded op log played onto a session as a paced demo, through the
 * same functions the person uses.
 * - Before each op it waits clamp(Δt, 500, 3500) / speed (Δt is the gap to the previous played op).
 * - `problem` / `question` / `idea` are typed into the Pen first (11–22 ms a char, scaled by speed), then applied.
 *   Other ops apply directly.
 * - The ops `place()` makes in the same instant as the line it places (a `rel`, `strike`, `from`, `sig`, `close`,
 *   `restate` or `phase` right after a typed op, or after one of those) are applied with no wait, in the same frame,
 *   so the board gets one layout for the batch and no card is sent somewhere and corrected 500 ms later. Ops that come
 *   from the agent (`think`, `text`, `kind`, `move`, `shape`, `fig`, `livefig`, `redpen`, `suggest`, `run`, `out`)
 *   keep their own pacing.
 * - Steps are the ones a person would make: each problem / question / idea starts a step and takes the ops that follow
 *   until the next one, so Undo works on a replayed board. Ops before the first of those form a step of their own.
 * - A demo never runs code or calls anything: a `run` is played only when a later `out` for the same card exists
 *   (the output comes from that op); a transient `sig` '*' is dropped.
 * - Pausable through a Gate; abortable (rejects with an AbortError).
 */
import type { Op } from '../../shared/types'
import type { BoardSession } from '../model/session'
import { sleep as realSleep } from '../pen/type'

/** pause / play for a running replay */
export class Gate {
  paused = false
}

type Sleep = (ms: number, signal?: AbortSignal) => Promise<void>

export interface PlayOpts {
  /** 1 plays at the recorded pace; 20 is the e2e's */
  speed: number
  signal: AbortSignal
  gate?: Gate
  /** the Pen's target while a line is typed (the question it is written on) */
  onTarget?(id: string): void
  /** type a line into the Pen (the Pen's `typeInto`), with the player's pausable, speed-scaled wait */
  type(text: string, kind: string, signal: AbortSignal, sleep: Sleep): Promise<void>
  /** empty the Pen (the Pen's `clearPen`) */
  clear(): void
  /** the real timer (tests pass their own) */
  sleep?: Sleep
}

const POLL_MS = 40
/** ops the Pen's `place()` applies in the same instant as the line it places */
const WITH_PLACE = new Set(['rel', 'strike', 'from', 'sig', 'close', 'restate', 'phase'])
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const abortError = () => new DOMException('The replay was stopped', 'AbortError')

/** the ops a replay plays: no transient `sig` '*', no `run` without a later `out` for its card */
export function replayOps(ops: readonly Op[]): Op[] {
  const out = new Set<string>() // cards with an `out` later than the op being looked at (scanned from the end)
  const keep: Op[] = []
  for (let i = ops.length - 1; i >= 0; i--) {
    const o = ops[i]
    if (o.op === 'out') out.add(o.id)
    if (o.op === 'sig' ? o.ch === '*' : o.op === 'run' && !out.has(o.id)) continue
    keep.push(o)
  }
  return keep.reverse()
}

export async function playOps(session: BoardSession, all: readonly Op[], opts: PlayOpts): Promise<void> {
  const { signal, gate } = opts
  const speed = opts.speed > 0 ? opts.speed : 1
  const raw = opts.sleep ?? realSleep
  const check = () => { if (signal.aborted) throw abortError() }
  /** wait `ms` of un-paused time at `speed`; a pause holds the clock */
  const beat: Sleep = async (ms) => {
    let left = ms / speed
    check()
    if (!gate) return raw(left, signal) // nothing can pause it: one wait
    while (left > 0 || gate?.paused) {
      const slice = gate?.paused ? POLL_MS : Math.min(left, POLL_MS)
      await raw(slice, signal)
      check()
      if (!gate?.paused) left -= slice
    }
  }
  const { type, clear } = opts

  const ops = replayOps(all)
  const play = session.beginPlay()
  try {
    let last = 0
    let stepped = false
    let together: boolean = false // the previous op was a typed one, or applied together with one
    for (const o of ops) {
      const batched: boolean = together && WITH_PLACE.has(o.op)
      if (!batched) await beat(clamp(o.t - last, 500, 3500))
      last = o.t
      const starts = o.op === 'problem' || o.op === 'question' || o.op === 'idea'
      if (starts) {
        const on = o.op === 'problem' ? 'P' : o.op === 'question' ? o.parent : o.on
        const target = session.state.nodes.has(on) ? on : 'P'
        opts.onTarget?.(target)
        try {
          await type(o.text, o.op === 'idea' ? o.kind : o.op, signal, beat)
        } finally {
          clear()
        }
        check()
      }
      if (starts || !stepped) session.beginStep()
      stepped = true
      together = starts || batched
      session.apply(o)
      if (o.op === 'question') opts.onTarget?.(o.id) // the new question is where writing goes on
    }
  } finally {
    session.endPlay(play)
  }
}
