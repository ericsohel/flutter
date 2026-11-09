/**
 * The coordinator: it hears the person's steps from the session, asks the agents through the Brain, and applies
 * their checked replies back through the session, on the step they were asked for. Ported from the prototype's
 * place / respond / closeQ / poke (app/lantern/lantern.html L392-411, L715-722, L953-971, L985-989).
 *
 * Coach first (Plan 2's execution order): this wires Flutter, the Scribe/Placer (Task 4) and the local fallbacks.
 * After a line the Scribe and the coach start together on the line as placed (Eric's decision, 2026-11-08: the
 * prototype's coach waited for the Scribe; now Flutter's first words come a Scribe call sooner). The Scribe is asked
 * first, so main's queue still runs it ahead of the coach; its card shows `tidying…` until the reply applies or
 * fails, and if it moves or re-kinds the card, the streamed note re-anchors once when it ends (NoteStream
 * `reanchored`). The Shape agent (Task 5, below) arranges a question's ideas once the line's Scribe reply has applied; then, for an
 * idea, the Visualizer (Task 7: not awaited, one picture call at a time, so it never holds up typing or the coach;
 * Plan 3 Task 2: it proposes a ◫ diagram card, the board's own figure first with no call), and for a "draw …" card
 * with no figure of the board's own the drawing (its card shows `drawing…` until the figure lands or fails).
 *
 * The rules every agent keeps:
 *  - every request carries the step that caused it (the line's, the claim's; for a merged queue the newest live
 *    part's; only a hint and the idle phase take `session.currentStep()`), and its reply is applied on that step
 *    (undoing the step takes
 *    the reply back with it);
 *  - an undo, redo, new board or board switch cancels the calls for that step and later ones (or for that board),
 *    and a reply for a step that is no longer live, or that was rewound meanwhile, is dropped;
 *  - nothing runs during a replay or the demo (the session does not report their ops; replies are checked too);
 *  - while Claude is unavailable only the local rules run (habits), and `brain.status()` is asked every 60 s, so
 *    Flutter comes back on his own once the person logs in.
 */
import type { AskResult, FlutterBrainApi } from '../../shared/api'
import type { BoardState, Op } from '../../shared/types'
import type { BoardSession, Rewind } from '../model/session'
import { isAgentOp } from '../model/subject'
import type { CoachEvent, FailedRun } from './board'
import { CoachStream, coachRequest, habits, mergeCoachEvent } from './coach'
import { parseReply } from './guards'
import { scribeAsked, scribeOps, scribeRequest, scribeRuns } from './scribe'
import { shapeEligible, shapeOps, shapeRequest } from './shape'
import { builtinOps, diagramDesc, drawOps, drawRequest, liveKey, mayLead, visualLead, visualOps, visualRequest } from './visual'
import { figOf } from '../render/figof'
import { tidy } from '../pen/sniff'

/** a claim closes a question: Flutter speaks after the fold has settled (L409) */
export const CLOSE_MS = 1200
/** the Shape agent waits this long after the last thing that changed a question's ideas (L447) */
export const SHAPE_MS = 1200
/** a long pause becomes Resting (L986) */
export const IDLE_MS = 150_000
/** while Claude is unavailable, ask main how it is this often */
export const POLL_MS = 60_000

/** Flutter's note as it streams: the sentences shown so far (each passed noteGuard), the card it is about and its
 *  tone. `done`: the reply ended; its final `think` op is applied through the session as usual, and `about` / `tone`
 *  are then the final note's (`reanchored`: they differ from what the stream assumed, so the dock's note takes the
 *  final card and tone without re-typing). `dropped`: the reply was cancelled or became stale; the note never lands. */
export interface NoteStream {
  id: string
  step: number
  about: string
  tone: string | null
  sentences: string[]
  done: boolean
  reanchored?: boolean
  dropped?: boolean
}

/** whether Claude is usable (`online`) and whether Flutter is thinking (a coach call is running) */
export interface AgentsStatus { online: boolean; thinking: boolean }

interface Call { id: string; board: string; step: number; dead: boolean }
/** a picture to ask for: the Visualizer's for an idea, or the drawing a diagram card asked for */
interface PicJob { role: 'visual' | 'draw'; id: string; step: number }
interface Timer { step: number; h: ReturnType<typeof setTimeout> }

export interface AgentsOpts {
  /** the Pen moves to a question (the habit after a passing check selects it, as the prototype did) */
  onSelect?: (id: string) => void
  now?: () => number
}

