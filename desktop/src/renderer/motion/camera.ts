/**
 * The smart camera. It keeps the work in view at a readable size, moves only when meaning changes,
 * glides once (critically damped, speed-limited, never a bounce), and never fights the person:
 * a pan or zoom by hand holds it until they ask it back (recentre) or a new card would appear off-screen.
 *
 * Transform: screen = world · s + (x, y). Internally the camera springs the world point at the centre of the
 * window and log(s), each on its own critically damped spring (ω = 7); x and y are derived from them.
 */
import { springSubstep, SUBSTEPS, SNAP_DIST, SNAP_SPEED } from './spring'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}
/** screen px hidden by chrome: the top bar, the Pen, Flutter's margin */
export interface KeepOut {
  top: number
  bottom: number
  right: number
}
export interface FocusOpts {
  /** the smallest readable scale (0.9 normally, 0.75 in the back phase) */
  minScale: number
  keepOut: KeepOut
  /** the card about to appear (its layout target, before it is drawn): kept in view */
  newest?: Box
  /** the newest card's id: it can break the user's hold only once. Without an id, a newest box counts as
   *  a different card only when it moved or resized by more than NEWEST_SAME_PX */
  newestId?: string
  /** the whole board: shown whole only if it fits at ≥ minScale (and used by overview) */
  board?: Box
}
export interface View {
  x: number
  y: number
  s: number
}

export const CAMERA_OMEGA = 7
/** screen px/s, measured at the window centre (with a zoom running, content toward the edges also moves
 *  by the zoom itself: r·d(ln s)/dt for a point r px from the centre) */
export const MAX_PAN_SPEED = 2400
/** automatic moves (focus) change the zoom by at most 1.5× per second */
export const MAX_ZOOM_RATE = 1.5
/** moves the person asked for (overview, recentre) may zoom up to 5× per second */
export const USER_ZOOM_RATE = 5
/** a focus this far inside the visible area needs no move; also the framing margin */
export const MARGIN = 40
export const USER_ZOOM_MIN = 0.25
export const USER_ZOOM_MAX = 1.6
/** without a newestId, a newest box within this many world px of the last one is the same card */
export const NEWEST_SAME_PX = 40
/** a lowered zoom-rate limit eases down with this time constant, so the zoom never brakes in one frame */
export const ZOOM_LIMIT_EASE = 0.25
const SNAP_PX = SNAP_DIST
const SNAP_PX_SPEED = SNAP_SPEED
const SNAP_LOG = 2e-4
const SNAP_LOG_SPEED = 2e-3

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))
const sameBox = (a: Box, b: Box): boolean =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.w - b.w), Math.abs(a.h - b.h)) <= NEWEST_SAME_PX

export class Camera {
  /** true after the person pans or zooms: focus() is ignored until recentre() or an off-screen newest */
  userHold = false
  private vw: number
  private vh: number
  // the world point at the window centre, and log(scale): current, velocity, target
  private c = [0, 0]
  private cv = [0, 0]
  private ct = [0, 0]
  private l = [0]
  private lv = [0]
  private lt = [0]
  private last: { box: Box; opts: FocusOpts } | null = null
  private lastNewest: { id?: string; box: Box } | null = null
  private inOverview = false
  private saved: { c: number[]; l: number } | null = null
  /** the zoom-rate limit in ln(s) per second: the active value, and the one it is easing toward */
  private zoomLimit = Math.log(MAX_ZOOM_RATE)
  private zoomLimitTo = Math.log(MAX_ZOOM_RATE)

  constructor(viewW: number, viewH: number, init: View = { x: 0, y: 0, s: 1 }) {
    this.vw = viewW
    this.vh = viewH
    this.l[0] = this.lt[0] = Math.log(init.s)
    this.c[0] = this.ct[0] = (viewW / 2 - init.x) / init.s
    this.c[1] = this.ct[1] = (viewH / 2 - init.y) / init.s
  }

