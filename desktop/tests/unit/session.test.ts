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
      'append 1', 'append 2', 'append 3',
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
