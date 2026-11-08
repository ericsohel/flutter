/**
 * The smart camera. After every change it frames what the change was about (its subject) at a readable size, with
 * one glide or none (critically damped, speed-limited, never a bounce). It moves only when what it frames is not
 * already in view, and then centres it: the whole board when that fits, else the subject's group and as much around
 * it as fits. It never fights the person: a pan or zoom by hand holds it until they ask it back (recentre), or until
 * their own change (a line, undo, redo) has its subject off-screen.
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
/** screen px hidden by chrome: the top bar, the Pen, and at the right what is always kept clear (`right`). `float`:
 *  Flutter's margin floating over the board's right edge (Task 9) — only the subject is kept clear of it, and a board
 *  that fits left of it is centred there; the rest of a bigger board may run under it (the close-up look). */
export interface KeepOut {
  top: number
  bottom: number
  right: number
  float?: number
  /** the floating margin's fade: its padding before the notes' text, which a subject may reach into (to TIGHT_MARGIN
   *  short of the text) only when its board could not otherwise be shown whole */
  fade?: number
}
/** the keep-out with a floating margin made solid: what the subject must stay clear of */
export const solid = (ko: KeepOut): KeepOut =>
  ko.float ? { top: ko.top, bottom: ko.bottom, right: ko.right + ko.float } : ko
/**
 * Why the camera is asked to frame: it decides who may move it.
 * - 'person': the person's own action (writing a line, undo or redo, opening a board). It may break a hold on the
 *   camera, but only when the subject would be off-screen.
 * - 'auto': any other change with a subject (an agent's): framed by the same rules, never breaks a hold.
 * - 'settle': the layout re-solved after a change (rows re-wrap, clusters move): one correction glide is allowed,
 *   after that it counts as 'layout'.
 * - 'layout': a reshape with no new subject: moves only when the subject left the view.
 * - 'resize': the window changed size: framed again by the full rules, never breaks a hold.
 */
export type FocusCause = 'person' | 'auto' | 'settle' | 'layout' | 'resize'
export interface FocusOpts {
  /** the smallest readable scale (0.9 normally, 0.75 in the back phase) */
  minScale: number
  keepOut: KeepOut
  /** the whole board: framed whole only if it fits at ≥ minScale (and used by overview) */
  board?: Box
  /** the subject's own card (its layout target); default: the focus box */
  subject?: Box
  /** the subject's question group, framed with the subject as far as it fits (nearest first) */
  group?: Box[]
  /** the subject's surroundings in order: the problem, its question, the cards it links to */
  around?: Box[]
  /** every shown card: on a board larger than the view they fill the rest of it, nearest the subject first */
  cards?: Box[]
  /** default 'auto' */
  cause?: FocusCause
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
/** the framing margin: what the camera frames sits at least this far inside the visible area */
export const MARGIN = 40
/** what is framed and still this far inside the visible area needs no move (less than MARGIN, so a card that
 *  settles a few px after a glide does not ask for another) */
export const COMFORT = 30
/** a board shown whole whose centre a reshape leaves further than this from the visible area's centre is
 *  re-centred (screen px) */
export const RECENTRE_PX = 24
/** a board that fits the visible area only with this narrower margin is still framed whole */
export const TIGHT_MARGIN = 12
export const USER_ZOOM_MIN = 0.25
export const USER_ZOOM_MAX = 1.6
/** a lowered zoom-rate limit eases down with this time constant, so the zoom never brakes in one frame */
export const ZOOM_LIMIT_EASE = 0.25
const SNAP_PX = SNAP_DIST
const SNAP_PX_SPEED = SNAP_SPEED
const SNAP_LOG = 2e-4
const SNAP_LOG_SPEED = 2e-3

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))
const unionBox = (a: Box, b: Box): Box => {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
}
const centreDist = (a: Box, b: Box): number => Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2)

/** what a move frames: the set to centre (`set`), the part of it that must stay in view for no move (`core`), the
 *  scale and the margin it is framed with */
