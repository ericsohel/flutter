/**
 * BoardSession: one open board — its op log (History), its storage and its derived state.
 * Every op is handed to the store before it is applied: `apply` appends to History, whose change event queues the
 * store write (sent at once when the queue is idle), and only then is the state re-derived. Writes are awaited one
 * at a time, in order; a failed write keeps the op in memory, sets `saveState` to 'retrying' (the UI shows it) and
 * is retried with backoff until it is stored, so nothing is applied and then silently lost. Undo/redo/branching
 * persist their flag flips from `HistoryChange.flipped`, with each op's current flags looked up via `all()`.
 *
 * BoardStage: ties a session to the screen — cards (BoardView), links (canvas), layout (worker) and motion (springs,
 * camera, frame loop) — plus the minimal stage input (pan, pinch zoom, recentre).
 */
import type { CameraState, FlutterStoreApi } from '../../shared/api'
import type { BoardNode, BoardState, HistoryChange, Op, StoredOp } from '../../shared/types'
import { derive, deriveFrom } from '../../shared/derive'
import { cutUnits } from '../../shared/text'
import { History } from './history'
import { LayoutClient } from '../layout/client'
import { localShape, sizeOf } from '../layout/shapes'
import type { LNode, LayoutInput, Target } from '../layout/solve'
import { Camera, type Box, type FocusCause, type KeepOut } from '../motion/camera'
import { startLoop } from '../motion/loop'
import { frameMeter } from '../motion/meter'
import { BoardView } from '../render/cards'
import { drawLinks, LinkRouter, type LinkColors } from '../render/links'

export type SaveState = 'saved' | 'saving' | 'retrying'
type Write =
  | { kind: 'create'; id: string; title: string }
  | { kind: 'append'; id: string; ops: StoredOp[] }
  | { kind: 'flags'; id: string; seqs: number[]; flags: { undone: boolean; dead: boolean } }
  | { kind: 'title'; id: string; title: string }
export type SaveIssue = null | 'recovered' | 'lost'
const MAX_RETRY_MS = 30000

/** errors retrying cannot fix: main's validation, an unknown board, a seq the store already holds */
export const isPermanent = (err: unknown): boolean =>
  /invalid argument|unknown board|UNIQUE constraint/i.test(err instanceof Error ? err.message : String(err))

/** a board's title: its problem, on one line, as the store takes it (at most 500 UTF-16 units, cut at a whole
 *  grapheme so no emoji or mark is split) */
export const titleOf = (st: BoardState): string | null => {
  const t = st.nodes.get('P')?.text
  return t == null ? null : cutUnits(t.replace(/\s+/g, ' ').trim(), 500)
}

/**
 * What a change was about: the card the camera frames after it (`id`; null: an empty board), who made the change
 * (`cause`) and a counter that moves on every change with a subject (`v`).
 */
export type SubjectCause = 'write' | 'undo' | 'redo' | 'open' | 'agent'
export interface Subject { id: string | null; cause: SubjectCause; v: number }

/** ops an agent writes (Flutter, the board): never the person's own change */
const AGENT_OPS = new Set(['think', 'suggest', 'redpen', 'sig', 'livefig', 'phase'])
export const isAgentOp = (op: Op): boolean => AGENT_OPS.has(op.op) || (op.op === 'shape' && !op.mine)

/**
 * The card an op is about, and how much it says about its step: 2 a new card (or the problem) or a fold (a claim
 * closes a question: the folded question), 1 a change to a card (text, move, kind, a figure, a run). Ops that only
 * go with another (a link, a strike, a `from`) and the agents' ops have none.
 */
export function opSubject(op: Op): { id: string; rank: number; adds: boolean } | null {
  switch (op.op) {
    case 'problem': return { id: 'P', rank: 2, adds: true }
    case 'question':
    case 'idea': return { id: op.id, rank: 2, adds: true }
    case 'close': return { id: op.id, rank: 2, adds: false }
    case 'restate': return { id: 'P', rank: 1, adds: false }
    case 'text':
    case 'move':
    case 'kind':
    case 'fig':
    case 'run':
    case 'out': return { id: op.id, rank: 1, adds: false }
    case 'shape': return op.mine ? { id: op.q, rank: 1, adds: false } : null
    default: return null
  }
}

