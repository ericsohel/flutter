/**
 * The frame meter: what each frame costs the main thread, display-independent. It feeds the overlay; the e2e gate
 * also uses a trace of every main-thread task (see tests/e2e/perf.spec.ts), which this meter cannot see.
 * - tick: the stage's own frame callback (camera, springs, card transforms and the link redraw), timed with
 *   performance.now();
 * - frame: from the start of that callback to the delivery of a MessageChannel message posted at its end. The
 *   message is a task, so it runs only after the frame's task is over: the other rAF callbacks, style, layout, paint
 *   and commit. A task that runs before the message (a replay timer, say) is counted in, so it errs high, never low.
 *   Each frame posts its own message carrying its own slot, so a slow frame whose message arrives after the next
 *   frame began is still measured from its own start (no sample is lost or attributed to another frame); messages on
 *   one port arrive in order. An epoch drops messages posted before the meter was last turned on;
 * - interval: the gap between consecutive frames (rAF timestamps), for the observed frame rate.
 * Off unless someone holds it (`hold()`, released by the function it returns); the rings are allocated on first use,
 * and nothing is allocated per frame.
 */

const CAP = 1 << 15 // about 4.5 minutes at 120 Hz
const SLOTS = 64 // frames whose message may be in flight at once

class Ring {
  private a: Float64Array | null = null
  private n = 0
  push(v: number): void {
    const a = (this.a ??= new Float64Array(CAP))
    a[this.n % CAP] = v
    this.n++
  }
  clear(): void { this.n = 0 }
  get size(): number { return Math.min(this.n, CAP) }
  /** the last `k` samples (all when omitted), oldest first */
  last(k = CAP): number[] {
    const m = Math.min(k, this.size)
    const out = new Array<number>(m)
    for (let i = 0; i < m; i++) out[i] = this.a![(this.n - m + i) % CAP]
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
  ticks: number
  fps: number
  frame: { p50: number; p95: number; p99: number; max: number }
  tick: { p50: number; p95: number; p99: number; max: number }
  interval: { p50: number; p95: number; max: number }
}

const maxOf = (xs: number[]) => xs.reduce((m, x) => (x > m ? x : m), 0)
const summary = (xs: number[]) => ({ p50: quantile(xs, 0.5), p95: quantile(xs, 0.95), p99: quantile(xs, 0.99), max: maxOf(xs) })

export class FrameMeter {
  private on = false
  private holds = 0
  private epoch = 0
  private t0 = 0
  private lastNow = -1
  private slot = 0
  private starts = new Float64Array(SLOTS)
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
    this.epoch++
    this.lastNow = -1
    if (v && !this.ch && typeof MessageChannel !== 'undefined') {
      this.ch = new MessageChannel()
      this.ch.port1.onmessage = (e: MessageEvent<number>) => this.rendered(e.data)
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
    if (!this.ch) return
    const k = this.slot++ % SLOTS
    this.starts[k] = this.t0
    // the message carries the epoch and the slot: a number, so nothing is allocated
    this.ch.port2.postMessage(this.epoch * SLOTS + k)
  }

  private rendered(tag: number): void {
    if (!this.on || Math.floor(tag / SLOTS) !== this.epoch) return
    this.frames.push(performance.now() - this.starts[tag % SLOTS])
  }

  reset(): void {
    this.ticks.clear()
    this.frames.clear()
    this.intervals.clear()
    this.lastNow = -1
    this.epoch++ // a message already in flight belongs to the samples just dropped
  }

  /** stats over the last `k` frames (all kept frames when omitted) */
  stats(k?: number): MeterStats {
    const iv = this.intervals.last(k)
    const mean = iv.length ? iv.reduce((a, b) => a + b, 0) / iv.length : 0
    return {
      frames: this.frames.size,
      ticks: this.ticks.size,
      fps: mean ? 1000 / mean : 0,
      frame: summary(this.frames.last(k)),
      tick: summary(this.ticks.last(k)),
      interval: { p50: quantile(iv, 0.5), p95: quantile(iv, 0.95), max: maxOf(iv) }
    }
  }

  /** the raw samples kept (the e2e's own analysis) */
  samples(): { frame: number[]; tick: number[]; interval: number[] } {
    return { frame: this.frames.last(), tick: this.ticks.last(), interval: this.intervals.last() }
  }
}

/** the app's one meter (the stage feeds it; the overlay and the e2e read it) */
export const frameMeter = new FrameMeter()
