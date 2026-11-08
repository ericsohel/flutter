import { describe, it, expect } from 'vitest'
import { typeText } from '../../src/renderer/pen/type'

describe('typeText (the replay typing)', () => {
  it('types a short line at 22 ms a char, then pauses 450 ms', async () => {
    const waits: number[] = []
    const seen: string[] = []
    await typeText('abc', (v) => seen.push(v), { sleep: async (ms) => { waits.push(ms) } })
    expect(seen).toEqual(['a', 'ab', 'abc'])
    expect(waits).toEqual([22, 22, 22, 450])
  })
  it('types a long line at 11 ms a char', async () => {
    const waits: number[] = []
    await typeText('x'.repeat(61), () => {}, { sleep: async (ms) => { waits.push(ms) } })
    expect(waits.slice(0, 3)).toEqual([11, 11, 11])
    expect(waits.at(-1)).toBe(450)
  })
  it('stops on abort', async () => {
    const ac = new AbortController()
    const seen: string[] = []
    const p = typeText('abcdef', (v) => { seen.push(v); if (v === 'ab') ac.abort() }, { signal: ac.signal, sleep: async () => {} })
    await expect(p).rejects.toMatchObject({ name: 'AbortError' })
    expect(seen).toEqual(['a', 'ab'])
  })
})
