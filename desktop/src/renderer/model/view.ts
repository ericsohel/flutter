/**
 * BoardStage: ties a session to the screen — cards (BoardView), links (canvas), layout (worker) and motion (springs,
 * camera, frame loop) — plus the minimal stage input (pan, pinch zoom, recentre). What the camera frames around a
 * subject (focusGroup, subjectCard, surroundings) is in ./subject.
 */
import type { CameraState } from '../../shared/api'
import type { BoardNode, BoardState } from '../../shared/types'
import type { BoardSession } from './session'
import { focusCause, focusGroup, subjectCard, surroundings } from './subject'
import { LayoutClient } from '../layout/client'
import { localShape, sizeOf } from '../layout/shapes'
import type { LNode, LayoutInput, Target } from '../layout/solve'
import { Camera, type Box, type FocusCause, type KeepOut } from '../motion/camera'
import { startLoop } from '../motion/loop'
import { frameMeter } from '../motion/meter'
import { BoardView } from '../render/cards'
import { drawLinks, LinkRouter, type LinkColors } from '../render/links'

/** the bottom keep-out with nothing measured yet: the Pen, its hint line and room above them */
export const PEN_KEEP = 140
/** what is framed stays this far above the dock's top (the note line, or the open fold) */
export const DOCK_GAP = 8
/** how much of the window's bottom Flutter's dock covers, in screen px from the bottom: up to the top of the note line
 *  (`line`: the line and the Pen under it), and up to the top of what is open above it (`open`: the earlier notes, a
 *  whole note or the sketch; equal to `line` when nothing is open) */
export interface DockExtent { line: number; open: number }
/**
 * Screen px hidden by chrome: the top bar, and at the bottom the dock (Flutter's note line just above the Pen, Plan 3
 * Task 0), with whatever is open above the line (the earlier notes, a whole note, the sketch). Nothing sits on the
 * right any more: the board has the full width. Every framing (a change, its settle and re-centre, a reshape, a
 * resize, a click on a note) uses this same area, so a change made with the fold open frames once, above the fold.
 * The dock only stores what it measures (BoardStage.setDock): opening the fold never moves the camera by itself.
 * On the left, the program column (Plan 3 Task 4b): 320 px open, 48 px as its rail, half the screen while code is
 * written there, nothing on a board with no program (`left`).
 */
export const keepOut = (_w: number, dock: DockExtent | null = null, left = 0): KeepOut => {
  const top = dock ? Math.max(dock.line, dock.open) + DOCK_GAP : 0
  return { top: 64, bottom: Math.max(PEN_KEEP, top), right: 0, ...(left ? { left } : {}) }
}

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

function readColors(): LinkColors {
  const cs = getComputedStyle(document.documentElement)
  const v = (k: string, d: string) => cs.getPropertyValue(k).trim() || d
  return { ink: v('--ink', '#1b1916'), ink2: v('--ink2', '#5c5750'), ink3: v('--ink3', '#9a948a'), red: v('--red', '#b3362c'), rule: v('--rule', '#d9d2c4') }
}