export interface Framing { set: Box; core: Box; s: number; margin: number }

export class Camera {
  /** true after the person pans or zooms: focus() is ignored until recentre(), or the person's own change whose
   *  subject would be off-screen */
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
  /** correction glides used since the last change ('settle' allows one) */
  private corrections = 0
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
  resize(viewW: number, viewH: number, reframe = true): void {
    // the world point at the window centre stays there: keep it, and where the camera is heading, as world points
    this.vw = viewW
    this.vh = viewH
    if (reframe && !this.userHold && !this.inOverview && this.last) this.frame(this.last.box, { ...this.last.opts, cause: 'resize' })
  }

  /**
   * After a change: frame its subject. `box` is the focus (the subject and its question group); `opts.cause` says
   * who asked (see FocusCause). One glide or none: no move while what is framed is already in view at a readable
   * scale; otherwise one glide that centres the framed set (the whole board when it fits, else the subject group
   * and as much around it as fits).
   */
  focus(box: Box, opts: FocusOpts): void {
    this.last = { box, opts }
    if (this.inOverview) return
    const cause = opts.cause ?? 'auto'
    if (cause === 'person' || cause === 'auto') this.corrections = 0
    if (this.userHold) {
      // the person's hand wins: only their own change, with its subject off-screen, takes the camera back
      if (cause === 'person' && !this.visible(opts.subject ?? box, this.targetView, solid(opts.keepOut), 0)) this.userHold = false
      else return
    }
    this.frame(box, opts)
  }

  /** an empty board: back to where its problem will appear (world 0, 0 at the centre of the visible area, scale 1) */
  home(keepOut: KeepOut): void {
    this.last = null
    this.userHold = false
    if (this.inOverview) { this.inOverview = false; this.saved = null }
    this.aim(0, 0, 1, solid(keepOut), MAX_ZOOM_RATE)
  }

  /**
   * The person asked to see a card (a click on Flutter's note about it): one glide that centres it in the visible
   * area (left of the margin) at the current scale, raised to `minScale` if below it. Like a pan by hand, the camera
   * then holds there until recentre or the person's own change off-screen.
   */
  lookAt(b: Box, keepOut: KeepOut, minScale: number): void {
    if (this.inOverview) { this.inOverview = false; this.saved = null }
    this.userHold = true
    const s = Math.min(USER_ZOOM_MAX, Math.max(minScale, Math.exp(this.lt[0])))
    this.aim(b.x + b.w / 2, b.y + b.h / 2, s, solid(keepOut), MAX_ZOOM_RATE)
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
    else if (this.last) this.frame(this.last.box, { ...this.last.opts, cause: 'auto' }, USER_ZOOM_RATE)
  }