/** a step's subject: its highest-ranked op's card (the latest of equal rank), and whether the step added a card */
interface StepSubject { id: string; rank: number; adds: boolean }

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
  saveState: SaveState = 'saved'
  private queue: Write[] = []
  /** writes the store refused for good whose recovery file failed too: kept here (never dropped), with the store's
   *  error, and offered to the recovery file again on every flush */
  private lost: Array<{ w: Write; error: string }> = []
  private draining = false
  private waiters: Array<() => void> = []
  saveIssue: SaveIssue = null
  private saveFns = new Set<(s: SaveState, issue: SaveIssue) => void>()
  private retryMs: number

  constructor(private store: FlutterStoreApi = window.flutter.store, opts: { retryMs?: number } = {}) {
    this.retryMs = opts.retryMs ?? 500
  }

  /** the derived live state (derived lazily: a burst of ops derives once) */
  get state(): BoardState {
    if (this.stale) {
      const b = this.base
      this.current = b ? deriveFrom(cloneState(b.state), this.history.all().filter((o) => o.seq > b.seq && !o.undone).map((o) => o.op)) : derive(this.history.live())
      this.stale = false
    }
    return this.current
  }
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
    if (this.queue.some((w) => w.id === boardId)) await this.flush()
    if (token !== this.opening) return
    const { ops, snapshot, title } = await this.store.openBoard(boardId)
    if (token !== this.opening) return // a later open() won
    this.reset(boardId, new History(ops), false)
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
    this.changed()
    return id
  }

  /** a fresh board that is never stored (the bundled demo); the next `open` leaves it */
  openEphemeral(): void {
    ++this.opening // an open() still loading must not replace it
    this.reset('(demo)#' + ++this.demos, new History(), true) // a new id each time: the stage forgets the last demo's places
    this.changed()
  }

  /** no board open (the board list); queued writes still go out */
  close(): void {
    ++this.opening
    this.reset(null, new History(), false)
    this.changed()
  }

  private reset(id: string | null, h: History, ephemeral: boolean): void {
    this.unsub?.()
    this.unsub = null
    this.ephemeral = ephemeral
    this.playToken = null
    this.boardId = id
    this.history = h
    this.unborn = false
    this.title = null
    this.base = null
    if (id && !ephemeral) this.unsub = h.onChange((e) => this.persist(e))
    this.steps.clear()
    for (const o of h.all()) this.note(o.step, o.op)
    this.setSubject(this.liveSubject(), 'open')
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

  apply(op: Op): void {
    this.need()
    const { step } = this.history.append(op) // → persist(): the store write is issued here, before the state changes
    if (this.note(step, op)) this.setSubject(this.steps.get(step)!.id, isAgentOp(op) ? 'agent' : 'write')
    this.changed()
  }

  /** undo frames what the board is about once the step is gone: for a step that added a card, the subject of the
   *  newest live step before it (else the problem); for a fold, move or text change, the card it changed back */
  undo(): void {
    const st = this.history.lastLive
    if (!this.history.undo()) return
    const was = st === null ? undefined : this.steps.get(st)
    this.setSubject(was && !was.adds ? was.id : this.liveSubject(), 'undo')
    this.changed()
  }
  /** redo frames the subject the step had when first done */
  redo(): void {
    const st = this.history.nextRedo
    if (!this.history.redo()) return
    this.setSubject((st !== null && this.steps.get(st)?.id) || this.liveSubject(), 'redo')
    this.changed()
  }

  /** listeners hear about changes once per burst (a microtask later), with the current state */
  onChange(fn: (s: BoardState) => void): () => void {
    this.fns.add(fn)
    return () => { this.fns.delete(fn) }
  }

  /** resolves when every write queued so far is stored (it waits through retries): true when each one is in the
   *  store or a recovery file, false while any is held only in memory (the quit guard then asks) */
  async flush(): Promise<boolean> {
    // writes lost before this flush get another try at the recovery file (not those that just failed in it)
    const n = this.lost.length
    if (this.draining || this.queue.length) await new Promise<void>((r) => this.waiters.push(r))
    if (n) {
      const earlier = this.lost.splice(0, n)
      for (const { w, error } of earlier) await this.recover(w, error)
      if (!this.lost.length && this.saveIssue === 'lost') this.setIssue('recovered')
    }
    return !this.lost.length
  }

  /** the ops not yet stored anywhere: queued, or held after both the store and the recovery file failed */
  pendingOps(): StoredOp[] {
    return [...this.queue, ...this.lost.map((l) => l.w)].flatMap((w) => (w.kind === 'append' ? w.ops : []))
  }

  /** 'saved', 'saving', or 'retrying' (a write failed: the work is kept in memory and retried with backoff), and the
   *  sticky issue: 'recovered' (a write the store rejected for good is in a recovery file) or 'lost' (that failed too) */
  onSaveState(fn: (s: SaveState, issue: SaveIssue) => void): () => void {
    this.saveFns.add(fn)
    return () => { this.saveFns.delete(fn) }
  }

  /** the board's title follows its problem (written after the ops that changed it) */
  private retitle(s: BoardState): void {
    const id = this.boardId
    if (!id || this.ephemeral || this.unborn || this.title === null) return
    const t = titleOf(s)
    if (t === null || t === this.title) return
    this.title = t
    this.enqueue({ kind: 'title', id, title: t })
  }

  private need(): void {
    if (!this.boardId) throw new Error('BoardSession: no board open')
  }

  private persist(e: HistoryChange): void {
    const id = this.boardId
    if (!id || this.ephemeral) return
    if (e.flipped?.length && this.base && e.flipped.some((q) => q <= this.base!.seq)) this.base = null
    if (!e.added && !e.flipped?.length) return
    if (this.unborn) {
      this.unborn = false
      this.enqueue({ kind: 'create', id, title: '' })
    }
    if (e.added) this.enqueue({ kind: 'append', id, ops: [e.added] })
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
      for (const g of groups.values()) this.enqueue({ kind: 'flags', id, seqs: g.seqs, flags: { undone: g.undone, dead: g.dead } })
    }
  }

  /** queue a write; writes go out one at a time, in order. Consecutive appends waiting behind the one in flight
   *  travel together. The first write of an idle queue is sent at once (synchronously, before the op is applied). */
  private enqueue(w: Write): void {
    const last = this.queue[this.queue.length - 1]
    const inFlight = this.draining && this.queue.length === 1
    if (w.kind === 'append' && last?.kind === 'append' && last.id === w.id && !inFlight) last.ops.push(...w.ops)
    else this.queue.push(w)
    void this.drain()
  }

  private async drain(): Promise<void> {
    if (this.draining) return
    this.draining = true
    this.setSave('saving')
    let delay = this.retryMs
    while (this.queue.length) {
      const w = this.queue[0]
      try {
        if (w.kind === 'append') await this.store.appendOps(w.id, w.ops)
        else if (w.kind === 'flags') await this.store.setFlags(w.id, w.seqs, w.flags)
        else if (w.kind === 'create') await this.store.createBoard(w.title, w.id)
        else await this.store.renameBoard(w.id, w.title)
        this.queue.shift()
        delay = this.retryMs
        if (this.saveState === 'retrying') this.setSave('saving')
      } catch (err) {
        if (isPermanent(err) && w.kind === 'append' && w.ops.length > 1) {
          // a batch: find the op the store refuses by sending them one at a time
          this.queue.splice(0, 1, ...w.ops.map((o): Write => ({ kind: 'append', id: w.id, ops: [o] })))
          continue
        }
        if (isPermanent(err)) {
          // the store will never take this write (it rejects it, or the board is gone): keep it in a recovery file,
          // say so, and let the writes behind it through
          await this.recover(w, err)
          this.queue.shift()
          delay = this.retryMs
          if (this.saveState === 'retrying') this.setSave('saving')
          continue
        }
        // a transient failure: the op stays applied and queued; retry with backoff until it is stored
        if (this.saveState !== 'retrying') console.warn('Flutter could not save the board; retrying:', err)
        this.setSave('retrying')
        await new Promise((r) => setTimeout(r, delay))
        delay = Math.min(delay * 2, MAX_RETRY_MS)
      }
    }
    this.draining = false
    this.setSave('saved')
    for (const f of this.waiters.splice(0)) f()
  }

  /** keep a refused write in a recovery file; if that fails too, hold it in `lost` */
  private async recover(w: Write, err: unknown): Promise<void> {
    const error = err instanceof Error ? err.message : String(err)
    const { id: _id, ...rest } = w
    const writes = [rest]
    try {
      const path = await this.store.writeRecovery(w.id, { writes, error })
      console.warn('Flutter could not save some changes; kept in', path, '-', error)
      if (this.saveIssue !== 'lost') this.setIssue('recovered')
    } catch (e) {
      console.error('Flutter could not save some changes, nor write a recovery file:', error, e, JSON.stringify(writes))
      this.lost.push({ w, error })
      this.setIssue('lost')
    }
  }

  private setIssue(i: SaveIssue): void {
    if (i === this.saveIssue) return
    this.saveIssue = i
    this.emitSave()
  }

  private setSave(s: SaveState): void {
    if (s === this.saveState) return
    this.saveState = s
    this.emitSave()
  }

  private emitSave(): void {
    for (const fn of [...this.saveFns]) {
      try { fn(this.saveState, this.saveIssue) } catch (err) { console.error(err) }
    }
  }

  private changed(): void {
    this.stale = true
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

// ---------------------------------------------------------------------------------------------------------------

/** screen px hidden by chrome: the top bar, the Pen, and Flutter's margin on a wide window */
export const keepOut = (w: number): KeepOut => ({ top: 64, bottom: 140, right: w > 760 ? 310 : 0 })
/** a layout result still not back after this long is given up on (a new request is queued behind it) */
const LAYOUT_STALL_MS = 1000
const MIN_SCALE = 0.9
const MIN_SCALE_BACK = 0.75

function union(boxes: Box[]): Box | null {
  if (!boxes.length) return null
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const b of boxes) {
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y)
    x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h)
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/**
 * What the camera frames around card `at` (ids from `vis`, the shown and placed ones):
 * - a card (or question) on a question: that question, its cards and sub-questions, and the question's parent;
 * - a card on the problem: the problem, its own cards (its shape) and `at` — never the top-level questions, which
 *   also hang from P and would make the focus most of the board.
 */
