/**
 * Running code cards (Plan 3 Task 1, the prototype's runCard, app/lantern/lantern.html L680-683). A click on a code
 * card's `▶ run`:
 *  - starts a step of the person's and appends `run` to it; the card shows `running…` (a mark of the page's, never
 *    derived or stored) while main runs the source (`window.flutter.run`, src/main/runner.ts);
 *  - appends `out` to that same step when the result comes (its output, then its error line, or `(no output)`; `err`
 *    when it failed: drawn red). The card re-renders and is measured again; the agents hear the `out` and raise the
 *    coach's `ran` event (and ask the Visualizer about the idea, agents.ts).
 *
 * A board switch cancels the board's runs, an undo of a run's step (or an earlier one) cancels that run, and a result
 * for a step no longer live, or for another board, is dropped. Nothing runs while a replay plays or on the demo's
 * unsaved board: a recorded `run` is never executed (its `out` comes from the recording).
 *
 * The run itself is general (`window.flutter.run(id, src, lang, board)`): Plan 3 Task 4's editor runs and the
 * learner's own checks call the same API.
 */
import type { FlutterRunApi, RunResult } from '../../shared/api'
import { langOf } from '../../shared/derive'
import type { BoardSession, Rewind } from './session'
import { harness, outputCut, parseRun, runOut } from '../pen/runcode'
import { redpenOps, testsFor } from '../agents/redtest'

export const RUNNING = 'running…'
export const NO_OUTPUT = '(no output)'
/** what a card shows of a long output: its first lines (the op keeps all of it, for the coach) */
export const OUT_LINES = 24
const OUT_CHARS = 3000
const CUT = '…output cut'

/** a run's result as the card's `out` op holds it: the output, then the error line; `(no output)` when both are empty */
export function outOf(r: RunResult): { out: string; err: boolean } {
  const text = (r.out ? r.out : '') + (r.err ? (r.out ? '\n' : '') + r.err : '')
  // an output stopped at the cap is a failed run (it printed too much), never a clean one
  return { out: text || NO_OUTPUT, err: !!r.err || outputCut(r.out) }
}

/** what the card shows of an output: at most OUT_LINES lines and OUT_CHARS characters, then `…output cut` (a card
 *  with 64 KB of output would be taller than any view) */
export function shownOut(out: string): string {
  const lines = out.split('\n')
  let s = lines.length > OUT_LINES ? lines.slice(0, OUT_LINES).join('\n') : out
  if (s.length > OUT_CHARS) s = s.slice(0, OUT_CHARS)
  return s === out ? out : s + '\n' + CUT
}

interface Going { board: string; step: number }

export class CodeRuns {
  private going = new Map<string, Going>()
  private fns = new Set<(ids: ReadonlySet<string>) => void>()
  private off: () => void
  private now: () => number

  constructor(private session: BoardSession, private api: FlutterRunApi, opts: { now?: () => number } = {}) {
    this.now = opts.now ?? Date.now
    this.off = session.onRewind((e) => this.rewind(e))
  }

  /** the cards running now */
  get ids(): ReadonlySet<string> {
    return new Set(this.going.keys())
  }

  /** the running cards, whenever they change; returns an unsubscribe */
  onRunning(fn: (ids: ReadonlySet<string>) => void): () => void {
    this.fns.add(fn)
    return () => { this.fns.delete(fn) }
  }

  /** run card `id` (a click on its `▶ run`, or the program column's `▶ play it`, whose `source` puts the pieces it
   *  calls before it); false when nothing started (not a code card, already running, a replay playing, the demo's
   *  board) */
  run(id: string, source?: (src: string) => string): boolean {
    const s = this.session
    const board = s.boardId
    if (!board || s.playing || s.ephemeral || this.going.has(id)) return false
    const n = s.state.nodes.get(id)
    if (!n || n.type !== 'i' || !n.vis || n.src == null) return false
    const src = source ? source(n.src) : n.src
    const lang = langOf(src)
    // the learner's own checks on this card's functions run with it (the red pen, agents/redtest.ts); with none, the
    // source runs as it is
    const tests = testsFor(n.src, s.state)
    s.beginStep()
    s.apply({ t: this.now(), op: 'run', id })
    const step = s.currentStep()
    this.going.set(id, { board, step })
    this.changed()
    void this.api.run(id, tests.length ? harness(src, lang, tests) : src, lang, board).catch((e): RunResult => ({ out: '', err: String(e?.message ?? e) })).then((r) => {
      const g = this.going.get(id)
      // a newer run of the card (after an undo and a run again) owns its mark
      if (g && g.board === board && g.step === step) {
        this.going.delete(id)
        this.changed()
      }
      if (r.cancelled || s.boardId !== board || !s.isLive(step) || !s.state.nodes.get(id)) return
      const run = tests.length ? parseRun(r, tests) : null
      const t = this.now()
      s.apply({ t, op: 'out', id, ...(run ? runOut(run) : outOf(r)) }, step)
      // the red pen reads the checks that did report, even when the output was cut
      if (run && (!run.err || run.cut)) for (const o of redpenOps(s.state, id, run.checks, t)) s.apply(o, step)
    })
    return true
  }

  dispose(): void {
    this.off()
    this.fns.clear()
  }

  private rewind(e: Rewind): void {
    if (e.kind === 'redo' || !e.board) return
    let any = false
    if (e.kind === 'board') {
      if ([...this.going.values()].some((g) => g.board === e.board)) this.api.cancelRun(e.board)
      for (const [id, g] of this.going) if (g.board === e.board) { this.going.delete(id); any = true }
    } else {
      for (const [id, g] of this.going) {
        if (g.board !== e.board || e.step === null || g.step < e.step) continue
        this.api.cancelRun(e.board, id)
        this.going.delete(id)
        any = true
      }
    }
    if (any) this.changed()
  }

  private changed(): void {
    const ids = this.ids
    for (const fn of [...this.fns]) {
      try { fn(ids) } catch (err) { console.error(err) }
    }
  }
}