  get s(): number {
    return Math.exp(this.l[0])
  }
  get x(): number {
    return this.vw / 2 - this.c[0] * this.s
  }
  get y(): number {
    return this.vh / 2 - this.c[1] * this.s
  }
  get overviewOn(): boolean {
    return this.inOverview
  }
  /** where the camera is heading (equal to the current view when at rest) */
  get targetView(): View {
    const s = Math.exp(this.lt[0])
    return { x: this.vw / 2 - this.ct[0] * s, y: this.vh / 2 - this.ct[1] * s, s }
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    const s = this.s
    return { x: this.x + wx * s, y: this.y + wy * s }
  }
  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const s = this.s
    return { x: (sx - this.x) / s, y: (sy - this.y) / s }
  }

  /** the window changed size: the world point at its centre stays at its centre, and the latest focus is
   *  re-checked (re-framed only if the new size hides it) */
  resize(viewW: number, viewH: number): void {
    this.vw = viewW
    this.vh = viewH
    if (!this.userHold && !this.inOverview && this.last) this.frame(this.last.box, this.last.opts)
  }

  focus(box: Box, opts: FocusOpts): void {
    this.last = { box, opts }
    if (this.inOverview) return
    if (opts.newest) {
      const prev = this.lastNewest
      const fresh =
        !prev ||
        (opts.newestId !== undefined || prev.id !== undefined
          ? opts.newestId !== prev.id
          : !sameBox(opts.newest, prev.box))
      this.lastNewest = { id: opts.newestId, box: opts.newest }
      // a new card about to appear off-screen wins over the hold, once
      if (this.userHold && fresh && !this.visible(opts.newest, this.view(), opts.keepOut, 0)) this.userHold = false
    }
    if (this.userHold) return
    this.frame(box, opts)
  }

  /** a drag or two-finger scroll, in screen px: moves at once and stops any glide */
  userPan(dx: number, dy: number): void {
    this.userHold = true
    const s = this.s
    this.halt()
    this.c[0] -= dx / s
    this.c[1] -= dy / s
    this.ct[0] = this.c[0]
    this.ct[1] = this.c[1]
  }

  /** a pinch or ⌘-scroll: zooms around the cursor at (cx, cy) screen px */
  userZoom(factor: number, cx: number, cy: number): void {
    if (!Number.isFinite(factor) || factor <= 0 || !Number.isFinite(cx) || !Number.isFinite(cy)) return
    this.userHold = true
    this.halt()
    const w = this.screenToWorld(cx, cy)
    // the person's range, widened to include where the view already is (overview may sit below USER_ZOOM_MIN):
    // a pinch always continues from the current scale, never snaps to the range
    const cur = this.s
    const s = clamp(cur * factor, Math.min(USER_ZOOM_MIN, cur), Math.max(USER_ZOOM_MAX, cur))
    // keep w under the cursor: cx = vw/2 + (w − c)·s
    this.c[0] = w.x - (cx - this.vw / 2) / s
    this.c[1] = w.y - (cy - this.vh / 2) / s
    this.l[0] = Math.log(s)
    this.ct[0] = this.c[0]
    this.ct[1] = this.c[1]
    this.lt[0] = this.l[0]
  }

  /** double-click empty space or ⌘0: the camera takes over again and frames the latest focus */
  recentre(): void {
    this.userHold = false
    if (this.inOverview) this.overview(false)
    else if (this.last) this.frame(this.last.box, this.last.opts, USER_ZOOM_RATE)
  }

  /** on: glide out to the whole board; off: glide back to the view from before */
  overview(on: boolean): void {
    if (on === this.inOverview) return
    if (on) {
      const board = this.last?.opts.board ?? this.last?.box
      if (!board) return
      this.inOverview = true
      this.saved = { c: [...this.ct], l: this.lt[0] }
      const ko = this.last!.opts.keepOut
      const s = Math.min(1, this.fitScale(board, ko))
      this.aim(board.x + board.w / 2, board.y + board.h / 2, s, ko, USER_ZOOM_RATE)
    } else {
      this.inOverview = false
      if (this.saved) {
        this.ct = [...this.saved.c]
        this.lt[0] = this.saved.l
        this.setZoomLimit(USER_ZOOM_RATE)
      }
      this.saved = null
      // a focus that arrived during overview (a new card) is kept in view on the way back
      if (!this.userHold && this.last) this.frame(this.last.box, this.last.opts, USER_ZOOM_RATE)
    }
  }

  /** advance by dt seconds; true while moving */
  step(dtSec: number): boolean {
    if (this.atRest()) {
      this.zoomLimit = this.zoomLimitTo
      return false
    }
    const h = dtSec / SUBSTEPS
    // a lowered limit eases down (a raised one applies at once): the zoom speed never drops in one frame
    const ease = 1 - Math.exp(-h / ZOOM_LIMIT_EASE)
    for (let k = 0; k < SUBSTEPS; k++) {
      this.zoomLimit += (this.zoomLimitTo - this.zoomLimit) * ease
      // the pan limit is in screen px, so in world units it depends on the current scale
      springSubstep(this.c, this.cv, this.ct, CAMERA_OMEGA, h, MAX_PAN_SPEED / this.s)
      springSubstep(this.l, this.lv, this.lt, CAMERA_OMEGA, h, this.zoomLimit)
    }
    const s = this.s
    if (Math.hypot(this.ct[0] - this.c[0], this.ct[1] - this.c[1]) * s < SNAP_PX && Math.hypot(this.cv[0], this.cv[1]) * s < SNAP_PX_SPEED) {
      this.c = [...this.ct]
      this.cv = [0, 0]
    }
    if (Math.abs(this.lt[0] - this.l[0]) < SNAP_LOG && Math.abs(this.lv[0]) < SNAP_LOG_SPEED) {
      this.l[0] = this.lt[0]
      this.lv[0] = 0
    }
    if (this.lv[0] === 0 && this.l[0] === this.lt[0]) this.zoomLimit = this.zoomLimitTo
    return !this.atRest()
  }

  private atRest(): boolean {
    return (
      this.cv[0] === 0 && this.cv[1] === 0 && this.lv[0] === 0 &&
      this.c[0] === this.ct[0] && this.c[1] === this.ct[1] && this.l[0] === this.lt[0]
    )
  }

  private setZoomLimit(rate: number): void {
    this.zoomLimitTo = Math.log(rate)
    // raising, or with the zoom still: apply at once; lowering mid-zoom: step() eases it down
    if (this.zoomLimitTo > this.zoomLimit || this.lv[0] === 0) this.zoomLimit = this.zoomLimitTo
  }

  // ---- framing ----

  private frame(box: Box, opts: FocusOpts, zoomRate = MAX_ZOOM_RATE): void {
    const ko = opts.keepOut
    const area = this.area(ko)
    if (area.w < 2 * MARGIN || area.h < 2 * MARGIN) return // the chrome covers the window: nothing to frame into
    const dest = this.targetView
    const need = [box, ...(opts.newest ? [opts.newest] : [])]
    // comfort: if where we are (or are heading) already shows it readably, stay still
    if (dest.s >= opts.minScale - 1e-9 && need.every((b) => this.visible(b, dest, ko, MARGIN))) return

    let frameBox = box
    let s = clamp(this.fitScale(box, ko), opts.minScale, 1)
    if (opts.board) {
      const bs = this.fitScale(opts.board, ko)
      if (bs >= opts.minScale) {
        frameBox = opts.board
        s = Math.min(1, bs)
      }
    }
    let cx = frameBox.x + frameBox.w / 2
    let cy = frameBox.y + frameBox.h / 2
    // anticipation: slide just enough that the card about to appear lands inside the view
    const nw = opts.newest
    if (nw) {
      const a = this.area(ko)
      const hw = Math.max(0, (a.w / 2 - MARGIN) / s)
      const hh = Math.max(0, (a.h / 2 - MARGIN) / s)
      cx = nw.w > 2 * hw ? nw.x + hw : clamp(cx, nw.x + nw.w - hw, nw.x + hw)
      cy = nw.h > 2 * hh ? nw.y + hh : clamp(cy, nw.y + nw.h - hh, nw.y + hh)
    }
    this.aim(cx, cy, s, ko, zoomRate)
  }

  /** set the targets so world (cx, cy) sits at the centre of the visible area at scale s */
  private aim(cx: number, cy: number, s: number, ko: KeepOut, zoomRate: number): void {
    this.setZoomLimit(zoomRate)
    const a = this.area(ko)
    const ax = a.x + a.w / 2
    const ay = a.y + a.h / 2
    // the visible-area centre is offset from the window centre by (ax − vw/2, ay − vh/2) screen px
    this.ct[0] = cx - (ax - this.vw / 2) / s
    this.ct[1] = cy - (ay - this.vh / 2) / s
    this.lt[0] = Math.log(s)
  }

  private area(ko: KeepOut): Box {
    return { x: 0, y: ko.top, w: Math.max(1, this.vw - ko.right), h: Math.max(1, this.vh - ko.top - ko.bottom) }
  }

  private fitScale(b: Box, ko: KeepOut): number {
    const a = this.area(ko)
    return Math.min(Math.max(1, a.w - 2 * MARGIN) / Math.max(1, b.w), Math.max(1, a.h - 2 * MARGIN) / Math.max(1, b.h))
  }

  private view(): View {
    return { x: this.x, y: this.y, s: this.s }
  }

  private visible(b: Box, v: View, ko: KeepOut, margin: number): boolean {
    const a = this.area(ko)
    const x0 = v.x + b.x * v.s
    const y0 = v.y + b.y * v.s
    const x1 = v.x + (b.x + b.w) * v.s
    const y1 = v.y + (b.y + b.h) * v.s
    return x0 >= a.x + margin && y0 >= a.y + margin && x1 <= a.x + a.w - margin && y1 <= a.y + a.h - margin
  }

  private halt(): void {
    this.cv = [0, 0]
    this.lv = [0]
  }
}