export function focusGroup(st: BoardState, at: string, vis: readonly string[]): string[] {
  const an = st.nodes.get(at)
  if (!an) return []
  const qid = an.type === 'i' ? an.parent ?? 'P' : an.id
  if (qid === 'P') return vis.filter((id) => id === 'P' || id === at || (st.nodes.get(id)?.parent === 'P' && st.nodes.get(id)?.type === 'i'))
  const parent = st.nodes.get(qid)?.parent
  return vis.filter((id) => id === qid || id === parent || st.nodes.get(id)?.parent === qid)
}

/**
 * The shown card that stands for subject `id`: the card itself when shown, else its nearest shown ancestor (an idea
 * folded into a closed question: that question), else the latest shown card.
 */
export function subjectCard(st: BoardState, id: string | null, vis: readonly string[]): string {
  const shown = new Set(vis)
  for (let at = id ?? undefined, hops = 0; at && hops < 64; hops++) {
    if (shown.has(at)) return at
    at = st.nodes.get(at)?.parent ?? (at !== 'P' && st.nodes.has(at) ? 'P' : undefined)
  }
  return vis[vis.length - 1]
}

/** what is worth seeing around the subject, in order: the problem, the subject's question, the cards it links to */
export function surroundings(st: BoardState, at: string, vis: readonly string[]): string[] {
  const shown = new Set(vis)
  const n = st.nodes.get(at)
  const out = ['P', n?.type === 'i' ? n.parent ?? 'P' : n?.parent ?? 'P']
  for (const l of st.links) {
    if (l.a === at) out.push(l.b)
    else if (l.b === at) out.push(l.a)
  }
  return [...new Set(out)].filter((id) => id !== at && shown.has(id))
}

