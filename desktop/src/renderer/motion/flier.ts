/**
 * Flutter's sprite in the margin (screen px): it glides once to where it is sent, on the Plan 1 card spring
 * (critically damped: no overshoot, no bounce), and writes its transform only while it moves. The first place is
 * taken at once (no flight in from nowhere).
 */
import { Spring2 } from './spring'

export class Flier {
  private sp: Spring2 | null = null
  private wx = NaN
  private wy = NaN
  /** transforms written (a test hook) */
  writes = 0

  constructor(private el: { style: { transform: string; visibility: string } }) {}

  /** send the sprite to (x, y); the same place again changes nothing */
  to(x: number, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    if (!this.sp) this.sp = new Spring2(x, y)
    else if (x !== this.sp.tx || y !== this.sp.ty) this.sp.setTarget(x, y)
  }

  /** one frame: true while gliding */
  tick(dt: number): boolean {
    const s = this.sp
    if (!s) return false
    const moving = s.step(dt)
    if (s.x !== this.wx || s.y !== this.wy) {
      if (Number.isNaN(this.wx)) this.el.style.visibility = 'visible'
      this.el.style.transform = 'translate3d(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px,0)'
      this.wx = s.x
      this.wy = s.y
      this.writes++
    }
    return moving
  }

  get x(): number { return this.sp?.x ?? NaN }
  get y(): number { return this.sp?.y ?? NaN }
}
