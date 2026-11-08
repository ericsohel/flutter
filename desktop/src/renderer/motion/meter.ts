/**
 * The frame meter: what each frame costs the main thread, display-independent.
 * - tick: the stage's own frame callback (camera, springs, transforms, links), timed with performance.now();
 * - frame: from the start of that callback to the first task after the frame's rendering (a MessageChannel message
 *   posted at the end of the tick is delivered once style, layout, paint and commit are done), so it covers the
 *   other rAF callbacks and the browser's rendering work too. A task queued before the message (a replay timer, say)
 *   may run first and is then counted in: the number errs high, never low;
 * - interval: the gap between consecutive frames (rAF timestamps), for the observed frame rate.
 * Off unless someone holds it (`hold()`, released by the function it returns): then each frame posts one message. Samples are kept in fixed rings (no allocation per frame).
 */

const CAP = 1 << 15 // about 4.5 minutes at 120 Hz

class Ring {
  private a = new Float64Array(CAP)
  private n = 0
  push(v: number): void {
    this.a[this.n % CAP] = v
    this.n++
  }
  clear(): void { this.n = 0 }
  get size(): number { return Math.min(this.n, CAP) }
  /** the last `k` samples (all when omitted), oldest first */
  last(k = CAP): number[] {
    const m = Math.min(k, this.size)
    const out = new Array<number>(m)
    for (let i = 0; i < m; i++) out[i] = this.a[(this.n - m + i) % CAP]
    return out
  }
}

export function quantile(xs: readonly number[], q: number): number {
  if (!xs.length) return 0
  const s = xs.slice().sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1))]
}

export interface MeterStats {
  frames: number
  fps: number
  frame: { p50: number; p95: number; p99: number; max: number }
  tick: { p50: number; p95: number; p99: number; max: number }
  interval: { p50: number; p95: number; max: number }
}

const summary = (xs: number[]) => ({ p50: quantile(xs, 0.5), p95: quantile(xs, 0.95), p99: quantile(xs, 0.99), max: xs.length ? Math.max(...xs) : 0 })

export class FrameMeter {
  private on = false
  private holds = 0
  private t0 = 0
  private lastNow = -1
  private open = false
  private ticks = new Ring()
  private frames = new Ring()
  private intervals = new Ring()
  private ch: MessageChannel | null = null

  get enabled(): boolean { return this.on }

  /** turn the meter on while held; returns the release */
  hold(): () => void {
    this.holds++
    this.set(true)
    let done = false
    return () => {
      if (done) return
      done = true
      if (--this.holds === 0) this.set(false)
    }
  }

  private set(v: boolean): void {
    if (v === this.on) return
    this.on = v
    this.lastNow = -1
    this.open = false
    if (v && !this.ch && typeof MessageChannel !== 'undefined') {
      this.ch = new MessageChannel()
      this.ch.port1.onmessage = () => this.rendered()
    }
  }

  /** the start of the stage's frame callback (`now`: the rAF timestamp) */
  begin(now: number): void {
    if (!this.on) return
    if (this.lastNow >= 0 && now > this.lastNow) this.intervals.push(now - this.lastNow)
    this.lastNow = now
    this.t0 = performance.now()
  }

  /** the end of the stage's frame callback */
  end(): void {
    if (!this.on) return
    this.ticks.push(performance.now() - this.t0)
    if (this.ch && !this.open) {
      this.open = true
      this.ch.port2.postMessage(0)
    }
  }

  private rendered(): void {
    this.open = false
    if (this.on) this.frames.push(performance.now() - this.t0)
  }

  reset(): void {
    this.ticks.clear()
    this.frames.clear()
    this.intervals.clear()
    this.lastNow = -1
  }

  /** stats over the last `k` frames (all kept frames when omitted) */
  stats(k?: number): MeterStats {
    const iv = this.intervals.last(k)
    const mean = iv.length ? iv.reduce((a, b) => a + b, 0) / iv.length : 0
    return {
      frames: this.frames.size,
      fps: mean ? 1000 / mean : 0,
      frame: summary(this.frames.last(k)),
      tick: summary(this.ticks.last(k)),
      interval: { p50: quantile(iv, 0.5), p95: quantile(iv, 0.95), max: iv.length ? Math.max(...iv) : 0 }
    }
  }

  /** the raw samples kept (the e2e's own analysis) */
  samples(): { frame: number[]; tick: number[]; interval: number[] } {
    return { frame: this.frames.last(), tick: this.ticks.last(), interval: this.intervals.last() }
  }
}

/** the app's one meter (the stage feeds it; the overlay and the e2e read it) */
export const frameMeter = new FrameMeter()
