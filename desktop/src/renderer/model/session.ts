/**
 * BoardSession: one open board — its op log (History), its storage and its derived state.
 * Every op is handed to the store before it is applied: `apply` appends to History, whose change event queues the
 * store write (sent at once when the queue is idle), and only then is the state re-derived. Writes are awaited one
 * at a time, in order; a failed write keeps the op in memory, sets `saveState` to 'retrying' (the UI shows it) and
 * is retried with backoff until it is stored, so nothing is applied and then silently lost. Undo/redo/branching
 * persist their flag flips from `HistoryChange.flipped`, with each op's current flags looked up via `all()`.
 *
 * The write queue is in persist.ts (WriteQueue); the stage (BoardStage) is in view.ts, and both are re-exported here.
 */
import type { FlutterStoreApi, Theme } from '../../shared/api'
import type { BoardState, HistoryChange, Op, StoredOp } from '../../shared/types'
import { derive, deriveFrom } from '../../shared/derive'
import { cutUnits } from '../../shared/text'
import { History } from './history'
import { isAgentOp, opSubject, type Subject, type SubjectCause } from './subject'
export { isAgentOp, opSubject, type Subject, type SubjectCause } from './subject'
import type { ProgramMode } from './program'
import { WriteQueue, type SaveIssue, type SaveState } from './persist'
export { isPermanent, type SaveIssue, type SaveState } from './persist'
export { BoardStage, keepOut } from './view'
export { focusGroup, subjectCard, surroundings } from './subject'

/** a board's title: its problem, on one line, as the store takes it (at most 500 UTF-16 units, cut at a whole
 *  grapheme so no emoji or mark is split) */
export const titleOf = (st: BoardState): string | null => {
  const t = st.nodes.get('P')?.text
  return t == null ? null : cutUnits(t.replace(/\s+/g, ' ').trim(), 500)
}

/** a step's subject: its highest-ranked op's card (the latest of equal rank), and whether the step added a card */
interface StepSubject { id: string; rank: number; adds: boolean }

/** the board's history moved under the agents: a step was undone or redone (`step`), or another board (or none)
 *  replaced `board` (`step` null). Calls and timers for that step and later ones, or for that board, are void. */
export interface Rewind { kind: 'undo' | 'redo' | 'board'; board: string | null; step: number | null }

/** a fresh deep copy (a snapshot is folded into; it must never change) */
const cloneState = (st: BoardState): BoardState => structuredClone(st)

export class BoardSession {
  boardId: string | null = null
  /** an unsaved board (the demo): nothing is written to the store */
  ephemeral = false
  private playToken: object | null = null
  private demos = 0
  /** a replay is applying ops: the Pen's writes and Undo wait */
  get playing(): boolean { return this.playToken !== null }
  /** a replay starts; keep the token and give it back to `endPlay` (a run that was cut short cannot end a newer run's play) */
  beginPlay(): object {
    return (this.playToken = {})
  }
  endPlay(token: object): void {
    if (this.playToken === token) this.playToken = null
  }
  private history = new History()
  /** each step's subject (`subjectOf`), kept for undone steps too (redo frames them again) */
  private steps = new Map<number, StepSubject>()
  private subj: Subject = { id: null, cause: 'open', v: 0 }
  /** a new board not yet in the store: the first write creates it */
  private unborn = false
  /** the open board's own theme (null: follows the system); a demo's and an unborn board's is in memory until stored */
  private themeNow: Theme | null = null
  private themeFns = new Set<(t: Theme | null) => void>()
  /** the person's choice of where the open board's code lives (model/program.ts `ProgramMode`): 'auto' follows the rule */
  private modeNow: ProgramMode = 'auto'
  /** where each board's choice is kept (the app gives ui/drafts.ts): read when a board opens, written when it changes */
  programPrefs: { get(id: string): ProgramMode; set(id: string, m: ProgramMode): void } | null = null
  /** the title the store holds for the open board */
  private title: string | null = null
  /** the restore's snapshot: the derived state of the live ops up to `seq`, valid until a flag at or before it flips */
  private base: { seq: number; state: BoardState } | null = null
  private unsub: (() => void) | null = null
  private current: BoardState = derive([])
  private stale = false
  private fns = new Set<(s: BoardState) => void>()
  private notifyQueued = false
  private opening = 0
  private writes: WriteQueue
  private appliedFns = new Set<(ops: Op[], step: number) => void>()
  private rewindFns = new Set<(e: Rewind) => void>()