export class BoardStage {
  /** what Flutter's dock covers at the window's bottom (measured by the dock; null before it is drawn) */
  private dock: DockExtent | null = null
  /** the program column's width on the left (0: none) */
  private left = 0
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
  /** the card under the pointer: its side links show at full weight. Found on pointer moves only (the DOM's own hit
   *  test), drawn by the frame loop when it changes */
  private hover: string | null = null
  /** the links' routes, chosen from the targets once per layout result (`routeVersion`), not per frame */
  private router = new LinkRouter()
  private routeVersion = 0
  private cam = { x: NaN, y: NaN, s: NaN }
  private rest = false
  /** the session subject counter the camera last framed */
  private subjectV = -1
  /** the card the camera frames (the subject, or the nearest shown card standing for it) */
  private subjectId: string | null = null
  /** the code card open in the editor (Plan 3 Task 4a): the camera's subject until the next change or the editor closes */
  private editing: string | null = null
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
      this.view.noLeft = session.ephemeral || session.playing
      this.view.render(s, session.programMode)
      this.linksDirty = true
      this.needLayout = true
    }))
    this.boardId = session.boardId
    this.view.render(session.state, session.programMode)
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
    this.lastSide.clear()
    this.subjectV = -1
    this.subjectId = null
    this.settling = false
  }

  /** a test hook: how often each card's layout target moved after its first place */
  retargetCounts(): ReadonlyMap<string, number> {
    return this.view.retargets
  }

  /** the chrome's keep-out now: the top bar, the dock, the program column */
  private ko(): KeepOut {
    return keepOut(innerWidth, this.dock, this.left)
  }

  /** the column is at its writing width (half the screen) */
  private writingLeft = false

  /**
   * The program column's width changed (Plan 3 Task 4b). A change still waiting for its layout frames with this
   * keep-out when it lands (no second glide).
   *  - It appeared, closed to its rail, reopened or went away: chrome, like the dock. The camera moves only when its
   *    subject would be covered, then in one glide, never against the person's hold.
   *  - It widened to half the screen for writing (`writing`): the subject, and as much of its group as fits, is framed
   *    in the right half at a readable scale (one glide, none if already framed there); it narrowed back: one glide
   *    back to the view from before, when nothing else moved the camera meanwhile.
   */
  setLeft(px: number, writing = false): void {
    if (px === this.left && writing === this.writingLeft) return
    const was = this.writingLeft
    this.left = px
    this.writingLeft = writing
    if (this.session.subject.v !== this.subjectV) {
      this.camera.forgetChrome()
      return
    }
    if (writing && !was) this.camera.chromeFrame(this.ko())
    else if (!writing && was) this.camera.chromeBack(this.ko())
    else this.camera.chromeChanged(this.ko())
  }

  /** a test hook: the camera's state, the card it frames and the visible area */
  cameraState(): CameraState {
    const c = this.camera
    const ko = this.ko()
    return {
      x: c.x, y: c.y, s: c.s, target: c.targetView, hold: c.userHold, overview: c.overviewOn, subject: this.subjectId,
      area: { x: ko.left ?? 0, y: ko.top, w: innerWidth - ko.right - (ko.left ?? 0), h: innerHeight - ko.top - ko.bottom }
    }
  }

  /** overview on: glide out to the whole board; off: back to the view from before */
  overview(on: boolean): void {
    this.camera.overview(on)
  }

  /** View › Overview (⌘\\): out to the whole board, or back to where the person was */
  toggleOverview(): void {
    this.camera.overview(!this.camera.overviewOn)
  }

  /** a test hook: each placed card's layout target */
  targetPositions(): Record<string, [number, number]> {
    return this.view.targets()
  }

  /** a card was clicked (not a button on it) */
  onPick: ((id: string) => void) | null = null
  /** a code card's `▶ run` was clicked */
  onRun: ((id: string) => void) | null = null
  /** a code card's `edit` was clicked (the Pen opens it in the editor) */
  onEdit: ((id: string) => void) | null = null
  /** a piece's one-line card was clicked (the program column opens that piece) */
  onPiece: ((id: string) => void) | null = null
  /** a code card's "move code to the left" was clicked (the column opens anyway) */
  onToLeft: ((id: string) => void) | null = null

  /** ring the Pen's target */
  select(id: string | null): void {
    this.view.select(id)
  }

  /** the person clicked Flutter's note about card `id`: one glide centres it above the dock, and holds there */
  lookAt(id: string): void {
    const b = this.view.cardBox(id)
    if (!b) return
    this.camera.lookAt(b, this.ko(), this.session.state.phase === 'back' ? MIN_SCALE_BACK : MIN_SCALE)
  }

  /**
   * The editor opened on code card `id` (Plan 3 Task 4a; null: it closed). Opening it is a change of meaning with
   * that card as the subject: the Pen has grown into the editor (the dock's keep-out, measured), so the card is framed
   * clear above it: no move when it already is, else one glide. It stays the subject until the next change.
   */
  focusCard(id: string | null): void {
    this.editing = id
    if (!id) return
    const st = this.session.state
    const t = this.view.targetPlaces()
    if (!st.nodes.get(id)?.vis || !t.has(id)) return
    const vis = st.order.filter((x) => st.nodes.get(x)?.vis && t.has(x))
    const boxOf = (x: string) => this.view.cardBox(x)
    const boxes = (ids: readonly string[]) => ids.map(boxOf).filter((b): b is Box => !!b)
    const cards = boxes(vis)
    const group = focusGroup(st, id, vis)
    const sub = boxOf(id)!
    this.subjectId = id
    this.settling = false
    this.camera.focus(sub, {
      minScale: st.phase === 'back' ? MIN_SCALE_BACK : MIN_SCALE,
      keepOut: this.ko(),
      board: union(cards) ?? sub,
      subject: sub,
      group: boxes(group),
      around: boxes(surroundings(st, id, vis)),
      cards,
      cause: 'person'
    })
  }

  /** Flutter's dock was measured (null: not drawn). Only stored: the camera reads it at the next change, so the dock
   *  growing (a fold opening, the Pen growing) never moves the camera by itself */
  setDock(d: DockExtent | null): void {
    this.dock = d
  }

  /** the cards waiting on the Scribe show `tidying…` */
  tidying(ids: ReadonlySet<string>): void {
    this.view.setTidying(ids)
  }

  /** the diagram cards waiting on their drawing show `drawing…` */
  drawing(ids: ReadonlySet<string>): void {
    this.view.setDrawing(ids)
  }

  /** the code cards running show `running…` (a content change: they are measured and laid out again) */
  running(ids: ReadonlySet<string>): void {
    this.view.setRunning(ids)
    this.linksDirty = true
    this.needLayout = true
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
    // the cards' compositor hint: on once something moves, off at rest (so resting text is drawn afresh at the
    // camera's scale), a few cards a frame from the centre of the view out; at rest every card in view at once
    // (BoardView.wantHints)
    const moving = camMoving || cardsMoving || camMoved || this.view.drew
    if (moving || rest) this.view.wantHints(moving, (innerWidth / 2 - x) / s, (innerHeight / 2 - y) / s, innerWidth / 2 / s, innerHeight / 2 / s)
    this.view.stepHints()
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
    drawLinks(c, st, this.view.positions, this.colors, this.router.plan(st, this.routeVersion, () => this.view.targetPlaces()), this.hover, { px: d * s, ox: d * x, oy: d * y })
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
      viewport: { w: innerWidth, h: innerHeight },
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
    this.view.setTargets(t)
    this.routeVersion++
    this.linksDirty = true
    this.frameSubject(t)
  }

  /**
   * The camera frames the session's subject (what the latest change was about), with its cause:
   * - a new subject (the session's counter moved): the person's change ('person': it may break a hold when the
   *   subject is off-screen) or an agent's ('auto'); a card an agent redrew in place ('redraw') as a reshape
   *   ('layout': a move only if that card left the view);
   * - a later result while the board settles after it ('settle': one correction glide at most);
   * - after a window resize ('resize');
   * - otherwise a reshape with no new subject ('layout': a move only if the subject left the view).
   */
  private frameSubject(t: ReadonlyMap<string, Target>): void {
    const st = this.session.state
    const sub = this.session.subject
    const vis = st.order.filter((id) => st.nodes.get(id)?.vis && t.has(id))
    // a result solved before the change reached the layout lacks the subject's card: no framing at all until the
    // one that has it (a stand-in card would spend the change's glide, or its one correction)
    if (sub.id && st.nodes.get(sub.id)?.vis && !t.has(sub.id)) return
    const fresh = sub.v !== this.subjectV
    const boxOf = (id: string) => this.view.cardBox(id)
    const boxes = (ids: readonly string[]) => ids.map(boxOf).filter((b): b is Box => !!b)
    const cards = boxes(vis)
    const board = union(cards)
    if (fresh) {
      this.subjectV = sub.v
      this.settling = true
    }
    // clear of everything the dock shows (the note line, the Pen and an open fold), the same for every pass
    const ko = this.ko()
    if (!board) {
      // an empty board: back to where its problem will appear, under the Pen
      this.subjectId = null
      if (fresh) this.camera.home(ko)
      return
    }
    if (fresh) this.editing = null
    const at = this.editing && vis.includes(this.editing) ? this.editing : subjectCard(st, sub.id, vis)
    this.subjectId = at
    const cause: FocusCause = fresh
      ? focusCause(sub.cause)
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
    const hoverAt = (id: string | null) => {
      if (id === this.hover) return
      this.hover = id
      this.linksDirty = true
      if (id) this.el.dataset.hover = id
      else delete this.el.dataset.hover
    }
    on(this.el, 'pointermove', (e: PointerEvent) => {
      hoverAt((e.target as Element).closest?.('.n')?.getAttribute('data-id') ?? null)
    }, { passive: true })
    on(this.el, 'pointerleave', () => hoverAt(null))
    on(this.el, 'dblclick', (e: MouseEvent) => {
      if (!(e.target as Element).closest?.('.n')) this.camera.recentre()
    })
    on(this.world, 'click', (e: MouseEvent) => {
      const t = e.target as Element
      const id = (t.closest?.('.n') as HTMLElement | null)?.dataset.id
      const run = t.closest?.('button.run') as HTMLButtonElement | null
      if (run) {
        if (id && !run.disabled) this.onRun?.(id)
        return
      }
      if (id && t.closest?.('button.edit')) return void this.onEdit?.(id)
      if (id && t.closest?.('button.piece')) return void this.onPiece?.(id)
      if (id && t.closest?.('button.toleft')) return void this.onToLeft?.(id)
      // `N earlier versions` opens the earlier versions inside the card, or folds them again
      if (id && t.closest?.('button.vers')) {
        this.view.toggleVersions(id)
        this.linksDirty = true
        this.needLayout = true
        return
      }
      if (t.closest?.('button, a')) return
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