const isObj = (x: unknown): boolean => !!x && typeof x === 'object' && !Array.isArray(x)

export class Agents {
  private calls = new Set<Call>()
  private seq = 0
  private disposed = false
  private online = true
  private poll: ReturnType<typeof setInterval> | null = null
  /** the step being collected: one onApplied per op, one event per step */
  private batch: { board: string | null; step: number; ops: Op[] } | null = null
  /** the agents are applying their own ops (the session reports them too) */
  private applying = false
  /** the coach: one running call, and the events queued behind it (merged into one when it runs) */
  private coachRun: Call | null = null
  private coachQueue: Array<{ ev: CoachEvent; step: number }> = []
  /** the habits already used on this board */
  private once = new Set<string>()
  private timers = new Set<Timer>()
  private idle: ReturnType<typeof setTimeout> | null = null
  /** the phase before Resting, given back on the next poke */
  private prevPhase: string | null = null
  private tidy = new Map<string, number>()
  /** the Shape agent: a debounce timer and the running call, per question */
  private shapeTimers = new Map<string, Timer>()
  private shapeRuns = new Map<string, Call>()
  /** pictures: one call at a time (the lowest priority in main too), the drawings first, then the newest idea's */
  private picQueue: PicJob[] = []
  private picRun: Call | null = null
  /** the job `picRun` is running */
  private picJob: PicJob | null = null
  /** the ideas (by live-picture key) the Visualizer already answered on this board, a skip included: never asked twice */
  private picAnswered = new Set<string>()
  /** the diagram cards waiting on their drawing (they show `drawing…`), and the step each was asked on */
  private drawingIds = new Map<string, number>()
  private drawFns = new Set<(ids: ReadonlySet<string>) => void>()
  private noteFns = new Set<(s: NoteStream) => void>()
  private tidyFns = new Set<(ids: ReadonlySet<string>) => void>()
  private statusFns = new Set<(s: AgentsStatus) => void>()
  private streams = new Map<string, CoachStream>()
  private offs: Array<() => void> = []
  /** the line the Pen just sent, as typed (the Scribe sees it before the Pen's tidy) */
  private lastSent: string | null = null
  /** the editor's failed runs since its last clean run, and the board they were on */
  private failed: FailedRun[] = []
  private failedBoard: string | null = null
  private now: () => number
  private onSelect: (id: string) => void