  constructor(private store: FlutterStoreApi = window.flutter.store, opts: { retryMs?: number } = {}) {
    this.writes = new WriteQueue(store, opts.retryMs ?? 500)
  }

  get saveState(): SaveState { return this.writes.saveState }
  get saveIssue(): SaveIssue { return this.writes.saveIssue }
  /** resolves when every write queued so far is stored (it waits through retries): true when each one is in the
   *  store or a recovery file, false while any is held only in memory (the quit guard then asks) */
  flush(): Promise<boolean> { return this.writes.flush() }
  /** the ops not yet stored anywhere: queued, or held after both the store and the recovery file failed */
  pendingOps(): StoredOp[] { return this.writes.pendingOps() }
  /** 'saved', 'saving', or 'retrying' (a write failed: the work is kept in memory and retried with backoff), and the
   *  sticky issue: 'recovered' (a write the store rejected for good is in a recovery file) or 'lost' (that failed too) */
  onSaveState(fn: (s: SaveState, issue: SaveIssue) => void): () => void { return this.writes.onSaveState(fn) }

  /** the derived live state (derived lazily: a burst of ops derives once) */
  get state(): BoardState {
    if (this.stale) {
      const b = this.base
      this.current = b ? deriveFrom(cloneState(b.state), this.history.all().filter((o) => o.seq > b.seq && !o.undone).map((o) => o.op)) : derive(this.history.live())
      this.stale = false
    }
    return this.current
  }
  /** the open board's log: every op with its flags (a recording keeps the live ones) */
  storedOps(): StoredOp[] { return this.history.all() }
  /** every card id in the board's log, undone and dead ops included */
  usedIds(): string[] {
    const ids: string[] = []
    for (const o of this.history.all()) {
      const op = o.op as { op: string; id?: unknown }
      if ((op.op === 'question' || op.op === 'idea') && typeof op.id === 'string') ids.push(op.id)
    }
    return ids
  }
  /** the seq of the snapshot the open board's state is folded from, if any (a test hook) */
  get restoredFrom(): number | null { return this.base?.seq ?? null }
  /** what the latest change was about: the camera frames it */
  get subject(): Subject { return this.subj }
  /** the subject step `step` had when it was applied (undefined: a step with none, or no such step) */
  subjectOf(step: number): string | undefined { return this.steps.get(step)?.id }
  get canUndo(): boolean { return this.history.canUndo }
  get canRedo(): boolean { return this.history.canRedo }

  /** restore a stored board: its ops (from the latest snapshot where one is still valid) and its title */
  async open(boardId: string): Promise<void> {
    const token = ++this.opening
    // writes to this board still queued would be missing from what the store returns: wait for them
    if (this.writes.has(boardId)) await this.flush()
    if (token !== this.opening) return
    const { ops, snapshot, title, theme } = await this.store.openBoard(boardId)
    if (token !== this.opening) return // a later open() won
    this.reset(boardId, new History(ops), false)
    this.putTheme(theme ?? null)
    this.title = title
    // History may count a half-undone step as undone; the snapshot holds only if every flag up to it is as stored
    if (snapshot) {
      const now = new Map(this.history.all().map((o) => [o.seq, o.undone]))
      if (ops.every((o) => o.seq > snapshot.seq || now.get(o.seq) === o.undone)) this.base = snapshot
    }
    this.changed()
  }

  /** a new board: it has an id at once, but is stored only when something is written on it */
  openNew(): string {
    ++this.opening
    const id = crypto.randomUUID()
    this.reset(id, new History(), false)
    this.unborn = true
    this.title = ''
    this.putTheme(null)
    this.changed()
    return id
  }

  /** a fresh board that is never stored (the bundled demo); the next `open` leaves it */
  openEphemeral(): void {
    ++this.opening // an open() still loading must not replace it
    this.reset('(demo)#' + ++this.demos, new History(), true) // a new id each time: the stage forgets the last demo's places
    this.putTheme(null)
    this.changed()
  }

  /** no board open (the board list); queued writes still go out */
  close(): void {
    ++this.opening
    this.reset(null, new History(), false)
    this.putTheme(null)
    this.changed()
  }

  /** the open board is new and not stored yet (it is stored with its first write, or when the person first types) */
  get unsaved(): boolean { return this.unborn }

  /** the person typed on a new board: it is stored now, still empty (its title follows its problem once placed), so
   *  what the Pen holds always has a board to be kept with and every way out keeps it (ui/drafts.ts). A board
   *  nothing was typed on stays unsaved. Not for the demo */
  storeNow(): void {
    const id = this.boardId
    if (!id || this.ephemeral || !this.unborn) return
    this.unborn = false
    this.writes.enqueue({ kind: 'create', id, title: '' })
    if (this.themeNow) this.writes.enqueue({ kind: 'theme', id, theme: this.themeNow })
  }

