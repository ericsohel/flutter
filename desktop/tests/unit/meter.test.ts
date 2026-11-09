import { describe, it, expect } from 'vitest'
import { FrameMeter, quantile } from '../../src/renderer/motion/meter'

describe('frame meter', () => {
  it('quantile: nearest rank', () => {
    const xs = Array.from({ length: 100 }, (_, i) => i + 1)
    expect(quantile(xs, 0.5)).toBe(50)
    expect(quantile(xs, 0.95)).toBe(95)
    expect(quantile(xs, 0.99)).toBe(99)
    expect(quantile([], 0.5)).toBe(0)
  })

  it('records nothing unless held; hold is counted, release is idempotent', () => {
    const m = new FrameMeter()
    m.begin(0); m.end()
    expect(m.samples().tick).toEqual([])
    const a = m.hold()
    const b = m.hold()
    a(); a()
    expect(m.enabled).toBe(true)
    b()
    expect(m.enabled).toBe(false)
  })

  it('tick times and frame intervals from the rAF timestamps', () => {
    const m = new FrameMeter()
    const release = m.hold()
    for (let i = 0; i < 10; i++) { m.begin(i * 8.25); m.end() }
    const s = m.stats()
    expect(m.samples().tick).toHaveLength(10)
    expect(m.samples().interval).toHaveLength(9)
    expect(s.interval.p50).toBeCloseTo(8.25)
    expect(s.fps).toBeCloseTo(1000 / 8.25)
    release()
  })

  it('a frame sample is taken once the frame has rendered (the posted message)', async () => {
    const m = new FrameMeter()
    const release = m.hold()
    m.begin(0)
    const t = performance.now()
    while (performance.now() - t < 5) { /* work */ }
    m.end()
    await new Promise((r) => setTimeout(r, 20))
    expect(m.samples().frame).toHaveLength(1)
    expect(m.samples().frame[0]).toBeGreaterThanOrEqual(5)
    release()
  })

  it('frames whose messages are still in flight when the next frame begins are each measured from their own start', async () => {
    const m = new FrameMeter()
    const release = m.hold()
    const busy = (ms: number) => { const t = performance.now(); while (performance.now() - t < ms) { /* work */ } }
    m.begin(0); busy(8); m.end() // a slow frame
    m.begin(8.3); m.end() // the next frame, before the first one's message was delivered
    m.begin(16.6); m.end()
    await new Promise((r) => setTimeout(r, 20))
    const f = m.samples().frame
    expect(f).toHaveLength(3) // nothing lost
    expect(f[0]).toBeGreaterThanOrEqual(8) // the slow one kept its own start
    expect(f[0]).toBeGreaterThan(f[2])
    expect(m.stats().ticks).toBe(3)
    release()
  })

  it('a frame whose message is held back past the next frame ends where the next frame begins (its message is then ignored)', async () => {
    const m = new FrameMeter()
    const release = m.hold()
    const busy = (ms: number) => { const t = performance.now(); while (performance.now() - t < ms) { /* work */ } }
    m.begin(0); m.end()
    busy(3) // the frame's rendering, say
    m.begin(8.3); m.end() // the next frame begins before the first one's message came
    busy(10) // the first message is held back further still: it must not stretch the first frame
    await new Promise((r) => setTimeout(r, 20))
    const f = m.samples().frame
    expect(f).toHaveLength(2) // one sample per frame, the late message not counted again
    expect(f[0]).toBeGreaterThanOrEqual(3)
    expect(f[0]).toBeLessThan(8)
    expect(f[1]).toBeGreaterThanOrEqual(10) // the second frame's own message, after the busy 10 ms
    release()
  })

  it('a message posted before a reset is not counted after it', async () => {
    const m = new FrameMeter()
    const release = m.hold()
    m.begin(0); m.end()
    m.reset()
    await new Promise((r) => setTimeout(r, 20))
    expect(m.samples().frame).toEqual([])
    release()
  })
})