function readColors(): LinkColors {
  const cs = getComputedStyle(document.documentElement)
  const v = (k: string, d: string) => cs.getPropertyValue(k).trim() || d
  return { ink: v('--ink', '#1b1916'), ink2: v('--ink2', '#5c5750'), ink3: v('--ink3', '#9a948a'), red: v('--red', '#b3362c'), rule: v('--rule', '#d9d2c4') }
}

export class BoardStage {
  readonly el: HTMLElement
  private world: HTMLElement
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D | null
  private view: BoardView
  private layout: LayoutClient
  private camera: Camera
  private stop: () => void
  private off: Array<() => void> = []
  private colors: LinkColors
  private needLayout = false
  private inFlight = 0 // when the current request was sent (0: none)
  private linksDirty = true
  /** the links' routes, chosen from the targets once per layout result (`routeVersion`), not per frame */
  private router = new LinkRouter()
  private routeVersion = 0
  private cam = { x: NaN, y: NaN, s: NaN }
  private rest = false
  private placed = new Set<string>()
  /** the session subject counter the camera last framed */
  private subjectV = -1
  /** the card the camera frames (the subject, or the nearest shown card standing for it) */
  private subjectId: string | null = null
  /** a change was framed and the board has not come to rest since: later results may correct it once */
  private settling = false
  /** the window changed size since the last result */
  private resized = false
  private dpr = 1
  private boardId: string | null = null