  /** the open board's own theme: 'light', 'dark', or null (follows the system) */
  get theme(): Theme | null { return this.themeNow }

  /** `fn` hears of every change of the theme, synchronously: another board opening, or `setTheme` */
  onTheme(fn: (t: Theme | null) => void): () => void {
    this.themeFns.add(fn)
    return () => { this.themeFns.delete(fn) }
  }

  /** the person's choice for this board. Not an edit (no step, no undo): stored at once on a stored board, with its
   *  creation on a new one, never for the demo */
  setTheme(t: Theme | null): void {
    if (t === this.themeNow) return
    this.putTheme(t)
    const id = this.boardId
    if (id && !this.ephemeral && !this.unborn) this.writes.enqueue({ kind: 'theme', id, theme: t })
  }

  /** where the open board's code lives: the rule ('auto'), the column anyway ('left') or the board ('board') */
  get programMode(): ProgramMode { return this.modeNow }

  /** the person's choice for this board ("move code to the left", "back to the board", "make this a program"). Not
   *  an edit (no step, no undo): kept with the board at once, never for the demo. Listeners hear of it as a change */
  setProgramMode(m: ProgramMode): void {
    if (m === this.modeNow || !this.boardId) return
    this.modeNow = m
    if (!this.ephemeral) this.programPrefs?.set(this.boardId, m)
    this.changed(false)
  }

  private putTheme(t: Theme | null): void {
    if (t === this.themeNow) return
    this.themeNow = t
    for (const fn of [...this.themeFns]) {
      try { fn(t) } catch (err) { console.error(err) }
    }
  }

  private reset(id: string | null, h: History, ephemeral: boolean): void {
    const was = this.boardId
    this.unsub?.()
    this.unsub = null
    this.ephemeral = ephemeral
    this.playToken = null
    this.boardId = id
    this.history = h
    this.unborn = false
    this.title = null
    this.base = null
    this.modeNow = id && !ephemeral && this.programPrefs ? this.programPrefs.get(id) : 'auto'
    if (id && !ephemeral) this.unsub = h.onChange((e) => this.persist(e))
    this.steps.clear()
    for (const o of h.all()) this.note(o.step, o.op)
    this.setSubject(this.liveSubject(), 'open')
    if (was !== null) this.rewound({ kind: 'board', board: was, step: null })
  }

  /** record op's subject on its step; true when it is the step's subject now */
  private note(step: number, op: Op): boolean {
    const o = opSubject(op)
    if (!o) return false
    const was = this.steps.get(step)
    if (was && was.rank > o.rank) {
      if (o.adds) was.adds = true
      return false
    }
    this.steps.set(step, { id: o.id, rank: o.rank, adds: o.adds || !!was?.adds })
    return true
  }

  /** the subject of the newest live step that has one; else the problem (null on an empty board) */
  private liveSubject(): string | null {
    let best = -1
    for (const o of this.history.all()) if (!o.undone && o.step > best && this.steps.has(o.step)) best = o.step
    if (best >= 0) return this.steps.get(best)!.id
    return this.history.live().some((o) => o.op === 'problem') ? 'P' : null
  }

  private setSubject(id: string | null, cause: SubjectCause): void {
    this.subj = { id, cause, v: this.subj.v + 1 }
  }

  /** a new user step: the ops applied after it undo together */
  beginStep(): void {
    this.need()
    this.history.beginStep()
  }

  /** `step`: the step the op belongs to (default: the current one); an agent's reply names the step it was asked
   *  for, so undoing that step takes the reply back with it. `agent`: an agent applies it (a card it makes, a picture
   *  card, is an agent's change to frame: never the person's). A `fig` an agent puts on a card that is not its step's
   *  subject (the Visualizer redrawing its picture card in place, on a later line's step) makes that card the subject
   *  (`redraw`): no move while it is in view, one glide if it left the view (Plan 3 Task 2) */
  apply(op: Op, at?: number, agent = false): void {
    this.need()
    const { step } = this.history.append(op, at) // → persist(): the store write is issued here, before the state changes
    if (this.note(step, op)) this.setSubject(this.steps.get(step)!.id, agent || isAgentOp(op) ? 'agent' : 'write')
    else if (agent && op.op === 'fig' && this.steps.get(step)?.id !== op.id) this.setSubject(op.id, 'redraw')
    this.changed()
    // not while a replay or the demo plays (their ops are not the person's or an agent's doing)
    if (!this.playing && !this.ephemeral) for (const fn of [...this.appliedFns]) {
      try { fn([op], step) } catch (err) { console.error(err) }
    }
  }

