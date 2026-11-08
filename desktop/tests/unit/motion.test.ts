import { describe, it, expect } from 'vitest'
import { Spring2 } from '../../src/renderer/motion/spring'
import { Camera, type Box, type KeepOut } from '../../src/renderer/motion/camera'
import { startLoop } from '../../src/renderer/motion/loop'

const KEEP: KeepOut = { top: 64, bottom: 120, right: 0 }
/** the largest second difference of on-screen speed (px/s per step) past the launch, at 120 Hz. The capped pull
 *  hands over to the plain spring with continuous acceleration; the jerk there is ≈ ω²·v = 49·2400 px/s³, i.e.
 *  ≈ 8 px/s per 1/120 s step². A clamp kink would show as a one-step acceleration jump of hundreds. */
const JERK_BOUND = 10
const W = 1200
const H = 800

/** run a 1-D glide 0 → 400 at a fixed dt and record every step */
function glide(dt: number, to = 400, maxSteps = 400) {
  const s = new Spring2(0, 0)
  s.setTarget(to, 0)
  const xs: number[] = []
  const vs: number[] = []
  let restAt = -1
  for (let i = 0; i < maxSteps; i++) {
    const moving = s.step(dt)
    xs.push(s.x)
    vs.push(s.vx)
    if (!moving) {
      restAt = (i + 1) * dt
      break
    }
  }
  return { s, xs, vs, restAt }
}

/** number of local maxima in a speed curve (a single smooth move has exactly one) */
function peaks(vs: number[]): number {
  let n = 0
  for (let i = 1; i < vs.length - 1; i++) if (vs[i] > vs[i - 1] && vs[i] >= vs[i + 1]) n++
  return n
}

function runCam(c: Camera, dt: number, seconds: number, each?: (c: Camera) => void): void {
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    c.step(dt)
    each?.(c)
  }
}

describe('Spring2: one smooth move', () => {
  for (const dt of [1 / 60, 1 / 120]) {
    it(`0 → 400 px at dt=1/${Math.round(1 / dt)}: one speed peak, no overshoot, arrives, rests`, () => {
      const { xs, vs, restAt } = glide(dt)
      expect(peaks(vs)).toBe(1)
      for (const x of xs) expect(x).toBeLessThanOrEqual(400)
      for (const v of vs) expect(v).toBeGreaterThanOrEqual(0) // never reverses
      // visually arrived by 0.75 s (within 5 px, crawling) ...
      const at = Math.round(0.75 / dt) - 1
      expect(400 - xs[at]).toBeLessThan(5)
      expect(vs[at]).toBeLessThan(60)
      // ... and snapped to rest by 1.2 s (ω = 9 with a 0.3 px snap cannot rest sooner: see the report)
      expect(restAt).toBeGreaterThan(0)
      expect(restAt).toBeLessThanOrEqual(1.2)
    })
  }

  it('60 Hz and 120 Hz end in the same place and trace the same curve', () => {
    const a = glide(1 / 60)
    const b = glide(1 / 120)
    expect(Math.abs(a.s.x - b.s.x)).toBeLessThan(0.5)
    // mid-glide too: sample at 0.1 s steps
    for (let t = 0.1; t < 0.8; t += 0.1) {
      const xa = a.xs[Math.round(t * 60) - 1]
      const xb = b.xs[Math.round(t * 120) - 1]
      expect(Math.abs(xa - xb)).toBeLessThan(6)
    }
  })

  it('step() is false and nothing moves when already at the target', () => {
    const s = new Spring2(10, 20)
    expect(s.step(1 / 120)).toBe(false)
    expect([s.x, s.y, s.vx, s.vy]).toEqual([10, 20, 0, 0])
  })
})