  constructor(host: HTMLElement, private session: BoardSession) {
    this.el = document.createElement('div')
    this.el.id = 'stage'
    this.canvas = document.createElement('canvas')
    this.canvas.id = 'links'
    this.world = document.createElement('div')
    this.world.id = 'world'
    this.el.append(this.canvas, this.world)
    host.appendChild(this.el)
    this.ctx = this.canvas.getContext('2d')
    this.colors = readColors()
    this.view = new BoardView(this.world)
    this.view.onSize = () => { this.needLayout = true }
    this.layout = this.newLayout()
    this.camera = BoardStage.homeCamera()
    this.sizeCanvas()
    this.off.push(session.onChange((s) => {
      if (session.boardId !== this.boardId) this.switchBoard(session.boardId)
      this.view.render(s)
      this.linksDirty = true
      this.needLayout = true
    }))
    this.boardId = session.boardId
    this.view.render(session.state)
    this.needLayout = true
    this.bindInput()
    this.stop = startLoop((dt, now) => {
      frameMeter.begin(now)
      this.tick(dt, now)
      frameMeter.end()
    })
  }

  /** the layout's transport ('worker') and what it has done; for the perf overlay and the e2e */
  layoutStats(): { transport: string; requests: number; sent: number; answered: number; lastMs: number } {
    return { transport: this.layout.transport, ...this.layout.stats }
  }

  private newLayout(): LayoutClient {
    const l = new LayoutClient()
    l.onResult((t) => this.placeAll(t))
    l.onError((err) => {
      this.inFlight = 0
      console.error('layout failed:', err)
    })
    return l
  }

  /** world (0, 0), where the problem sits, at the centre of the visible area, at scale 1 */
  private static homeCamera(): Camera {
    const ko = keepOut(innerWidth)
    return new Camera(innerWidth, innerHeight, {
      x: (innerWidth - ko.right) / 2, y: ko.top + (innerHeight - ko.top - ko.bottom) / 2, s: 1
    })
  }

  /** another board: nothing carries over (cards, places, the layout's memory, the newest card, the camera and a
   *  pan or zoom held on the last board); its first placement frames its newest card */
  private switchBoard(id: string | null): void {
    this.boardId = id
    this.camera = BoardStage.homeCamera()
    this.view.clear()
    this.layout.dispose()
    this.layout = this.newLayout()
    this.inFlight = 0
    this.placed.clear()
    this.lastSide.clear()
    this.subjectV = -1
    this.subjectId = null
    this.settling = false
  }

  /** a test hook: how often each card's layout target moved after its first place */
  retargetCounts(): ReadonlyMap<string, number> {
    return this.view.retargets
  }

  /** a test hook: the camera's state, the card it frames and the visible area */
  cameraState(): CameraState {
    const c = this.camera
    const ko = keepOut(innerWidth)
    return {
      x: c.x, y: c.y, s: c.s, target: c.targetView, hold: c.userHold, overview: c.overviewOn, subject: this.subjectId,
      area: { x: 0, y: ko.top, w: innerWidth - ko.right, h: innerHeight - ko.top - ko.bottom }
    }
  }

  /** overview on: glide out to the whole board; off: back to the view from before */
  overview(on: boolean): void {
    this.camera.overview(on)
  }

  /** a test hook: each placed card's layout target */
  targetPositions(): Record<string, [number, number]> {
    return this.view.targets()
  }

  /** a card was clicked (not a button on it) */
  onPick: ((id: string) => void) | null = null

  /** ring the Pen's target */
  select(id: string | null): void {
    this.view.select(id)
  }