  /** `fn` hears of ops applied by `apply` (the person's or an agent's), with their step, right after they are
   *  applied. Not during a replay or the demo, and not when a stored board is restored. */
  onApplied(fn: (ops: Op[], step: number) => void): () => void {
    this.appliedFns.add(fn)
    return () => { this.appliedFns.delete(fn) }
  }

  /** `fn` hears of every undo, redo and board switch, synchronously, before any listener of `onChange` */
  onRewind(fn: (e: Rewind) => void): () => void {
    this.rewindFns.add(fn)
    return () => { this.rewindFns.delete(fn) }
  }

  private rewound(e: Rewind): void {
    for (const fn of [...this.rewindFns]) {
      try { fn(e) } catch (err) { console.error(err) }
    }
  }

  /** true when step `step` is on the board (it has ops, none undone) */
  isLive(step: number): boolean {
    return this.history.isLive(step)
  }

  /** the step of the newest live (not undone) step: the one the next action belongs to; agents tag requests with it
   *  (0 on a board with no live step) */
  currentStep(): number {
    return this.history.lastLive ?? 0
  }

  /** undo frames what the board is about once the step is gone: for a step that added a card, the subject of the
   *  newest live step before it (else the problem); for a fold, move or text change, the card it changed back */
  undo(): void {
    const st = this.history.lastLive
    if (!this.history.undo()) return
    const was = st === null ? undefined : this.steps.get(st)
    this.setSubject(was && !was.adds ? was.id : this.liveSubject(), 'undo')
    if (st !== null && this.boardId) this.rewound({ kind: 'undo', board: this.boardId, step: st })
    this.changed()
  }
  /** redo frames the subject the step had when first done */
  redo(): void {
    const st = this.history.nextRedo
    if (!this.history.redo()) return
    this.setSubject((st !== null && this.steps.get(st)?.id) || this.liveSubject(), 'redo')
    if (st !== null && this.boardId) this.rewound({ kind: 'redo', board: this.boardId, step: st })
    this.changed()
  }

  /** listeners hear about changes once per burst (a microtask later), with the current state */
  onChange(fn: (s: BoardState) => void): () => void {
    this.fns.add(fn)
    return () => { this.fns.delete(fn) }
  }

  /** the board's title follows its problem (written after the ops that changed it) */
  private retitle(s: BoardState): void {
    const id = this.boardId
    if (!id || this.ephemeral || this.unborn || this.title === null) return
    const t = titleOf(s)
    if (t === null || t === this.title) return
    this.title = t
    this.writes.enqueue({ kind: 'title', id, title: t })
  }

  private need(): void {
    if (!this.boardId) throw new Error('BoardSession: no board open')
  }

  private persist(e: HistoryChange): void {
    const id = this.boardId
    if (!id || this.ephemeral) return
    if (e.flipped?.length && this.base && e.flipped.some((q) => q <= this.base!.seq)) this.base = null
    if (!e.added && !e.flipped?.length) return
    if (this.unborn) this.storeNow()
    if (e.added) this.writes.enqueue({ kind: 'append', id, ops: [e.added] })
    if (e.flipped?.length) {
      const all = new Map(this.history.all().map((o) => [o.seq, o]))
      const groups = new Map<string, { undone: boolean; dead: boolean; seqs: number[] }>()
      for (const seq of e.flipped) {
        const o = all.get(seq)
        if (!o) continue
        const k = (o.undone ? 'u' : '-') + (o.dead ? 'd' : '-')
        let g = groups.get(k)
        if (!g) groups.set(k, (g = { undone: o.undone, dead: o.dead, seqs: [] }))
        g.seqs.push(seq)
      }
      for (const g of groups.values()) this.writes.enqueue({ kind: 'flags', id, seqs: g.seqs, flags: { undone: g.undone, dead: g.dead } })
    }
  }

  /** `stale`: the ops changed (the state is derived again); false: only how it is shown changed */
  private changed(stale = true): void {
    if (stale) this.stale = true
    if (this.notifyQueued) return
    this.notifyQueued = true
    queueMicrotask(() => {
      this.notifyQueued = false
      const s = this.state
      this.retitle(s)
      for (const fn of [...this.fns]) {
        try { fn(s) } catch (err) { console.error(err) }
      }
    })
  }
}