describe('Spring2: retarget keeps speed', () => {
  for (const dt of [1 / 60, 1 / 120]) {
    it(`retargeting mid-glide does not reset or jerk the velocity (dt=1/${Math.round(1 / dt)})`, () => {
      const peak = glide(dt).vs.reduce((m, v) => Math.max(m, v), 0)
      const a = new Spring2(0, 0)
      const twin = new Spring2(0, 0)
      a.setTarget(400, 0)
      twin.setTarget(400, 0)
      const n = Math.round(0.25 / dt)
      for (let i = 0; i < n; i++) {
        a.step(dt)
        twin.step(dt)
      }
      const before = a.vx
      a.setTarget(440, 30) // the layout nudged the card's place
      expect(a.vx).toBe(before) // setTarget never touches velocity
      a.step(dt)
      twin.step(dt)
      // the retarget bends the path: the velocity differs from the un-retargeted twin by under 5% of the peak
      expect(Math.hypot(a.vx - twin.vx, a.vy - twin.vy)).toBeLessThan(0.05 * peak)
      // and the glide still never overshoots its new place
      while (a.step(dt)) expect(a.x).toBeLessThanOrEqual(440)
      expect([a.x, a.y]).toEqual([440, 30])
    })
  }

  it('at 120 Hz, |Δv| between steps stays under 5% of the peak through a retarget', () => {
    const dt = 1 / 120
    const peak = glide(dt).vs.reduce((m, v) => Math.max(m, v), 0)
    const s = new Spring2(0, 0)
    s.setTarget(400, 0)
    let prev = 0
    let worst = 0
    for (let i = 0; i < 300; i++) {
      if (i === Math.round(0.3 / dt)) s.setTarget(440, 0)
      s.step(dt)
      if (i * dt > 0.1) worst = Math.max(worst, Math.abs(s.vx - prev)) // past the launch
      prev = s.vx
    }
    expect(worst).toBeLessThan(0.05 * peak)
  })
})

describe('Spring2: a retarget against the motion', () => {
  it('eases the opposing velocity out over ~80 ms: no frame flips it, and it stays continuous', () => {
    for (const dt of [1 / 60, 1 / 120]) {
      const s = new Spring2(0, 0)
      s.setTarget(400, 0)
      for (let i = 0; i < Math.round(0.25 / dt); i++) s.step(dt)
      const v0 = s.vx
      expect(v0).toBeGreaterThan(300)
      const goal = s.x - 240
      s.setTarget(goal, 0) // the layout now wants it behind
      expect(s.vx).toBe(v0) // setTarget itself never jumps the velocity
      let prev = v0
      let worst = 0
      let flipped = 0
      for (let i = 0; i < Math.round(0.6 / dt); i++) {
        s.step(dt)
        worst = Math.max(worst, Math.abs(s.vx - prev))
        if (prev > 0 && s.vx < 0) flipped++
        prev = s.vx
        expect(s.x).toBeGreaterThanOrEqual(goal - 1e-6)
      }
      // continuous: the velocity falls through 0 over the brake and the pull comes in with it; the bare spring (which
      // kept the velocity and pulled at once) changed it by 0.79·v0 in a 60 Hz frame, this by 0.51·v0
      expect(worst).toBeLessThan(v0 * dt * 36)
      expect(flipped).toBeLessThanOrEqual(1)
      expect(s.x).toBeGreaterThanOrEqual(goal - 1e-6) // it settles on the new place without passing it
    }
  })
  it('it ends on the new place', () => {
    const s = new Spring2(0, 0)
    s.setTarget(400, 0)
    for (let i = 0; i < 30; i++) s.step(1 / 120)
    s.setTarget(-100, 20)
    let n = 0
    while (s.step(1 / 120) && n++ < 2000);
    expect([s.x, s.y]).toEqual([-100, 20])
  })
})