  constructor(private session: BoardSession, private brain: FlutterBrainApi, opts: AgentsOpts = {}) {
    this.now = opts.now ?? Date.now
    this.onSelect = opts.onSelect ?? (() => {})
    this.offs.push(
      session.onApplied((ops, step) => this.heard(ops, step)),
      session.onRewind((e) => this.rewind(e)),
      brain.onDelta((id, d) => this.streams.get(id)?.push(d)),
      brain.onStatus((s) => this.setOnline(s.available))
    )
    void brain.status().then((s) => this.setOnline(s.available), () => {})
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const off of this.offs) off()
    const boards = new Set([...this.calls].map((c) => c.board))
    for (const c of this.calls) c.dead = true
    for (const b of boards) this.brain.cancel({ board: b })
    this.clearTimers(() => true)
    if (this.idle) clearTimeout(this.idle)
    if (this.poll) clearInterval(this.poll)
    this.coachQueue = []
    this.picQueue = []
    this.streams.clear()
  }

  /** the person asks for a hint (on the Pen's target, if given) */
  hint(on?: string): void {
    const s = this.session
    if (this.disposed || !this.active() || !s.state.nodes.has('P')) return
    this.poke()
    this.coach({ type: 'hint', ...(on && on !== 'P' && s.state.nodes.has(on) ? { id: on } : {}) }, s.currentStep())
  }

  /** the editor ran the learner's code (Plan 3 Task 4a). A failed run is kept as context for Flutter (the last 3 since
   *  the last clean run, on this board): his prompt shows them, and he never writes the fix. A clean run clears them.
   *  Nothing is asked of him here: he reads them on his next turn (a hint, a placed card) */
  editorRan(src: string, r: { err?: string; line?: number }): void {
    const b = this.session.boardId
    if (b !== this.failedBoard) {
      this.failed = []
      this.failedBoard = b
    }
    if (!r.err) {
      this.failed = []
      return
    }
    this.failed = [...this.failed, { src, err: r.err, ...(r.line ? { line: r.line } : {}) }].slice(-3)
  }

  /** the editor's failed runs Flutter sees (this board's) */
  get failedRuns(): readonly FailedRun[] {
    return this.session.boardId === this.failedBoard ? this.failed : []
  }

  /** the person is here (typing in the Pen, touching the board): Resting ends, the idle clock starts again (L985-988) */
  poke(): void {
    if (this.disposed) return
    if (this.idle) clearTimeout(this.idle)
    this.idle = null
    if (!this.active()) return
    if (this.session.state.phase === 'resting' && this.prevPhase) {
      const p = this.prevPhase
      this.prevPhase = null
      this.applyOps([{ t: this.now(), op: 'phase', p }], this.session.currentStep())
    }
    this.idle = setTimeout(() => {
      this.idle = null
      const st = this.session.state
      if (!this.active() || !st.nodes.has('P') || st.phase === 'back' || st.phase === 'resting') return
      this.prevPhase = st.phase
      this.applyOps([{ t: this.now(), op: 'phase', p: 'resting' }], this.session.currentStep())
    }, IDLE_MS)
  }

  /** the Pen is about to place `raw`, exactly as typed: the Scribe is shown the line as sent (L959-970), not the
   *  Pen's tidied card text. Used only by the very next step, and only when that step's card came from it. */
  sent(raw: string): void {
    this.lastSent = raw
  }

  /** Flutter's notes as they stream (the dock by the Pen renders them); returns an unsubscribe */
  onNoteStream(fn: (s: NoteStream) => void): () => void {
    this.noteFns.add(fn)
    return () => { this.noteFns.delete(fn) }
  }

  /** the cards waiting on the Scribe (they show `tidying…`) */
  get tidying(): ReadonlySet<string> { return new Set(this.tidy.keys()) }
  onTidying(fn: (ids: ReadonlySet<string>) => void): () => void {
    this.tidyFns.add(fn)
    return () => { this.tidyFns.delete(fn) }
  }

  /** the diagram cards waiting on their drawing (they show `drawing…`) */
  get drawing(): ReadonlySet<string> { return new Set(this.drawingIds.keys()) }
  onDrawing(fn: (ids: ReadonlySet<string>) => void): () => void {
    this.drawFns.add(fn)
    return () => { this.drawFns.delete(fn) }
  }

  get status(): AgentsStatus { return { online: this.online, thinking: this.coachRun !== null } }
  onStatus(fn: (s: AgentsStatus) => void): () => void {
    this.statusFns.add(fn)
    return () => { this.statusFns.delete(fn) }
  }

  /** the coach's queue (a test hook): the event behind the running call, merged */
  get coachQueued(): CoachEvent | null {
    return this.coachQueue.reduce<CoachEvent | null>((q, p) => mergeCoachEvent(q, p.ev), null)
  }
  get coachRunning(): boolean { return this.coachRun !== null }

  // ---------- the person's steps ----------

  /** agents run on a stored board the person is writing on: never during a replay or the demo */
  private active(): boolean {
    const s = this.session
    return !!s.boardId && !s.ephemeral && !s.playing
  }

  /** the session reports one op at a time: collect a step's ops, then act once, a microtask later */
  private heard(ops: Op[], step: number): void {
    if (this.applying || this.disposed) return
    const board = this.session.boardId
    if (!this.batch || this.batch.step !== step || this.batch.board !== board) {
      this.flush()
      this.batch = { board, step, ops: [] }
      queueMicrotask(() => this.flush())
    }
    this.batch.ops.push(...ops)
  }

  private flush(): void {
    const b = this.batch
    this.batch = null
    if (!b || b.board !== this.session.boardId || !this.active()) return
    const mine = b.ops.filter((o) => !isAgentOp(o))
    if (!mine.length) return
    this.poke()
    this.onStep(mine, b.step)
  }

  /** what a step of the person's sets off (L953-971): the coach on a new card, a claim's fold, a run */
  private onStep(ops: Op[], step: number): void {
    const sent = this.lastSent
    this.lastSent = null
    if (ops.some((o) => o.op === 'problem')) return this.coach({ type: 'problem' }, step)
    const card = ops.find((o): o is Extract<Op, { op: 'idea' | 'question' }> => o.op === 'idea' || o.op === 'question')
    if (card) {
      const ev: CoachEvent = card.op === 'idea' && card.kind === 'answer' ? { type: 'answered', id: card.id } : { type: 'placed', id: card.id }
      // the Scribe (an idea, question or answer that is not code, a diagram or a correction) and the coach start
      // together (the prototype's coach waited for the Scribe, L959/L963/L970; Eric's decision, 2026-11-08); the
      // Scribe is asked first, so it keeps its place ahead of the coach in main's queue; once its reply applied or
      // failed, the pictures: the drawing for a `diagram` card (L969), the Visualizer for any other idea (L971, not
      // awaited)
      const pictures = () => {
        if (card.op !== 'idea' || card.kind === 'answer') return
        // a "draw …" card that asked for nothing but data has the board's own figure (the Pen placed it): Claude is
        // not asked; anything more is Claude's to draw, the board's own figure the fallback (drawOps)
        if (card.kind === 'diagram' && this.session.state.nodes.get(card.id)?.fig) return
        this.picture({ role: card.kind === 'diagram' ? 'draw' : 'visual', id: card.id, step })
      }
      if (this.online && scribeRuns(ops)) {
        const was = this.session.state.nodes.get(card.id)?.parent
        const scribed = this.scribe(card, rawOf(sent, card), step)
        this.coach(ev, step)
        void scribed.then((go) => {
          if (!go) return
          pictures()
          // the question it ended up under, and the one it left if the Scribe moved it
          this.shapeSoon(this.session.state.nodes.get(card.id)?.parent, step)
          if (was) this.shapeSoon(was, step)
        })
        return
      }
      this.coach(ev, step)
      pictures()
      if (card.op === 'idea') this.shapeSoon(card.on, step)
      return
    }
    // a struck idea changes what holds up and what broke (L391)
    const strike = ops.find((o): o is Extract<Op, { op: 'strike' }> => o.op === 'strike')
    if (strike) this.shapeSoon(this.session.state.nodes.get(strike.id)?.parent, step)
    const close = ops.find((o): o is Extract<Op, { op: 'close' }> => o.op === 'close')
    if (close) return this.closed(close.id, step)
    // a run's output (Plan 3 Task 1): the coach's `ran` event (no picture: code already is a picture of the idea, the
    // taste rule; the prototype asked the Visualizer again after a run, L681)
    const out = ops.find((o): o is Extract<Op, { op: 'out' }> => o.op === 'out')
    if (out) this.coach({ type: 'ran', id: out.id }, step)
  }

  /** L403-411: a claim folds its question; once the fold has settled Flutter speaks: `closed` while other questions
   *  are open, else `allclosed` (and phase Looking back) when the problem was worked and answered, else `subclosed` */
  private closed(id: string, step: number): void {
    this.later(step, CLOSE_MS, () => {
      const st = this.session.state
      const qs = [...st.nodes.values()].filter((n) => n.type === 'q')
      if (qs.some((n) => n.open)) return this.coach({ type: 'closed', id }, step)
      const kindOf = (f: string) => st.nodes.get(f)?.kind ?? ''
      const worked = st.phase === 'building' || st.phase === 'back' || qs.some((q) => (q.folded ?? []).some((f) => /^(attempt|check)$/.test(kindOf(f))))
      const answered = [...st.nodes.values()].some((n) => n.type === 'i' && n.kind === 'answer' && !n.struck)
      // the event and the phase change belong to the claim's step: undoing a later line keeps them, undoing the claim takes them
      if (worked && answered) {
        if (st.phase !== 'back') this.applyOps([{ t: this.now(), op: 'phase', p: 'back' }], step)
        this.coach({ type: 'allclosed' }, step)
      } else this.coach({ type: 'subclosed', id }, step)
    })
  }

  private later(step: number, ms: number, fn: () => void): void {
    const t: Timer = {
      step,
      h: setTimeout(() => {
        this.timers.delete(t)
        if (!this.disposed && this.active() && this.session.isLive(step)) fn()
      }, ms)
    }
    this.timers.add(t)
  }

  private clearTimers(match: (t: Timer) => boolean): void {
    for (const t of [...this.timers]) if (match(t)) {
      clearTimeout(t.h)
      this.timers.delete(t)
      for (const [q, st] of this.shapeTimers) if (st === t) this.shapeTimers.delete(q)
    }
  }

  // ---------- undo, redo, board switch ----------

  private rewind(e: Rewind): void {
    if (this.disposed) return
    this.batch = null
    if (e.kind === 'board') {
      if (e.board !== null) {
        for (const c of this.calls) if (c.board === e.board) c.dead = true
        this.brain.cancel({ board: e.board })
      }
      this.coachQueue = []
      // the old board's call is dead: the next board's first event need not wait for main's cancel to settle
      if (this.coachRun && this.coachRun.board === e.board) {
        this.coachRun = null
        this.statusChanged()
      }
      this.clearTimers(() => true)
      this.picQueue = []
      this.picAnswered = new Set()
      if (this.picRun && this.picRun.board === e.board) { this.picRun = null; this.picJob = null }
      this.setDrawing(() => true)
      this.once = new Set()
      this.prevPhase = null
      if (this.idle) clearTimeout(this.idle)
      this.idle = null
      this.setTidy(() => true)
      return
    }
    const from = e.step ?? 0
    if (e.board === null) return
    for (const c of this.calls) if (c.board === e.board && c.step >= from) c.dead = true
    this.brain.cancel({ board: e.board, step: from })
    this.coachQueue = this.coachQueue.filter((p) => p.step < from)
    this.picQueue = this.picQueue.filter((p) => p.step < from)
    this.clearTimers((t) => t.step >= from)
    this.setTidy((step) => step >= from)
    this.setDrawing((step) => step >= from)
  }

  // ---------- calls ----------

  private track(id: string, board: string, step: number): Call {
    const c: Call = { id, board, step, dead: false }
    this.calls.add(c)
    return c
  }

  /** a reply may still land: its call was not rewound, its board is open and its step is on the board */
  private alive(c: Call): boolean {
    const s = this.session
    return !c.dead && !this.disposed && s.boardId === c.board && this.active() && s.isLive(c.step)
  }

  /** agent ops join `step` (never a step of their own); ops naming a card that is gone are left out */
  private applyOps(ops: Op[], step: number): void {
    if (!ops.length || step <= 0 || !this.session.boardId) return
    this.applying = true
    try {
      // each op is checked against the board as the ops before it left it (a picture card, then its link)
      for (const op of ops) if (refsOk(op, this.session.state)) this.session.apply(op, step, true)
    } finally {
      this.applying = false
    }
  }

  private setOnline(on: boolean): void {
    if (this.disposed) return
    if (!on) this.startPoll()
    else if (this.poll) {
      clearInterval(this.poll)
      this.poll = null
    }
    if (on === this.online) return
    this.online = on
    this.statusChanged()
  }

  private startPoll(): void {
    if (this.poll) return
    this.poll = setInterval(() => {
      void this.brain.status().then((s) => this.setOnline(s.available), () => {})
    }, POLL_MS)
  }

  private statusChanged(): void {
    const s = this.status
    for (const fn of [...this.statusFns]) {
      try { fn(s) } catch (err) { console.error(err) }
    }
  }

  // ---------- the coach ----------

  /** one running, one queued: a newer event merges into the queued one (mergeCoachEvent), nothing is dropped */
  private coach(ev: CoachEvent, step: number): void {
    if (this.coachRun) {
      this.coachQueue.push({ ev, step })
      return
    }
    void this.runCoach(ev, step)
  }

  /** the queued parts run as one merged event, on the newest merged part's step; parts whose step is no longer
   *  live are left out (the newest live part's step is used); with none live the event is dropped */
  private next(): void {
    if (this.coachRun || this.disposed || !this.coachQueue.length) return
    const parts = this.coachQueue
    this.coachQueue = []
    const live = parts.filter((p) => this.session.isLive(p.step))
    if (!live.length) {
      console.info('Flutter: a queued coach event was dropped, none of its steps is on the board', parts.map((p) => p.ev.type))
      return
    }
    const ev = live.reduce<CoachEvent | null>((q, p) => mergeCoachEvent(q, p.ev), null)!
    void this.runCoach(ev, Math.max(...live.map((p) => p.step)))
  }

  /** without Claude: Pólya's habits (and the Pen's select, when a habit asks for one) */
  private local(ev: CoachEvent, step: number): void {
    const fx: { select?: string } = {}
    this.applyOps(habits(ev, this.session.state, this.once, this.now(), fx), step)
    if (fx.select && this.session.state.nodes.has(fx.select)) this.onSelect(fx.select)
  }

  /** `step`: the step that caused the event; the call is tagged with it and its reply lands on it */
  private async runCoach(ev: CoachEvent, step: number): Promise<void> {
    const s = this.session
    const board = s.boardId
    if (!board || !this.active() || step <= 0 || !s.isLive(step)) return this.next()
    if (!this.online) {
      this.local(ev, step)
      return this.next()
    }
    const st = s.state
    const id = 'coach:' + ++this.seq
    const call = this.track(id, board, step)
    this.coachRun = call
    this.statusChanged()
    const stream = new CoachStream(ev, st)
    const ns: NoteStream = { id, step, about: stream.about, tone: stream.tone, sentences: [], done: false }
    stream.onSentence((sentence, about) => {
      ns.sentences.push(sentence)
      ns.about = about
      ns.tone = stream.tone
      if (this.alive(call)) this.emitNote(ns)
    })
    this.streams.set(id, stream)
    const notes = st.notes.map((n) => n.text).filter(Boolean)
    let r: AskResult
    try {
      r = await this.brain.ask(id, 'coach', coachRequest(ev, st, notes, this.failedRuns), { board, step, stream: true })
    } catch {
      r = { ok: false, code: 'failed' }
    }
    this.streams.delete(id)
    this.calls.delete(call)
    // a board switch already let the next call start (see rewind)
    if (this.coachRun === call) this.coachRun = null
    if (this.disposed) return
    if (!this.alive(call) || (!r.ok && r.code === 'cancelled')) {
      if (ns.sentences.length) this.emitNote({ ...ns, done: true, dropped: true })
    } else {
      if (!r.ok && r.code === 'unavailable') this.setOnline(false)
      const t = this.now()
      // a reply that is not JSON at all (or no reply) falls back to the habits, unless sentences are already shown
      const fallback = !ns.sentences.length && (!r.ok || !isObj(parseReply(r.text)))
      if (fallback) this.local(ev, step)
      else {
        const ops = stream.finish(t, r.ok ? r.text : '')
        this.applyOps(ops, step)
        if (ns.sentences.length) {
          const lead = ns.sentences.join(' ')
          const fin = ops.find((o): o is Extract<Op, { op: 'think' }> => o.op === 'think' && o.text.startsWith(lead))
          const about = fin?.at ?? ns.about
          const tone = fin ? fin.tone ?? null : ns.tone
          this.emitNote({ ...ns, about, tone, done: true, reanchored: about !== ns.about || tone !== ns.tone })
        }
      }
    }
    this.statusChanged()
    this.next()
  }

  private emitNote(ns: NoteStream): void {
    const out = { ...ns, sentences: [...ns.sentences] }
    for (const fn of [...this.noteFns]) {
      try { fn(out) } catch (err) { console.error(err) }
    }
  }

  // ---------- the Scribe/Placer ----------

  /** ask the Scribe about the new card; its checked reply lands on the line's step, all of it or none of it.
   *  Resolves true when the reply applied or failed (the pictures and Shape go next), false when the step or the
   *  board went away meanwhile (nothing landed). The coach does not wait for it */
  private async scribe(card: Extract<Op, { op: 'idea' | 'question' }>, raw: string, step: number): Promise<boolean> {
    const s = this.session
    const board = s.boardId
    if (!board || !this.active() || !s.isLive(step) || !s.state.nodes.has(card.id)) return false
    const id = 'scribe:' + ++this.seq
    const call = this.track(id, board, step)
    const prompt = scribeRequest(s.state, card.id, raw, card.op === 'question' ? 'question' : card.kind)
    // the card as asked about: what the person changes meanwhile ("put it back", say) is theirs, not the Scribe's
    const asked = scribeAsked(s.state.nodes.get(card.id)!)
    this.markTidying(card.id, step)
    let r: AskResult
    try {
      r = await this.brain.ask(id, 'scribe', prompt, { board, step })
    } catch {
      r = { ok: false, code: 'failed' }
    }
    this.calls.delete(call)
    // a rewound call's mark is already gone (and its card's id may be another board's card now)
    if (!call.dead) this.unmarkTidying(card.id)
    if (!this.alive(call)) return false
    if (!r.ok) {
      // Claude went away: the coach (already asked) answers from the habits; a timeout or a failure keeps the Pen's card
      if (r.code === 'unavailable') this.setOnline(false)
      return true
    }
    this.applyOps(scribeOps(parseReply(r.text), s.state, card.id, raw, this.now(), asked), step)
    return true
  }

  // ---------- the Shape agent ----------

  /** question `qid`'s ideas changed on `step` (a line, once its Scribe reply applied; a strike): after 1200 ms of
   *  quiet the Shape agent is asked about it, once (L447: a newer change restarts the wait) */
  private shapeSoon(qid: string | undefined, step: number): void {
    if (!qid || this.disposed || !this.online) return
    const old = this.shapeTimers.get(qid)
    if (old) {
      clearTimeout(old.h)
      this.timers.delete(old)
    }
    const t: Timer = {
      step,
      h: setTimeout(() => {
        this.timers.delete(t)
        if (this.shapeTimers.get(qid) === t) this.shapeTimers.delete(qid)
        if (!this.disposed && this.active() && this.session.isLive(step)) void this.shape(qid, step)
      }, SHAPE_MS)
    }
    this.shapeTimers.set(qid, t)
    this.timers.add(t)
  }

  /** ask the Shape agent about `qid`; its checked reply lands on `step`. Only for an open question with 2+ ideas and no
   *  shape of the person's own, only online, and not while a Scribe reply for a line under it is still to come (that
   *  reply asks again when it lands, so the question is shaped once, after its last one) */
  private async shape(qid: string, step: number): Promise<void> {
    const s = this.session
    const board = s.boardId
    if (!board || !this.online || !shapeEligible(s.state, qid)) return
    for (const id of this.tidy.keys()) if (s.state.nodes.get(id)?.parent === qid) return
    const prev = this.shapeRuns.get(qid)
    if (prev) {
      prev.dead = true // an older answer about the same question must not land after this one
      this.brain.cancel({ board, id: prev.id })
    }
    const id = 'shape:' + ++this.seq
    const call = this.track(id, board, step)
    this.shapeRuns.set(qid, call)
    let r: AskResult
    try {
      r = await this.brain.ask(id, 'shape', shapeRequest(s.state, qid), { board, step })
    } catch {
      r = { ok: false, code: 'failed' }
    }
    this.calls.delete(call)
    if (this.shapeRuns.get(qid) === call) this.shapeRuns.delete(qid)
    if (!this.alive(call)) return
    if (!r.ok) {
      if (r.code === 'unavailable') this.setOnline(false)
      return
    }
    this.applyOps(shapeOps(parseReply(r.text), s.state, qid, this.now()), step)
  }

  // ---------- the Visualizer and drawings ----------

  /** queue a picture: a drawing goes before the ideas' pictures (the person asked for it), and a Visualizer call
   *  running when it comes is cancelled so the drawing starts at once; that idea is queued again behind it (unless a
   *  newer idea's picture already is), and asked about only if it still leads then. An idea's picture is
   *  queued only for a card that may lead (`mayLead`), and replaces one still queued (only the newest idea can lead,
   *  L889); a counterexample, check or short line written meanwhile leaves the queued one alone. A line the board has
   *  its own figure for gets it at once as its picture card (`builtinOps`: no call, online or not). Claude is asked
   *  online only: offline a drawing gets the board's own figure for what was asked, when one fits */
  private picture(job: PicJob): void {
    if (this.disposed || !this.active()) return
    if (job.role === 'visual') {
      const st = this.session.state
      const n = st.nodes.get(job.id)
      if (!mayLead(n)) return
      if (figOf(st, n)) return this.applyOps(builtinOps(st, job.id, this.now(), this.session.usedIds()), job.step)
    }
    if (!this.online) {
      // offline a drawing is the board's own figure for what was asked, when one fits (else its words stay)
      if (job.role === 'draw') this.applyOps(drawOps(null, this.session.state, job.id, this.now()), job.step)
      return
    }
    if (job.role === 'draw') {
      const at = this.picQueue.findIndex((p) => p.role === 'visual')
      this.picQueue.splice(at < 0 ? this.picQueue.length : at, 0, job)
      this.markDrawing(job.id, job.step)
      const run = this.picRun, was = this.picJob
      if (run && was?.role === 'visual') {
        run.dead = true
        this.picRun = null
        this.picJob = null
        this.brain.cancel({ board: run.board, id: run.id })
        if (!this.picQueue.some((p) => p.role === 'visual')) this.picQueue.push(was)
      }
    } else this.picQueue = [...this.picQueue.filter((p) => p.role !== 'visual'), job]
    this.pump()
  }

  /** start the next queued picture when none is running */
  private pump(): void {
    while (!this.picRun && !this.disposed && this.picQueue.length) {
      const job = this.picQueue.shift()!
      if (this.startPic(job)) return
      this.unmarkDrawing(job.id)
    }
  }

  /** ask for `job`'s picture; false when there is nothing to ask (its step went, the card is not to be drawn) */
  private startPic(job: PicJob): boolean {
    const s = this.session
    const board = s.boardId
    if (!board || !this.online || !this.active() || !s.isLive(job.step)) return false
    const st = s.state
    // the Visualizer draws the lead as it is now (the queued idea, or an earlier one if that was struck meanwhile);
    // its picture still lands on the queued line's step
    const target = job.role === 'visual' ? visualLead(st) : job.id
    const n = target ? st.nodes.get(target) : undefined
    if (!target || !n) return false
    const prompt = job.role === 'visual' ? visualRequest(st, target) : n.kind === 'diagram' ? drawRequest(st, target, diagramDesc(n.text)) : null
    if (!prompt) return false
    const key = liveKey(n)
    if (job.role === 'visual' && this.picAnswered.has(key)) return false
    const id = job.role + ':' + ++this.seq
    const call = this.track(id, board, job.step)
    this.picRun = call
    this.picJob = job
    void this.brain.ask(id, job.role, prompt, { board, step: job.step }).catch((): AskResult => ({ ok: false, code: 'failed' })).then((r) => {
      this.calls.delete(call)
      if (this.picRun === call) { this.picRun = null; this.picJob = null }
      if (this.disposed) return
      // a rewound call's mark is already gone (and its card's id may be another board's card now)
      if (job.role === 'draw' && !call.dead) this.unmarkDrawing(job.id)
      if (this.alive(call)) {
        if (!r.ok && r.code === 'unavailable') this.setOnline(false)
        const now = s.state
        const card = now.nodes.get(target)
        if (job.role === 'draw') this.applyOps(drawOps(r.ok ? parseReply(r.text) : null, now, target, this.now()), job.step)
        // the picture is of the text it was asked about: an idea reworded meanwhile is not that idea any more
        else if (r.ok && card && liveKey(card) === key && !this.picAnswered.has(key) && this.picAnswered.add(key)) this.applyOps(visualOps(parseReply(r.text), now, target, this.now(), s.usedIds()), job.step)
      }
      this.pump()
    })
    return true
  }

  private markDrawing(id: string, step: number): void {
    this.drawingIds.set(id, step)
    this.drawingChanged()
  }
  private unmarkDrawing(id: string): void {
    if (this.drawingIds.delete(id)) this.drawingChanged()
  }
  private setDrawing(drop: (step: number) => boolean): void {
    let changed = false
    for (const [id, step] of [...this.drawingIds]) if (drop(step)) changed = this.drawingIds.delete(id) || changed
    if (changed) this.drawingChanged()
  }
  private drawingChanged(): void {
    const ids = this.drawing
    for (const fn of [...this.drawFns]) {
      try { fn(ids) } catch (err) { console.error(err) }
    }
  }

  // ---------- the tidying… mark ----------

  /** card `id` waits on the Scribe's reply for `step` */
  protected markTidying(id: string, step: number): void {
    this.tidy.set(id, step)
    this.tidyChanged()
  }
  /** the Scribe's reply for `id` applied or failed */
  protected unmarkTidying(id: string): void {
    if (this.tidy.delete(id)) this.tidyChanged()
  }
  private setTidy(drop: (step: number) => boolean): void {
    let changed = false
    for (const [id, step] of [...this.tidy]) if (drop(step)) changed = this.tidy.delete(id) || changed
    if (changed) this.tidyChanged()
  }
  private tidyChanged(): void {
    const ids = this.tidying
    for (const fn of [...this.tidyFns]) {
      try { fn(ids) } catch (err) { console.error(err) }
    }
  }
}