  dispose(): void {
    this.stop()
    for (const f of this.off) f()
    this.layout.dispose()
    this.view.dispose()
    this.el.remove()
  }

  /** one frame: maybe ask for layout, step camera and springs, write transforms, redraw links. Never reads layout. */
  private tick(dt: number, now: number): void {
    if (this.needLayout && (!this.inFlight || now - this.inFlight > LAYOUT_STALL_MS)) this.requestLayout(now)
    const camMoving = this.camera.step(dt)
    const cardsMoving = this.view.tick(dt)
    const { x, y, s } = this.camera
    const camMoved = x !== this.cam.x || y !== this.cam.y || s !== this.cam.s
    if (camMoved) {
      this.world.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + s + ')'
      this.cam.x = x
      this.cam.y = y
      this.cam.s = s
    }
    if (camMoved || this.view.drew || this.linksDirty) this.drawLinks()
    const rest = !camMoving && !cardsMoving && !camMoved && !this.view.drew && !this.needLayout && !this.inFlight
    if (rest !== this.rest) {
      this.rest = rest
      this.el.dataset.rest = rest ? '1' : '0'
      if (rest) this.el.dataset.scale = String(s)
    }
    if (rest) this.settling = false
  }

  private drawLinks(): void {
    this.linksDirty = false
    const c = this.ctx
    if (!c) return
    const d = this.dpr
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, this.canvas.width, this.canvas.height)
    const { x, y, s } = this.cam
    c.setTransform(d * s, 0, 0, d * s, d * x, d * y)
    c.lineCap = 'round'
    const st = this.session.state
    drawLinks(c, st, this.view.positions, this.colors, this.router.plan(st, this.routeVersion, () => this.view.targetPlaces()))
  }

  private requestLayout(now: number): void {
    const st = this.session.state
    const nodes: LNode[] = []
    const ideas = new Map<string, BoardNode[]>()
    for (const id of st.order) {
      const n = st.nodes.get(id)!
      if (n.type === 'i' && n.vis && n.parent) {
        const a = ideas.get(n.parent)
        if (a) a.push(n)
        else ideas.set(n.parent, [n])
      }
    }
    for (const id of st.order) {
      const n = st.nodes.get(id)!
      let size = this.view.size(id)
      // a shown card is laid out only once measured (the ResizeObserver asks again); a hidden one keeps an estimate
      if (!size) {
        if (n.vis) return
        size = sizeOf(n)
      }
      const ks = ideas.get(id)
      const l: LNode = {
        id, type: n.type, parent: n.parent, from: n.from, kind: n.kind, struck: n.struck, refuted: n.refuted,
        open: n.open, vis: n.vis, order: n.order, against: n.against, w: size.w, h: size.h,
        shape: n.shape ?? (n.type !== 'i' && ks?.length ? localShape(n, ks, st.links) : undefined)
      }
      const side = this.lastSide.get(id)
      if (side) l.side = side
      nodes.push(l)
    }
    this.needLayout = false
    if (!nodes.length) {
      this.frameSubject(new Map())
      return
    }
    const input: LayoutInput = {
      nodes,
      viewport: { w: innerWidth, h: innerHeight, margin: innerWidth > 760 ? 310 : 0 },
      links: st.links
    }
    this.inFlight = now || 1
    this.layout.request(input)
  }

  private lastSide = new Map<string, 1 | -1>()

  private placeAll(t: Map<string, Target>): void {
    this.inFlight = 0
    this.lastSide.clear()
    for (const [id, p] of t) if (p.side) this.lastSide.set(id, p.side)
    const st = this.session.state
    for (const id of t.keys()) this.placed.add(id)
    // a card that left the layout (undone) is forgotten: were it ever back, it would be placed as new
    for (const id of this.placed) if (!t.has(id)) this.placed.delete(id)
    this.view.setTargets(t)
    this.routeVersion++
    this.linksDirty = true
    this.frameSubject(t)
  }

  /**
   * The camera frames the session's subject (what the latest change was about), with its cause:
   * - a new subject (the session's counter moved): the person's change ('person': it may break a hold when the
   *   subject is off-screen) or an agent's ('auto');
   * - a later result while the board settles after it ('settle': one correction glide at most);
   * - after a window resize ('resize');
   * - otherwise a reshape with no new subject ('layout': a move only if the subject left the view).
   */
  private frameSubject(t: ReadonlyMap<string, Target>): void {
    const st = this.session.state
    const sub = this.session.subject
    const vis = st.order.filter((id) => st.nodes.get(id)?.vis && t.has(id))
    let fresh = sub.v !== this.subjectV
    // a result solved before the change reached the layout lacks the subject's card: wait for the one that has it
    if (fresh && sub.id && st.nodes.get(sub.id)?.vis && !t.has(sub.id)) fresh = false
    const boxOf = (id: string) => this.view.cardBox(id)
    const boxes = (ids: readonly string[]) => ids.map(boxOf).filter((b): b is Box => !!b)
    const cards = boxes(vis)
    const board = union(cards)
    if (fresh) {
      this.subjectV = sub.v
      this.settling = true
    }
    const ko = keepOut(innerWidth)
    if (!board) {
      // an empty board: back to where its problem will appear, under the Pen
      if (fresh) this.camera.home(ko)
      return
    }
    const at = subjectCard(st, sub.id, vis)
    this.subjectId = at
    const cause: FocusCause = fresh
      ? (sub.cause === 'agent' ? 'auto' : 'person')
      : this.resized ? 'resize' : this.settling ? 'settle' : 'layout'
    this.resized = false
    const group = focusGroup(st, at, vis)
    const focus = union(boxes(group)) ?? board
    this.camera.focus(focus, {
      minScale: st.phase === 'back' ? MIN_SCALE_BACK : MIN_SCALE,
      keepOut: ko,
      board,
      subject: boxOf(at) ?? focus,
      group: boxes(group),
      around: boxes(surroundings(st, at, vis)),
      cards,
      cause
    })
  }

  private sizeCanvas(): void {
    this.dpr = devicePixelRatio || 1
    this.canvas.width = Math.round(innerWidth * this.dpr)
    this.canvas.height = Math.round(innerHeight * this.dpr)
    this.canvas.style.width = innerWidth + 'px'
    this.canvas.style.height = innerHeight + 'px'
    this.linksDirty = true
  }

  private bindInput(): void {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, type: K | string, fn: (e: never) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(type, fn as EventListener, o)
      this.off.push(() => t.removeEventListener(type, fn as EventListener, o))
    }
    on(this.el, 'wheel', (e: WheelEvent) => {
      e.preventDefault()
      const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1
      // a trackpad pinch arrives as a ctrl+wheel
      if (e.ctrlKey) this.camera.userZoom(Math.exp(-e.deltaY * k * 0.01), e.clientX, e.clientY)
      else this.camera.userPan(-e.deltaX * k, -e.deltaY * k)
    }, { passive: false })
    on(this.el, 'dblclick', (e: MouseEvent) => {
      if (!(e.target as Element).closest?.('.n')) this.camera.recentre()
    })
    on(this.world, 'click', (e: MouseEvent) => {
      const t = e.target as Element
      if (t.closest?.('button, a')) return
      const id = (t.closest?.('.n') as HTMLElement | null)?.dataset.id
      if (id) this.onPick?.(id)
    })
    on(window, 'keydown', (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '0') {
        e.preventDefault()
        this.camera.recentre()
      }
    })
    on(window, 'resize', () => {
      // re-framed once the layout for the new size is back (rows re-wrap), in one glide
      this.camera.resize(innerWidth, innerHeight, false)
      this.resized = true
      this.sizeCanvas()
      this.needLayout = true // the viewport sets how wide rows may be
    })
    // a display with another pixel ratio (the window moved) need not fire resize: watch the ratio itself
    let dprQuery: MediaQueryList | null = null
    const onDpr = () => {
      this.sizeCanvas()
      watchDpr()
    }
    const watchDpr = () => {
      dprQuery?.removeEventListener('change', onDpr)
      dprQuery = matchMedia('(resolution: ' + (devicePixelRatio || 1) + 'dppx)')
      dprQuery.addEventListener('change', onDpr)
    }
    watchDpr()
    this.off.push(() => dprQuery?.removeEventListener('change', onDpr))
    const themed = () => { this.colors = readColors(); this.linksDirty = true }
    const mq = matchMedia('(prefers-color-scheme: dark)')
    on(mq, 'change', themed)
    const mo = new MutationObserver(themed)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    this.off.push(() => mo.disconnect())
  }
}