describe('Camera', () => {
  const near: Box = { x: 100, y: 100, w: 200, h: 100 }
  const far: Box = { x: 3000, y: 2000, w: 200, h: 100 }

  it('frames a focus outside the view and settles', () => {
    const c = new Camera(W, H)
    c.focus(far, { minScale: 0.9, keepOut: KEEP })
    runCam(c, 1 / 120, 6)
    expect(c.step(1 / 120)).toBe(false)
    const tl = c.worldToScreen(far.x, far.y)
    const br = c.worldToScreen(far.x + far.w, far.y + far.h)
    expect(tl.x).toBeGreaterThanOrEqual(0)
    expect(tl.y).toBeGreaterThanOrEqual(KEEP.top)
    expect(br.x).toBeLessThanOrEqual(W - KEEP.right)
    expect(br.y).toBeLessThanOrEqual(H - KEEP.bottom)
  })

  it('worldToScreen and screenToWorld are inverses', () => {
    const c = new Camera(W, H)
    c.focus(far, { minScale: 0.5, keepOut: KEEP })
    runCam(c, 1 / 60, 0.4) // mid-glide, s ≠ 1 in general
    const p = c.screenToWorld(321, 456)
    const q = c.worldToScreen(p.x, p.y)
    expect(q.x).toBeCloseTo(321, 6)
    expect(q.y).toBeCloseTo(456, 6)
    const sp = c.worldToScreen(10, 20)
    expect(sp.x).toBeCloseTo(c.x + 10 * c.s, 9)
    expect(sp.y).toBeCloseTo(c.y + 20 * c.s, 9)
  })

  it('you win: after userPan, focus() does not move the camera; after recentre() it does', () => {
    const c = new Camera(W, H)
    c.userPan(-50, 30)
    expect(c.userHold).toBe(true)
    const at = [c.x, c.y, c.s]
    c.focus(far, { minScale: 0.9, keepOut: KEEP })
    runCam(c, 1 / 120, 2)
    expect([c.x, c.y, c.s]).toEqual(at)
    c.recentre()
    expect(c.userHold).toBe(false)
    runCam(c, 1 / 120, 2)
    expect(Math.hypot(c.x - at[0], c.y - at[1])).toBeGreaterThan(100)
  })

  it('userZoom also holds, and zooms around the cursor point', () => {
    const c = new Camera(W, H)
    const before = c.screenToWorld(300, 200)
    c.userZoom(1.25, 300, 200)
    expect(c.userHold).toBe(true)
    expect(c.s).toBeCloseTo(1.25, 9)
    const after = c.screenToWorld(300, 200)
    expect(after.x).toBeCloseTo(before.x, 9)
    expect(after.y).toBeCloseTo(before.y, 9)
    c.focus(far, { minScale: 0.9, keepOut: KEEP })
    expect(c.step(1 / 60)).toBe(false)
  })

  it('a user gesture mid-glide stops the camera dead (it never fights the user)', () => {
    const c = new Camera(W, H)
    c.focus(far, { minScale: 0.9, keepOut: KEEP })
    runCam(c, 1 / 120, 0.3)
    c.userPan(5, 0)
    const at = [c.x, c.y, c.s]
    expect(c.step(1 / 120)).toBe(false)
    expect([c.x, c.y, c.s]).toEqual(at)
  })

  it('newest stays visible: a newest box outside the view moves the camera even while held', () => {
    const c = new Camera(W, H)
    c.userPan(-10, 0)
    c.focus(near, { minScale: 0.9, keepOut: KEEP, newest: far })
    expect(c.userHold).toBe(false)
    runCam(c, 1 / 120, 6)
    const tl = c.worldToScreen(far.x, far.y)
    const br = c.worldToScreen(far.x + far.w, far.y + far.h)
    expect(tl.x).toBeGreaterThanOrEqual(0)
    expect(tl.y).toBeGreaterThanOrEqual(KEEP.top)
    expect(br.x).toBeLessThanOrEqual(W)
    expect(br.y).toBeLessThanOrEqual(H - KEEP.bottom)
  })

  it('a newest box that is already visible does not break the hold', () => {
    const c = new Camera(W, H)
    c.userPan(-10, 0)
    c.focus(far, { minScale: 0.9, keepOut: KEEP, newest: { x: 300, y: 300, w: 100, h: 50 } })
    expect(c.userHold).toBe(true)
    expect(c.step(1 / 60)).toBe(false)
  })

  it('the same newest box breaks the hold only once (panning away from it again is respected)', () => {
    const c = new Camera(W, H)
    c.userPan(-10, 0)
    c.focus(near, { minScale: 0.9, keepOut: KEEP, newest: far })
    runCam(c, 1 / 120, 6)
    c.userPan(4000, 4000) // the person looks elsewhere
    const at = [c.x, c.y, c.s]
    c.focus(near, { minScale: 0.9, keepOut: KEEP, newest: far }) // a later layout result repeats it
    runCam(c, 1 / 120, 1)
    expect(c.userHold).toBe(true)
    expect([c.x, c.y, c.s]).toEqual(at)
  })

  it('no needless moves: a focus already visible with 40 px margin does not move the camera', () => {
    const c = new Camera(W, H)
    c.focus({ x: 300, y: 300, w: 200, h: 100 }, { minScale: 0.9, keepOut: KEEP })
    expect(c.step(1 / 120)).toBe(false)
    expect([c.x, c.y, c.s]).toEqual([0, 0, 1])
  })

  it('a focus visible but inside the 40 px margin does move', () => {
    const c = new Camera(W, H)
    c.focus({ x: 20, y: 300, w: 200, h: 100 }, { minScale: 0.9, keepOut: KEEP })
    expect(c.step(1 / 120)).toBe(true)
  })

  it('keep-out zones count as hidden: a box under the top bar or the Pen is not "visible"', () => {
    const c = new Camera(W, H)
    c.focus({ x: 300, y: 10, w: 200, h: 40 }, { minScale: 0.9, keepOut: KEEP })
    expect(c.step(1 / 120)).toBe(true)
    const d = new Camera(W, H)
    d.focus({ x: 300, y: 700, w: 200, h: 40 }, { minScale: 0.9, keepOut: KEEP })
    expect(d.step(1 / 120)).toBe(true)
    const e = new Camera(W, H)
    e.focus({ x: 1000, y: 300, w: 150, h: 40 }, { minScale: 0.9, keepOut: { ...KEEP, right: 300 } })
    expect(e.step(1 / 120)).toBe(true)
  })

  it('readable scale: the scale never drops below minScale while framing a huge focus', () => {
    const c = new Camera(W, H)
    let low = Infinity
    c.focus({ x: 0, y: 0, w: 6000, h: 4000 }, { minScale: 0.9, keepOut: KEEP })
    runCam(c, 1 / 120, 5, (k) => (low = Math.min(low, k.s)))
    expect(low).toBeGreaterThanOrEqual(0.9 - 1e-9)
    expect(c.s).toBeCloseTo(0.9, 6)
  })

  it('a small focus is framed at most at scale 1', () => {
    const c = new Camera(W, H, { x: 0, y: 0, s: 0.5 })
    c.focus({ x: 100, y: 100, w: 50, h: 30 }, { minScale: 0.9, keepOut: KEEP })
    runCam(c, 1 / 120, 5)
    expect(c.s).toBeCloseTo(1, 6)
  })

  it('the whole board is shown when it fits at ≥ minScale, else the focus is framed', () => {
    const fits: Box = { x: 0, y: 0, w: 1000, h: 500 }
    const c = new Camera(W, H, { x: 0, y: 0, s: 0.5 })
    c.focus({ x: 900, y: 400, w: 100, h: 50 }, { minScale: 0.75, keepOut: KEEP, board: fits })
    runCam(c, 1 / 120, 5)
    for (const [wx, wy] of [[0, 0], [1000, 500]]) {
      const p = c.worldToScreen(wx, wy)
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(W)
      expect(p.y).toBeGreaterThanOrEqual(KEEP.top)
      expect(p.y).toBeLessThanOrEqual(H - KEEP.bottom)
    }
    const big: Box = { x: 0, y: 0, w: 5000, h: 3000 }
    const d = new Camera(W, H, { x: 0, y: 0, s: 0.5 })
    d.focus({ x: 4000, y: 2500, w: 200, h: 100 }, { minScale: 0.9, keepOut: KEEP, board: big })
    runCam(d, 1 / 120, 5)
    expect(d.s).toBeCloseTo(1, 6)
    const p = d.worldToScreen(4100, 2550)
    expect(p.x).toBeCloseTo(W / 2, 3)
    expect(p.y).toBeCloseTo((KEEP.top + H - KEEP.bottom) / 2, 3)
  })

  for (const dt of [1 / 60, 1 / 120]) {
    it(`speed limits: pan ≤ 2,400 px/s across a 10,000 px jump, one smooth move (dt=1/${Math.round(1 / dt)})`, () => {
      const c = new Camera(W, H)
      c.focus({ x: 10000, y: 300, w: 200, h: 100 }, { minScale: 0.9, keepOut: KEEP })
      let px = c.x
      let py = c.y
      let top = 0
      const speeds: number[] = []
      runCam(c, dt, 8, (k) => {
        const v = Math.hypot(k.x - px, k.y - py) / dt
        speeds.push(v)
        top = Math.max(top, v)
        px = k.x
        py = k.y
      })
      expect(top).toBeLessThanOrEqual(2400 + 1e-6)
      expect(top).toBeGreaterThan(2000) // it does travel at a decent pace
      expect(c.step(dt)).toBe(false)
      expect(c.x).toBeCloseTo(W / 2 - 10100, 3)
      // smooth: speed rises, plateaus, falls; never a second hump, never a jolt
      let rises = true
      let humps = 0
      // (the last moving step is the sub-pixel snap onto the target: ≤ 0.3 px, invisible, left out of the shape check)
      let lastMove = speeds.length - 1
      while (lastMove > 0 && speeds[lastMove] === 0) lastMove--
      for (let i = 1; i < lastMove; i++) {
        if (rises && speeds[i] < speeds[i - 1] - 1e-6) rises = false
        else if (!rises && speeds[i] > speeds[i - 1] + 1e-6) humps++
        // past the launch (a spring always starts with its strongest pull), no step changes speed by > 8% of the limit
        if (i * dt > 0.2) expect(Math.abs(speeds[i] - speeds[i - 1])).toBeLessThan(0.08 * 2400)
      }
      // the launch is a smooth ease-in toward the limit: each step adds less speed than the last
      for (let i = 2; i * dt <= 0.2; i++) expect(speeds[i] - speeds[i - 1]).toBeLessThanOrEqual(speeds[i - 1] - speeds[i - 2] + 1e-6)
      expect(humps).toBe(0)
      expect(speeds[lastMove] * dt).toBeLessThan(0.35) // one tail step + the < 0.3 px snap
      // no jump onto the limit: the first frame is well under it, and no frame changes the speed by more than
      // 15% of the limit per 1/120 s (a hard clamp alone would leap 0 → 2,400 px/s in one frame)
      const perStep = 0.15 * 2400 * (dt * 120)
      expect(speeds[0]).toBeLessThan(0.25 * 2400)
      for (let i = 1; i < lastMove; i++) expect(Math.abs(speeds[i] - speeds[i - 1])).toBeLessThanOrEqual(perStep)
      // and the acceleration has no kink where the capped pull hands over to the plain spring (past the launch)
      let worstJerk = 0
      for (let i = 2; i < lastMove; i++) if (i * dt > 0.2) worstJerk = Math.max(worstJerk, Math.abs(speeds[i] - 2 * speeds[i - 1] + speeds[i - 2]))
      expect(worstJerk).toBeLessThan(JERK_BOUND * (dt * 120) ** 2)
    })
  }

  it('zoom rate ≤ 1.5×/s', () => {
    const c = new Camera(W, H, { x: 0, y: 0, s: 0.25 })
    c.focus({ x: 100, y: 100, w: 50, h: 30 }, { minScale: 0.9, keepOut: KEEP })
    const dt = 1 / 120
    let prev = c.s
    runCam(c, dt, 6, (k) => {
      expect(Math.pow(k.s / prev, 1 / dt)).toBeLessThanOrEqual(1.5 + 1e-6)
      prev = k.s
    })
    expect(c.s).toBeCloseTo(1, 6)
  })

  it('overview(true) is the person asking: it zooms out to a 0.3 scale within 1.5 s (≤ 5×/s)', () => {
    // a board that fits the visible area (1200 × 616 less 40 px margins) at exactly s = 0.3, centred where the camera looks
    const board: Box = { x: 600 - 3733.33 / 2, y: 372 - 500, w: 3733.33, h: 1000 }
    const c = new Camera(W, H)
    c.focus({ x: 500, y: 300, w: 200, h: 100 }, { minScale: 0.9, keepOut: KEEP, board }) // visible: no move
    expect(c.step(1 / 120)).toBe(false)
    c.overview(true)
    const dt = 1 / 120
    let prev = c.s
    let fastest = 1
    runCam(c, dt, 1.5, (k) => {
      fastest = Math.max(fastest, Math.pow(prev / k.s, 1 / dt))
      prev = k.s
    })
    // arrived (within 0.5 %: ≤ 3 px at the window edge), the last sub-pixel tail settles just after
    expect(Math.abs(c.s / 0.3 - 1)).toBeLessThan(0.005)
    expect(fastest).toBeLessThanOrEqual(5 + 1e-6)
    expect(fastest).toBeGreaterThan(1.5) // it really used the faster user rate
  })

  it('recentre() also zooms at the user rate, and a later automatic focus goes back to ≤ 1.5×/s', () => {
    const dt = 1 / 120
    const c = new Camera(W, H)
    c.userZoom(0.3, W / 2, H / 2)
    c.focus({ x: 500, y: 300, w: 200, h: 100 }, { minScale: 0.9, keepOut: KEEP }) // held: remembered only
    c.recentre()
    let prev = c.s
    let fastest = 1
    runCam(c, dt, 1.5, (k) => {
      fastest = Math.max(fastest, Math.pow(k.s / prev, 1 / dt))
      prev = k.s
    })
    expect(fastest).toBeGreaterThan(1.5)
    expect(fastest).toBeLessThanOrEqual(5 + 1e-6)
    expect(Math.abs(c.s - 1)).toBeLessThan(0.005)
    runCam(c, dt, 1) // let the tail settle
    expect(c.step(dt)).toBe(false)
    // an automatic focus that needs a zoom change keeps the calm 1.5×/s
    c.focus({ x: 0, y: 0, w: 6000, h: 4000 }, { minScale: 0.3, keepOut: KEEP })
    prev = c.s
    runCam(c, dt, 6, (k) => {
      expect(Math.pow(prev / k.s, 1 / dt)).toBeLessThanOrEqual(1.5 + 1e-6)
      prev = k.s
    })
    expect(c.s).toBeCloseTo(0.3, 6)
  })

  it('60 Hz and 120 Hz camera moves end in the same place', () => {
    const a = new Camera(W, H)
    const b = new Camera(W, H)
    a.focus(far, { minScale: 0.9, keepOut: KEEP })
    b.focus(far, { minScale: 0.9, keepOut: KEEP })
    runCam(a, 1 / 60, 6)
    runCam(b, 1 / 120, 6)
    expect(Math.abs(a.x - b.x)).toBeLessThan(0.5)
    expect(Math.abs(a.y - b.y)).toBeLessThan(0.5)
    expect(Math.abs(a.s - b.s)).toBeLessThan(1e-3)
  })

  it('overview(true) shows the whole board, overview(false) returns to the previous view', () => {
    const board: Box = { x: -2000, y: -1000, w: 8000, h: 5000 }
    const c = new Camera(W, H)
    c.focus(far, { minScale: 0.9, keepOut: KEEP, board })
    runCam(c, 1 / 120, 6)
    const before = [c.x, c.y, c.s]
    c.overview(true)
    runCam(c, 1 / 120, 8)
    expect(c.s).toBeLessThan(0.2)
    for (const [wx, wy] of [[-2000, -1000], [6000, 4000]]) {
      const p = c.worldToScreen(wx, wy)
      expect(p.x).toBeGreaterThanOrEqual(-1e-6)
      expect(p.x).toBeLessThanOrEqual(W + 1e-6)
      expect(p.y).toBeGreaterThanOrEqual(KEEP.top - 1e-6)
      expect(p.y).toBeLessThanOrEqual(H - KEEP.bottom + 1e-6)
    }
    c.focus(far, { minScale: 0.9, keepOut: KEEP, board }) // not applied while in overview
    c.overview(false)
    runCam(c, 1 / 120, 8)
    expect(c.x).toBeCloseTo(before[0], 3)
    expect(c.y).toBeCloseTo(before[1], 3)
    expect(c.s).toBeCloseTo(before[2], 6)
  })
})

