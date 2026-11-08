import { describe, it, expect } from 'vitest'
import { BoardSession } from '../../src/renderer/model/session'
import type { FlutterStoreApi } from '../../src/shared/api'
import type { StoredOp } from '../../src/shared/types'

function fakeStore(initial: StoredOp[] = []) {
  const log: string[] = []
  const store = {
    loadBoard: async () => initial,
    appendOps: async (_id: string, ops: StoredOp[]) => { log.push('append ' + ops.map((o) => o.seq).join(',')) },
    setFlags: async (_id: string, seqs: number[], f: { undone: boolean; dead: boolean }) => {
      log.push(`flags ${seqs.join(',')} u=${f.undone} d=${f.dead}`)
    }
  } as unknown as FlutterStoreApi
  return { store, log }
}

describe('BoardSession', () => {
  it('issues the store write before the op is applied', async () => {
    const { store, log } = fakeStore()
    const s = new BoardSession(store)
    await s.open('b')
    s.beginStep()
    let seenBefore = -1
    const origAppend = store.appendOps
    store.appendOps = (id, ops) => { seenBefore = s['current'].nodes.size; return origAppend(id, ops) }
    s.apply({ t: 0, op: 'problem', text: 'p' })
    expect(seenBefore).toBe(0) // the write went out while the state had not yet changed
    expect(s.state.nodes.has('P')).toBe(true)
    await s.flush()
    expect(log).toEqual(['append 1'])
  })

  it('persists undo, redo and branching flag flips, and notifies once per burst', async () => {
    const { store, log } = fakeStore()
    const s = new BoardSession(store)
    await s.open('b')
    let calls = 0
    s.onChange(() => calls++)
    s.beginStep()
    s.apply({ t: 0, op: 'problem', text: 'p' })
    s.beginStep()
    s.apply({ t: 1, op: 'question', id: 'q', parent: 'P', text: 'q' })
    s.apply({ t: 2, op: 'question', id: 'r', parent: 'P', text: 'r' })
    await Promise.resolve()
    expect(calls).toBe(1)
    s.undo()
    expect(s.state.nodes.has('q')).toBe(false)
    s.redo()
    expect(s.state.nodes.has('r')).toBe(true)
    s.undo()
    s.beginStep() // branches away: the undone step is dead
    await s.flush()
    expect(log).toEqual([
      // append 1 goes out at once; 2 and 3 queue behind it and travel together
      'append 1', 'append 2,3',
      'flags 2,3 u=true d=false', 'flags 2,3 u=false d=false', 'flags 2,3 u=true d=false', 'flags 2,3 u=true d=true'
    ])
  })

  it('refuses ops with no board open; a later open wins over an earlier one', async () => {
    const { store } = fakeStore()
    const s = new BoardSession(store)
    expect(() => s.apply({ t: 0, op: 'problem', text: 'p' })).toThrow()
    const a = s.open('a')
    const b = s.open('b')
    await Promise.all([a, b])
    expect(s.boardId).toBe('b')
  })
})

describe('BoardSession saving', () => {
  it('keeps ops in memory when a write fails, shows "retrying", retries in order, then "saved"', async () => {
    const log: string[] = []
    let fails = 2
    const store = {
      loadBoard: async () => [],
      appendOps: async (_id: string, ops: StoredOp[]) => {
        if (fails-- > 0) throw new Error('disk full')
        log.push('append ' + ops.map((o) => o.seq).join(','))
      },
      setFlags: async (_id: string, seqs: number[]) => { log.push('flags ' + seqs.join(',')) }
    } as unknown as FlutterStoreApi
    const s = new BoardSession(store, { retryMs: 1 })
    const states: string[] = []
    s.onSaveState((st) => states.push(st))
    await s.open('b')
    s.beginStep()
    s.apply({ t: 0, op: 'problem', text: 'p' })
    s.apply({ t: 1, op: 'question', id: 'q', parent: 'P', text: 'q' })
    expect(s.state.nodes.has('q')).toBe(true) // applied, kept in memory
    s.undo()
    await s.flush()
    expect(states).toContain('retrying')
    expect(states[states.length - 1]).toBe('saved')
    expect(s.saveState).toBe('saved')
    // nothing lost, nothing reordered: both appends (batched) before the flag flip
    expect(log.join(' | ')).toMatch(/^append 1(,2)?( \| append 2)? \| flags 1,2$/)
  })
})
