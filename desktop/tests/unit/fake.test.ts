import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadFake } from '../../src/main/brain/fake'

let dir: string
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'fake-')) })
afterEach(() => { rmSync(dir, { recursive: true, force: true }) })
const never = new AbortController().signal

describe('the FLUTTER_TEST runner', () => {
  it('answers each role from its fixture in turn, streaming the text', async () => {
    writeFileSync(join(dir, 'two.json'), JSON.stringify({ delayMs: 5, coach: ['Look at the first example again.', 'Warmer.'] }))
    const f = loadFake(dir, 'two')
    const deltas: string[] = []
    expect(await f.run('p', 'm', never, (d) => deltas.push(d), 'coach')).toBe('Look at the first example again.')
    expect(deltas.join('')).toBe('Look at the first example again.')
    expect(deltas.length).toBeGreaterThan(1)
    expect(await f.run('p', 'm', never, () => {}, 'coach')).toBe('Warmer.')
    expect(await f.run('p', 'm', never, () => {}, 'coach')).toBe('Look at the first example again.')
    await expect(f.run('p', 'm', never, () => {}, 'scribe')).rejects.toMatchObject({ code: 'failed' })
    expect(await f.check()).toEqual({ available: true })
  })
  it('scripts errors, delays, aborts and the status', async () => {
    writeFileSync(join(dir, 'off.json'), JSON.stringify({
      status: { available: false, reason: 'claude is not on PATH' },
      shape: [{ error: 'unavailable' }, { text: 'slow', delayMs: 10_000 }]
    }))
    const f = loadFake(dir, 'off')
    expect(await f.check()).toEqual({ available: false, reason: 'claude is not on PATH' })
    await expect(f.run('p', 'm', never, () => {}, 'shape')).rejects.toMatchObject({ code: 'unavailable' })
    const ac = new AbortController()
    const p = f.run('p', 'm', ac.signal, () => {}, 'shape')
    ac.abort('timeout')
    await expect(p).rejects.toMatchObject({ code: 'timeout' })
  })
  it('streams scripted pieces one every gapMs, then answers with them joined', async () => {
    writeFileSync(join(dir, 'pieces.json'), JSON.stringify({ coach: [{ pieces: ['{"moves":[{"text":"One. ', 'Two."}]}'], gapMs: 30 }] }))
    const f = loadFake(dir, 'pieces')
    const t0 = Date.now()
    const got: Array<[string, number]> = []
    const text = await f.run('p', 'm', never, (d) => got.push([d, Date.now() - t0]), 'coach')
    expect(text).toBe('{"moves":[{"text":"One. Two."}]}')
    expect(got.map((g) => g[0])).toEqual(['{"moves":[{"text":"One. ', 'Two."}]}'])
    expect(got[1][1]).toBeGreaterThanOrEqual(25)
    expect(Date.now() - t0).toBeGreaterThanOrEqual(55)
  })
  it('the default fixture has a reply for every role', async () => {
    const f = loadFake(join(__dirname, '../fixtures/brain'), 'default')
    for (const r of ['scribe', 'shape', 'coach', 'visual', 'draw'] as const) {
      expect(typeof (await f.run('p', 'm', never, () => {}, r))).toBe('string')
    }
  })
})
