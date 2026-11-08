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
})
