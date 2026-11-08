/** the frame loop: real timestamps in, dt in seconds out, clamped so a stalled frame never jumps the motion */

export const MAX_DT = 0.05

export interface LoopDeps {
  raf: (cb: (now: number) => void) => number
  caf: (id: number) => void
}

function defaultDeps(): LoopDeps {
  const g = globalThis as Partial<{ requestAnimationFrame: LoopDeps['raf']; cancelAnimationFrame: LoopDeps['caf'] }>
  if (g.requestAnimationFrame && g.cancelAnimationFrame) {
    return { raf: (cb) => g.requestAnimationFrame!(cb), caf: (id) => g.cancelAnimationFrame!(id) }
  }
  // no display (a test, a worker): an ~120 Hz timer stands in
  return {
    raf: (cb) => setTimeout(() => cb(performance.now()), 8) as unknown as number,
    caf: (id) => clearTimeout(id as unknown as ReturnType<typeof setTimeout>)
  }
}

/** run tick(dtSec, now) on every frame until stop(); the first frame has dt 0 */
export function startLoop(tick: (dtSec: number, now: number) => void, deps: LoopDeps = defaultDeps()): () => void {
  let last: number | null = null
  let running = true
  let id = 0
  const frame = (now: number): void => {
    if (!running) return
    const dt = last === null ? 0 : Math.min(MAX_DT, Math.max(0, (now - last) / 1000))
    last = now
    id = deps.raf(frame)
    tick(dt, now)
  }
  id = deps.raf(frame)
  return () => {
    if (!running) return
    running = false
    deps.caf(id)
  }
}