describe('Camera: review fixes', () => {
  const far: Box = { x: 3000, y: 2000, w: 200, h: 100 }

  it('I1: an automatic focus re-aiming during a recentre glide never brakes the zoom in one frame', () => {
    const dt = 1 / 120
    const c = new Camera(W, H)
    c.userZoom(0.3, W / 2, H / 2)
    c.focus({ x: 500, y: 300, w: 200, h: 100 }, { minScale: 0.9, keepOut: KEEP })
    c.recentre() // zooms back toward 1 at the user rate
    let prevL = Math.log(c.s)
    let prevRate = 0
    let worst = 0
    let fastest = 0
    for (let i = 0; i < 6 / dt; i++) {
      if (i === Math.round(0.25 / dt)) c.focus(far, { minScale: 0.9, keepOut: KEEP }) // automatic re-aim, 1.5×/s
      c.step(dt)
      const l = Math.log(c.s)
      const rate = (l - prevL) / dt
      if (i >= Math.round(0.25 / dt) - 1) worst = Math.max(worst, Math.abs(rate - prevRate))
      fastest = Math.max(fastest, rate)
      prevL = l
      prevRate = rate
    }
    expect(fastest).toBeGreaterThan(Math.log(1.5)) // the recentre was running faster than the automatic limit
    expect(worst).toBeLessThan(0.06) // ln/s per 1/120 s step (the one-frame brake was ≈ 1.15)
    expect(c.s).toBeCloseTo(1, 6)
  })

  it('I1: after a fast user move settles, the next automatic move is limited to 1.5×/s from its first frame', () => {
    const dt = 1 / 120
    const c = new Camera(W, H)
    c.userZoom(0.3, W / 2, H / 2)
    c.focus({ x: 500, y: 300, w: 200, h: 100 }, { minScale: 0.9, keepOut: KEEP })
    c.recentre()
    runCam(c, dt, 3)
    expect(c.step(dt)).toBe(false)
    c.focus({ x: 0, y: 0, w: 6000, h: 4000 }, { minScale: 0.3, keepOut: KEEP })
    let prev = c.s
    runCam(c, dt, 6, (k) => {
      expect(Math.pow(prev / k.s, 1 / dt)).toBeLessThanOrEqual(1.5 + 1e-6)
      prev = k.s
    })
  })

  it('I2: without an id, a newest nudged by the layout (≤ 40 px) is the same card and does not pull the user back', () => {
    const c = new Camera(W, H)
    c.userPan(-10, 0)
    c.focus({ x: 100, y: 100, w: 200, h: 100 }, { minScale: 0.9, keepOut: KEEP, newest: far })
    runCam(c, 1 / 120, 6)
    c.userPan(4000, 4000)
    const at = [c.x, c.y, c.s]
    for (const dy of [1, 7, 25, 40]) {
      c.focus({ x: 100, y: 100, w: 200, h: 100 }, { minScale: 0.9, keepOut: KEEP, newest: { ...far, y: far.y + dy } })
      runCam(c, 1 / 120, 0.5)
      expect(c.userHold).toBe(true)
      expect([c.x, c.y, c.s]).toEqual(at)
    }
    // a different card (moved > 40 px) does break it
    c.focus({ x: 100, y: 100, w: 200, h: 100 }, { minScale: 0.9, keepOut: KEEP, newest: { ...far, y: far.y + 300 } })
    expect(c.userHold).toBe(false)
  })

  it('I2: with newestId, the same card never breaks the hold twice however far it moves; a new id does', () => {
    const c = new Camera(W, H)
    c.userPan(-10, 0)
    c.focus(far, { minScale: 0.9, keepOut: KEEP, newest: far, newestId: 'i7' })
    expect(c.userHold).toBe(false)
    runCam(c, 1 / 120, 6)
    c.userPan(4000, 4000)
    c.focus(far, { minScale: 0.9, keepOut: KEEP, newest: { ...far, x: far.x + 900 }, newestId: 'i7' })
    expect(c.userHold).toBe(true)
    c.focus(far, { minScale: 0.9, keepOut: KEEP, newest: { ...far, x: far.x + 900 }, newestId: 'i8' })
    expect(c.userHold).toBe(false)
  })

  it('I3: a pinch in overview continues from the current scale, with no snap to the user range', () => {
    const board: Box = { x: -2000, y: -1000, w: 8000, h: 5000 }
    const c = new Camera(W, H)
    c.focus(far, { minScale: 0.9, keepOut: KEEP, board })
    c.overview(true)
    runCam(c, 1 / 120, 4)
    expect(c.step(1 / 120)).toBe(false)
    const s0 = c.s
    expect(s0).toBeLessThan(0.25)
    c.userZoom(1.01, 400, 300)
    expect(c.s / s0).toBeCloseTo(1.01, 9)
    const s1 = c.s
    c.userZoom(0.5, 400, 300) // further out than the user range allows: held where it is, never jumps
    expect(c.s).toBeCloseTo(s1, 9)
    c.userZoom(100, 400, 300) // and the top end still clamps to the user maximum
    expect(c.s).toBeCloseTo(1.6, 9)
  })

  it('M3: a non-finite or non-positive zoom factor is ignored', () => {
    const c = new Camera(W, H)
    for (const f of [NaN, Infinity, -Infinity, 0, -2]) c.userZoom(f, 300, 200)
    c.userZoom(1.1, NaN, 200)
    expect([c.x, c.y, c.s]).toEqual([0, 0, 1])
    expect(c.userHold).toBe(false)
  })

  it('M1: panning and zooming together keep the window-centre pan speed ≤ 2,400 px/s and the zoom ≤ 1.5×/s', () => {
    const dt = 1 / 120
    const c = new Camera(W, H)
    c.focus({ x: 9000, y: 6000, w: 9000, h: 6000 }, { minScale: 0.3, keepOut: KEEP })
    let prev = c.screenToWorld(W / 2, H / 2)
    let prevS = c.s
    runCam(c, dt, 10, (k) => {
      const now = k.screenToWorld(W / 2, H / 2)
      // the world point at the window centre moves across the screen at (world speed) × s
      expect((Math.hypot(now.x - prev.x, now.y - prev.y) * k.s) / dt).toBeLessThanOrEqual(2400 + 1e-6)
      expect(Math.pow(prevS / k.s, 1 / dt)).toBeLessThanOrEqual(1.5 + 1e-6)
      prev = now
      prevS = k.s
    })
    expect(c.s).toBeCloseTo(0.3, 6)
  })

  it('M2: a focus that arrived during overview is framed on the way back', () => {
    const board: Box = { x: -2000, y: -1000, w: 8000, h: 5000 }
    const c = new Camera(W, H)
    c.focus(far, { minScale: 0.9, keepOut: KEEP, board })
    runCam(c, 1 / 120, 6)
    c.overview(true)
    runCam(c, 1 / 120, 4)
    const fresh: Box = { x: -1500, y: 3500, w: 200, h: 100 }
    c.focus(fresh, { minScale: 0.9, keepOut: KEEP, board })
    c.overview(false)
    runCam(c, 1 / 120, 8)
    const tl = c.worldToScreen(fresh.x, fresh.y)
    const br = c.worldToScreen(fresh.x + fresh.w, fresh.y + fresh.h)
    expect(tl.x).toBeGreaterThanOrEqual(0)
    expect(tl.y).toBeGreaterThanOrEqual(KEEP.top)
    expect(br.x).toBeLessThanOrEqual(W)
    expect(br.y).toBeLessThanOrEqual(H - KEEP.bottom)
  })

  it('M4: a resize that hides the focus re-frames it; one that keeps it visible does not move', () => {
    const c = new Camera(W, H)
    const box: Box = { x: 900, y: 300, w: 200, h: 100 }
    c.focus(box, { minScale: 0.9, keepOut: KEEP })
    expect(c.step(1 / 120)).toBe(false)
    c.resize(1300, 800)
    expect(c.step(1 / 120)).toBe(false)
    c.resize(800, 800)
    runCam(c, 1 / 120, 4)
    const br = c.worldToScreen(box.x + box.w, box.y + box.h)
    expect(br.x).toBeLessThanOrEqual(800)
  })

  it('M5: a keep-out that covers the window leaves the camera still (no NaN, no odd jump)', () => {
    const c = new Camera(W, H)
    c.focus(far, { minScale: 0.9, keepOut: { top: 500, bottom: 400, right: 0 }, newest: far })
    expect(c.step(1 / 120)).toBe(false)
    expect([c.x, c.y, c.s]).toEqual([0, 0, 1])
  })
})

