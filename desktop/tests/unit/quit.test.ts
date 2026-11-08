import { describe, it, expect } from 'vitest'
import { QuitGuard, type QuitDeps } from '../../src/main/quit'

function harness(over: Partial<QuitDeps> = {}) {
  const calls: string[] = []
  const deps: QuitDeps = {
    flush: async () => { calls.push('flush'); return true },
    ask: async () => { calls.push('ask'); return 'wait' },
    proceed: () => { calls.push('proceed') },
    skipDialog: false,
    timeoutMs: 30,
    ...over
  }
  const g = new QuitGuard(deps)
  const close = () => { let prevented = false; g.onClose({ preventDefault: () => { prevented = true } }); return prevented }
  return { g, calls, close }
}
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms))

describe('QuitGuard', () => {
  it('everything saved: holds the close, flushes, then proceeds once; the next close passes', async () => {
    const h = harness()
    expect(h.close()).toBe(true)
    await tick()
    expect(h.calls).toEqual(['flush', 'proceed'])
    expect(h.close()).toBe(false) // the close proceed() triggers is let through
  })
  it('unsaved: asks; Wait keeps the app open and a later close flushes again', async () => {
    let saved = false
    const h = harness({ flush: async () => { h.calls.push('flush'); return saved } })
    h.close()
    await tick()
    expect(h.calls).toEqual(['flush', 'ask'])
    saved = true
    expect(h.close()).toBe(true)
    await tick()
    expect(h.calls).toEqual(['flush', 'ask', 'flush', 'proceed'])
  })
  it('unsaved: Quit anyway proceeds', async () => {
    const h = harness({ flush: async () => false, ask: async () => { h.calls.push('ask'); return 'quit' } })
    h.close()
    await tick()
    expect(h.calls).toEqual(['ask', 'proceed'])
  })
  it('a flush that never answers times out and asks (no hang)', async () => {
    const h = harness({ flush: () => new Promise<boolean>(() => {}) })
    h.close()
    await tick(60)
    expect(h.calls).toEqual(['ask'])
  })
  it('a flush that throws counts as unsaved', async () => {
    const h = harness({ flush: async () => { throw new Error('gone') } })
    h.close()
    await tick()
    expect(h.calls).toEqual(['ask'])
  })
  it('closes while a check runs are held, not stacked (no loop)', async () => {
    const h = harness({ flush: async () => { h.calls.push('flush'); await tick(10); return false } })
    h.close(); h.close(); h.close()
    await tick(30)
    expect(h.calls).toEqual(['flush', 'ask'])
  })
  it('skipDialog (tests): unsaved proceeds without asking', async () => {
    const h = harness({ flush: async () => false, skipDialog: true })
    h.close()
    await tick()
    expect(h.calls).toEqual(['proceed'])
  })
})
