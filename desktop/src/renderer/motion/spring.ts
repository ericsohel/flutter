/**
 * Critically damped springs: one smooth glide, no overshoot, no bounce.
 *
 * a = ω²(t − p) − 2ωv, integrated with two semi-implicit Euler substeps per frame (as the prototype's glide()).
 * Everything takes dt in seconds, so a glide traces the same curve at 60 and 120 Hz.
 */

/** the card spring's stiffness: peak speed ≈ 0.11 s in, visually arrived (< 1%) ≈ 0.75 s, snapped ≈ 1.1 s for 400 px */
export const CARD_OMEGA = 9
/** snap when the remaining distance and speed are both invisible */
export const SNAP_DIST = 0.3
export const SNAP_SPEED = 3
/** semi-implicit Euler substeps per frame (shared by the card spring and the camera) */
export const SUBSTEPS = 2
/** a retarget against the current motion cuts the opposing velocity linearly over this long (seconds) and brings the
 *  pull in over the same time; on top of the spring's own damping the velocity reaches zero in about 25 ms, not the full 80 */
export const BRAKE_S = 0.08

/**
 * One substep of a critically damped spring along `d = target − p` (any number of axes).
 * With `vmax`, the speed is limited without a kink: the pull is computed from a displacement capped at
 * 2·vmax/ω, so the speed rises smoothly toward vmax (terminal speed of the capped pull is exactly vmax) and
 * the hand-over to the plain spring is continuous in acceleration; since v ≤ vmax = ω·cap/2 < ω·cap there,
 * the plain spring then lands without overshoot. A hard clamp of |v| ≤ vmax backs it up (it only engages
 * when the spring starts faster than vmax). Mutates p and v.
 */
export function springSubstep(p: number[], v: number[], target: number[], omega: number, h: number, vmax = Infinity): void {
  const n = p.length
  let dd = 0
  for (let i = 0; i < n; i++) dd += (target[i] - p[i]) ** 2
  const dist = Math.sqrt(dd)
  const cap = (2 * vmax) / omega
  const k = dist > cap ? cap / dist : 1
  let vv = 0
  for (let i = 0; i < n; i++) {
    v[i] += (omega * omega * (target[i] - p[i]) * k - 2 * omega * v[i]) * h
    vv += v[i] * v[i]
  }
  const speed = Math.sqrt(vv)
  const c = speed > vmax ? vmax / speed : 1
  for (let i = 0; i < n; i++) {
    v[i] *= c
    p[i] += v[i] * h
  }
}

/** a card's drawn place following its layout place */
export class Spring2 {
  x: number
  y: number
  vx = 0
  vy = 0
  tx: number
  ty: number
  readonly omega: number
  // scratch arrays reused every step (no per-frame allocation with hundreds of cards at 120 Hz)
  private readonly p = [0, 0]
  private readonly v = [0, 0]
  private readonly t = [0, 0]

  constructor(x: number, y: number, omega = CARD_OMEGA) {
    this.x = this.tx = x
    this.y = this.ty = y
    this.omega = omega
  }

  /** the part of the velocity that points away from a new target is cut over BRAKE_S, not flipped in a frame */
  private brake = 0
  private ux = 0
  private uy = 0

  /** a new place; the velocity is kept, so a mid-glide retarget bends the path instead of restarting it. When the new
   *  target lies against the way the card is moving, the velocity along that way is cut over BRAKE_S
   *  (continuous: the card slows into the turn within a few frames instead of being thrown back at once). */
  setTarget(x: number, y: number): void {
    this.tx = x
    this.ty = y
    const dx = x - this.x
    const dy = y - this.y
    const d = Math.hypot(dx, dy)
    if (d > 0 && dx * this.vx + dy * this.vy < 0) {
      this.ux = dx / d
      this.uy = dy / d
      this.brake = BRAKE_S
    } else this.brake = 0
  }

  /** jump to a place with no motion (a new card appears where it belongs) */
  jump(x: number, y: number): void {
    this.x = this.tx = x
    this.y = this.ty = y
    this.vx = this.vy = 0
    this.brake = 0
  }

  /** advance by dt seconds; true while still moving */
  step(dtSec: number): boolean {
    if (this.vx === 0 && this.vy === 0 && this.x === this.tx && this.y === this.ty) return false
    const { p, v, t } = this
    p[0] = this.x
    p[1] = this.y
    v[0] = this.vx
    v[1] = this.vy
    t[0] = this.tx
    t[1] = this.ty
    if (this.brake > 0) {
      // remove the velocity pointing away from the target, linearly over what is left of BRAKE_S
      const along = v[0] * this.ux + v[1] * this.uy
      if (along < 0) {
        const f = Math.min(1, dtSec / this.brake)
        v[0] -= along * f * this.ux
        v[1] -= along * f * this.uy
      }
      this.brake = Math.max(0, this.brake - dtSec)
      // and the pull toward the new place comes in over the same time, so the card slows into the turn before it leaves
      const ramp = 1 - this.brake / BRAKE_S
      t[0] = p[0] + (this.tx - p[0]) * ramp
      t[1] = p[1] + (this.ty - p[1]) * ramp
    }
    const h = dtSec / SUBSTEPS
    for (let k = 0; k < SUBSTEPS; k++) springSubstep(p, v, t, this.omega, h)
    this.x = p[0]
    this.y = p[1]
    this.vx = v[0]
    this.vy = v[1]
    if (Math.hypot(this.tx - this.x, this.ty - this.y) < SNAP_DIST && Math.hypot(this.vx, this.vy) < SNAP_SPEED) {
      this.jump(this.tx, this.ty)
      return false
    }
    return true
  }
}