describe('startLoop', () => {
  function fakeRaf() {
    let next: ((t: number) => void) | null = null
    let cancelled = 0
    return {
      raf: (cb: (t: number) => void) => {
        next = cb
        return 1
      },
      caf: () => void cancelled++,
      frame(t: number) {
        const cb = next
        next = null
        cb?.(t)
      },
      get pending() {
        return next !== null
      },
      get cancelled() {
        return cancelled
      }
    }
  }

  it('passes real dt in seconds, clamps it to 50 ms, and stop() ends the loop', () => {
    const f = fakeRaf()
    const got: [number, number][] = []
    const stop = startLoop((dt, now) => got.push([dt, now]), { raf: f.raf, caf: f.caf })
    f.frame(1000)
    f.frame(1008.333)
    f.frame(1016.666)
    f.frame(1500) // a stalled frame (tab hidden, GC)
    expect(got[0]).toEqual([0, 1000])
    expect(got[1][0]).toBeCloseTo(0.008333, 5)
    expect(got[2][0]).toBeCloseTo(0.008333, 5)
    expect(got[3]).toEqual([0.05, 1500])
    stop()
    expect(f.cancelled).toBe(1)
    f.frame(1508) // a frame already queued before stop() must not tick
    expect(got.length).toBe(4)
    expect(f.pending).toBe(false)
  })

  it('a timestamp going backwards gives dt 0, never negative', () => {
    const f = fakeRaf()
    const dts: number[] = []
    startLoop((dt) => dts.push(dt), { raf: f.raf, caf: f.caf })
    f.frame(100)
    f.frame(90)
    expect(dts).toEqual([0, 0])
  })
})