  /** on: glide out to the whole board; off: glide back to the view from before */
  overview(on: boolean): void {
    if (on === this.inOverview) return
    if (on) {
      const board = this.last?.opts.board ?? this.last?.box
      if (!board) return
      this.inOverview = true
      this.saved = { c: [...this.ct], l: this.lt[0] }
      const ko = solid(this.last!.opts.keepOut)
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
      if (!this.userHold && this.last) this.frame(this.last.box, { ...this.last.opts, cause: 'auto' }, USER_ZOOM_RATE)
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
    // a floating margin (Task 9): framing and centring use the space left of it, as with a solid margin, so a board
    // that fits there is centred there and a bigger one leads with the subject's group and the problem; but only the
    // subject must stay clear of it: what is framed may run on under it without asking for a move (the close-up look)
    const ko = solid(opts.keepOut)
    const coreKo: KeepOut = opts.keepOut.float ? { top: ko.top, bottom: ko.bottom, right: opts.keepOut.right } : ko
    const area = this.area(ko)
    if (area.w < 2 * MARGIN || area.h < 2 * MARGIN) return // the chrome covers the window: nothing to frame into
    let cause = opts.cause ?? 'auto'
    if (cause === 'settle' && this.corrections >= 1) cause = 'layout' // one correction glide, never several
    const dest = this.targetView
    const subject = opts.subject ?? box
    const readable = dest.s >= opts.minScale - 1e-9
    if (ko !== coreKo && this.frameUnder(box, opts, ko, coreKo, cause, dest, subject, readable, zoomRate)) return
    const f = this.framing(box, { ...opts, keepOut: ko })
    // a reshape (no new subject) that leaves a board shown whole off-centre: re-centre it, in one glide
    const reshape = cause === 'layout' || cause === 'settle'
    const recentre = reshape && readable && f.set === opts.board && this.offCentre(f.set, dest, ko) > RECENTRE_PX
    // a reshape with no new subject: no move while the subject is still in view
    if (cause === 'layout' && readable && this.visible(subject, dest, ko, 0) && !recentre) return
    // comfort: where we are (or are heading) already shows what is framed, readably: stay still
    const comfort = f.margin >= MARGIN ? COMFORT : f.margin / 2
    const core = f.set === opts.board ? ko : coreKo // a board shown whole stays whole left of the margin
    if (readable && this.visible(f.core, dest, core, comfort) && this.visible(subject, dest, ko, comfort) && !recentre) return
    if (cause === 'settle') this.corrections++
    // centre the framed set; one larger than the view shows its top-left part (where the subject leads)
    const hw = Math.max(0, (area.w / 2 - f.margin) / f.s)
    const hh = Math.max(0, (area.h / 2 - f.margin) / f.s)
    const set = f.set
    let cx = set.w > 2 * hw ? subject.x + hw : set.x + set.w / 2
    let cy = set.h > 2 * hh ? subject.y + hh : set.y + set.h / 2
    // the subject itself always lands inside
    cx = subject.w > 2 * hw ? subject.x + hw : clamp(cx, subject.x + subject.w - hw, subject.x + hw)
    cy = subject.h > 2 * hh ? subject.y + hh : clamp(cy, subject.y + subject.h - hh, subject.y + hh)
    this.aim(cx, cy, f.s, ko, zoomRate)
  }

  /**
   * A floating margin, and a board too wide for the space left of it that fits the whole window at a readable scale
   * (the ruling on Task 9's concern 1): the board is framed whole across the window, running under the notes, and
   * then shifted only as far as it takes to bring the subject clear of them, so the left side is never cut while
   * the right has cards under the notes (when even that cuts the left, the subject still wins). Returns false when
   * the board does not fit the window (the close-up framing applies).
   */
  private frameUnder(box: Box, opts: FocusOpts, ko: KeepOut, full: KeepOut, cause: FocusCause, dest: View, subject: Box,
    readable: boolean, zoomRate: number): boolean {
    const board = opts.board
    if (!board) return false
    const fitsLeft = Math.max(this.fitScale(board, ko), this.fitScale(board, ko, TIGHT_MARGIN)) >= opts.minScale
    if (fitsLeft) return false // it fits left of the notes: framed there as with a solid margin
    const bs = this.fitScale(board, full)
    const margin = bs >= opts.minScale ? MARGIN : TIGHT_MARGIN
    if (this.fitScale(board, full, margin) < opts.minScale) return false
    let s = margin === MARGIN ? Math.min(1, bs) : opts.minScale
    const a = this.area(full)
    const sa = this.area(ko)
    // the board's left edge and the subject's right edge (clear of the notes) both in view need at most this scale:
    // go down to it (never below readable) before cutting the left. As a last resort the subject may reach into the
    // margin's fade (its padding before the notes' text, `fade`), still TIGHT_MARGIN short of the text
    const span = Math.max(1, subject.x + subject.w - board.x)
    let whole = false
    let left = margin // the board's left edge this far inside the window
    // [left margin, the subject's margin from the notes]: as framed, then both narrow, then into the fade
    const tries: Array<[number, number]> = [[margin, margin], [TIGHT_MARGIN, TIGHT_MARGIN], [TIGHT_MARGIN, TIGHT_MARGIN - (opts.keepOut.fade ?? 0)]]
    for (const [l, m] of tries) {
      const fit = (sa.x + sa.w - m - (a.x + l)) / span
      // into the fade: at the smallest readable scale, so the subject reaches into it as little as it can
      if (fit >= opts.minScale - 1e-9) { s = m < 0 ? opts.minScale : Math.min(s, fit); whole = true; left = l; break }
    }
    if (!whole) s = opts.minScale
    // no move while the board is whole in the window and the subject clear of the notes (as readable)
    const comfort = margin === MARGIN ? COMFORT : margin / 2
    if (cause === 'layout' && readable && this.visible(subject, dest, ko, 0)) return true
    if (readable && this.visible(board, dest, full, comfort) && this.visible(subject, dest, ko, comfort)) return true
    if (cause === 'settle') this.corrections++
    const ax = a.x + a.w / 2
    // centred in the window, then shifted right (the board moves left) as far as it takes to clear the subject by
    // `margin`, but not past the board's left edge; a board that cannot stay whole: the subject clear, the left cut
    const lo = (m: number) => subject.x + subject.w - (sa.x + sa.w - m - ax) / s
    const hi = board.x + (ax - a.x - left) / s
    const centre = board.x + board.w / 2
    const cx = whole ? Math.min(hi, Math.max(centre, lo(margin))) : Math.max(centre, lo(TIGHT_MARGIN))
    const cy = board.y + board.h / 2
    this.aim(cx, cy, s, full, zoomRate)
    return true
  }

  /**
   * What a move frames, and at what scale. The whole board when it fits at ≥ minScale (at ≤ 1). Otherwise, at the
   * focus's own scale (≥ minScale, ≤ 1: never smaller to fit more), the subject, then its question group nearest
   * first, then its surroundings, then every other card nearest first, each added while the whole still fits.
   */
  framing(box: Box, opts: FocusOpts): Framing {
    const ko = opts.keepOut
    const board = opts.board
    if (board) {
      const bs = this.fitScale(board, ko)
      if (bs >= opts.minScale) return { set: board, core: board, s: Math.min(1, bs), margin: MARGIN }
      // a board that fits only with a narrower margin is still shown whole, at the readable scale: a card is never
      // cut while there is room for it
      if (this.fitScale(board, ko, TIGHT_MARGIN) >= opts.minScale) return { set: board, core: board, s: opts.minScale, margin: TIGHT_MARGIN }
    }
    const subject = opts.subject ?? box
    const s = clamp(this.fitScale(box, ko), opts.minScale, 1)
    const fits = (b: Box) => this.fitScale(b, ko) >= s - 1e-9
    let u = subject
    const add = (bs: Box[]) => {
      for (const b of bs) {
        const v = unionBox(u, b)
        if (fits(v)) u = v
      }
    }
    const nearest = (bs: Box[]) => [...bs].sort((a, b) => centreDist(a, subject) - centreDist(b, subject))
    const around = opts.around ?? []
    // the subject's anchors first (its question and the problem: the first two of `around`), then its group
    add([box])
    add(around.slice(0, 2))
    add(nearest(opts.group ?? []))
    const core = u
    add(around.slice(2))
    add(nearest(opts.cards ?? []))
    return { set: u, core, s, margin: MARGIN }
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

  /** how far box b's centre sits from the visible area's centre in view v (screen px, the larger axis) */
  private offCentre(b: Box, v: View, ko: KeepOut): number {
    const a = this.area(ko)
    const cx = v.x + (b.x + b.w / 2) * v.s
    const cy = v.y + (b.y + b.h / 2) * v.s
    return Math.max(Math.abs(cx - (a.x + a.w / 2)), Math.abs(cy - (a.y + a.h / 2)))
  }

  private fitScale(b: Box, ko: KeepOut, margin = MARGIN): number {
    const a = this.area(ko)
    return Math.min(Math.max(1, a.w - 2 * margin) / Math.max(1, b.w), Math.max(1, a.h - 2 * margin) / Math.max(1, b.h))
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
