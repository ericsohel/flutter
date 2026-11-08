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

describe('BoardSession permanent failures', () => {
  function store(fail: (ops: StoredOp[]) => Error | null, recover: (id: string, data: unknown) => Promise<string>) {
    const log: string[] = []
    const s = {
      loadBoard: async () => [],
      appendOps: async (_id: string, ops: StoredOp[]) => {
        const e = fail(ops)
        if (e) throw e
        log.push('append ' + ops.map((o) => o.seq).join(','))
      },
      setFlags: async (_id: string, seqs: number[]) => { log.push('flags ' + seqs.join(',')) },
      writeRecovery: async (id: string, data: unknown) => { log.push('recover ' + id + ' ' + JSON.stringify(data)); return recover(id, data) }
    } as unknown as FlutterStoreApi
    return { s, log }
  }
  const IPC = (m: string) => new Error(`Error invoking remote method 'store:appendOps': Error: ${m}`)

  it('a rejected write (validation) goes to a recovery file, the mark says so, and the queue moves on', async () => {
    const { s, log } = store((ops) => (ops[0].seq === 1 ? IPC('invalid argument: malformed stored op') : null), async () => '/x.json')
    const b = new BoardSession(s, { retryMs: 1 })
    const seen: string[] = []
    b.onSaveState((st, issue) => seen.push(st + (issue ? ':' + issue : '')))
    await b.open('b')
    b.beginStep()
    b.apply({ t: 0, op: 'problem', text: 'p' })
    b.apply({ t: 1, op: 'question', id: 'q', parent: 'P', text: 'q' })
    await b.flush()
    expect(log[0]).toMatch(/^recover b .*"seq":1/)
    expect(log[0]).toContain('invalid argument')
    expect(log.slice(1)).toEqual(['append 2'])
    expect(b.saveState).toBe('saved')
    expect(b.saveIssue).toBe('recovered')
    expect(seen).toContain('saved:recovered')
    expect(seen).not.toContain('retrying')
  })

  it('an unknown board is permanent too; if the recovery file fails as well the mark says so', async () => {
    const { s, log } = store(() => IPC('unknown board: b'), async () => { throw new Error('disk') })
    const b = new BoardSession(s, { retryMs: 1 })
    await b.open('b')
    b.beginStep()
    b.apply({ t: 0, op: 'problem', text: 'p' })
    await b.flush()
    expect(log.length).toBe(1)
    expect(b.saveIssue).toBe('lost')
  })

  it('a transient error keeps retrying (no recovery file)', async () => {
    let n = 2
    const { s, log } = store(() => (n-- > 0 ? IPC('SQLITE_BUSY: database is locked') : null), async () => '')
    const b = new BoardSession(s, { retryMs: 1 })
    await b.open('b')
    b.beginStep()
    b.apply({ t: 0, op: 'problem', text: 'p' })
    await b.flush()
    expect(log).toEqual(['append 1'])
    expect(b.saveIssue).toBeNull()
  })
})

describe('BoardSession permanent failure in a batch', () => {
  it('splits the batch so only the refused op goes to the recovery file', async () => {
    const log: string[] = []
    let first = true
    const s = {
      loadBoard: async () => [],
      appendOps: async (_id: string, ops: StoredOp[]) => {
        if (first) { first = false; await new Promise((r) => setTimeout(r, 5)) } // hold the queue so 2..4 batch
        if (ops.some((o) => o.seq === 3)) throw new Error('invalid argument: malformed stored op')
        log.push('append ' + ops.map((o) => o.seq).join(','))
      },
      setFlags: async () => {},
      writeRecovery: async (_id: string, d: { writes: { ops: StoredOp[] }[] }) => { log.push('recover ' + d.writes[0].ops.map((o) => o.seq).join(',')); return '/r' }
    } as unknown as FlutterStoreApi
    const b = new BoardSession(s, { retryMs: 1 })
    await b.open('b')
    b.beginStep()
    for (let i = 0; i < 4; i++) b.apply({ t: i, op: 'phase', p: 'x' + i })
    await b.flush()
    expect(log).toEqual(['append 1', 'append 2', 'recover 3', 'append 4'])
  })
})
