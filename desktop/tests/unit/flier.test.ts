import { describe, it, expect } from 'vitest'
import { Flier } from '../../src/renderer/motion/flier'

describe('Flutter\'s sprite', () => {
  it('takes its first place at once, then glides once to a new note: no overshoot, still once arrived', () => {
    const el = { style: { transform: '', visibility: 'hidden' } }
    const f = new Flier(el)
    f.to(1100, 100)
    f.tick(1 / 60)
    expect(el.style.visibility).toBe('visible')
    expect(el.style.transform).toBe('translate3d(1100.0px,100.0px,0)')
    f.to(1100, 300)
    let prev = 100
    let frames = 0
    while (f.tick(1 / 60) && frames < 600) {
      expect(f.y).toBeGreaterThanOrEqual(prev - 1e-9) // never turns back
      expect(f.y).toBeLessThanOrEqual(300 + 1e-9) // never past the note
      prev = f.y
      frames++
    }
    expect(f.y).toBe(300)
    expect(frames).toBeLessThan(120)
    // at rest: no more writes
    const w = f.writes
    f.tick(1 / 60)
    f.to(1100, 300)
    f.tick(1 / 60)
    expect(f.writes).toBe(w)
  })
})