/** the line as the person sent it, when `sent` is what the Pen made `card` from (tidied, and for an answer without its
 *  `claim:`, as place() does); else the card's own text */
function rawOf(sent: string | null, card: Extract<Op, { op: 'idea' | 'question' }>): string {
  if (sent === null) return card.text
  const claim = /^(claim|answer)\s*:\s*/i
  const line = card.op === 'idea' && card.kind === 'answer' ? sent.replace(claim, '') : sent
  const made = card.op === 'idea' && card.kind === 'answer' ? tidy(sent).replace(claim, '') : tidy(sent)
  return made === card.text || line === card.text ? line : card.text
}

/** an agent op may only name cards that are on the board when it lands (a think on a card that is gone: dropped) */
function refsOk(op: Op, st: BoardState): boolean {
  switch (op.op) {
    case 'think': return st.nodes.has(op.at)
    case 'sig':
    case 'redpen':
    case 'suggest':
    case 'fig':
      return st.nodes.has(op.id)
    // a picture card's link: both cards still there (the new picture card is applied just before it)
    case 'rel': return st.nodes.has(op.a) && st.nodes.has(op.b)
    // a picture card: its line's question still there, and its id still free
    case 'idea': return st.nodes.has(op.on) && !st.nodes.has(op.id)
    case 'shape': return st.nodes.has(op.q)
    default: return true
  }
}
