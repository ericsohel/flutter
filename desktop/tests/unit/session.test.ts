import { describe, it, expect } from 'vitest'
import { BoardSession } from '../../src/renderer/model/session'
import type { FlutterStoreApi } from '../../src/shared/api'
import type { BoardState, Op, StoredOp } from '../../src/shared/types'
import { derive } from '../../src/shared/derive'

function fakeStore(initial: StoredOp[] = []) {
  const log: string[] = []
  const store = {
    openBoard: async () => ({ ops: initial, snapshot: null, title: '' }),
    renameBoard: async () => {},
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
      openBoard: async () => ({ ops: [], snapshot: null, title: '' }),
      renameBoard: async () => {},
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
      openBoard: async () => ({ ops: [], snapshot: null, title: '' }),
      renameBoard: async () => {},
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

  it('when the store and the recovery file both fail, the op stays pending and flush reports failure (quit asks)', async () => {
    let disk = false
    const { s, log } = store(() => IPC('invalid argument: malformed stored op'), async () => {
      if (!disk) throw new Error('disk full')
      return '/r.json'
    })
    const b = new BoardSession(s, { retryMs: 1 })
    await b.open('b')
    b.beginStep()
    b.apply({ t: 0, op: 'problem', text: 'p' })
    expect(await b.flush()).toBe(false)
    expect(b.saveIssue).toBe('lost')
    expect(b.pendingOps().map((o) => o.seq)).toEqual([1])
    // every later flush tries the recovery file again; once it is written the op is no longer pending
    expect(await b.flush()).toBe(false)
    disk = true
    expect(await b.flush()).toBe(true)
    expect(b.pendingOps()).toEqual([])
    expect(b.saveIssue).toBe('recovered')
    expect(log.filter((l) => l.startsWith('recover')).length).toBe(3)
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
      openBoard: async () => ({ ops: [], snapshot: null, title: '' }),
      renameBoard: async () => {},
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

describe('BoardSession boards: new, titled, restored', () => {
  function recStore(boards: Record<string, { ops: StoredOp[]; title: string; snapshot?: { seq: number; state: BoardState } }> = {}) {
    const log: string[] = []
    const store = {
      openBoard: async (id: string) => {
        log.push('open ' + id)
        const b = boards[id]
        if (!b) throw new Error('unknown board: ' + id)
        return { ops: b.ops, snapshot: b.snapshot ?? null, title: b.title }
      },
      createBoard: async (title: string, id: string) => { log.push(`create ${id} "${title}"`); return { id, title, created: 0, updated: 0 } },
      renameBoard: async (id: string, title: string) => { log.push(`title ${id} "${title}"`) },
      appendOps: async (id: string, ops: StoredOp[]) => { log.push(`append ${id} ` + ops.map((o) => o.seq).join(',')) },
      setFlags: async (id: string, seqs: number[], f: { undone: boolean }) => { log.push(`flags ${id} ${seqs.join(',')} u=${f.undone}`) }
    } as unknown as FlutterStoreApi
    return { store, log }
  }
  const stored = (ops: Op[], steps: number[], undone: boolean[] = []): StoredOp[] =>
    ops.map((op, i) => ({ seq: i + 1, step: steps[i], undone: !!undone[i], dead: false, op }))
  const tick = () => new Promise((r) => setTimeout(r, 0))

  it('a new board is stored only once something is written: created, then its ops, then titled by its problem', async () => {
    const { store, log } = recStore()
    const s = new BoardSession(store)
    const id = s.openNew()
    expect(s.boardId).toBe(id)
    expect(s.ephemeral).toBe(false)
    s.beginStep()
    await tick()
    expect(log).toEqual([]) // nothing written yet: an untouched new board leaves nothing behind
    s.apply({ t: 0, op: 'problem', text: 'Two  sum:\nfind a pair' })
    await tick()
    await s.flush()
    expect(log).toEqual([`create ${id} ""`, `append ${id} 1`, `title ${id} "Two sum: find a pair"`])
    // a later line does not rename; a restated problem does
    s.beginStep()
    s.apply({ t: 1, op: 'question', id: 'q', parent: 'P', text: 'q?' })
    s.apply({ t: 2, op: 'restate', text: 'Two sum, restated' })
    await tick()
    await s.flush()
    expect(log.slice(3)).toEqual([`append ${id} 2`, `append ${id} 3`, `title ${id} "Two sum, restated"`])
  })

  it('the first words typed on a new board store it, empty (so its drafts have a board); later writes do not create it again; not the demo', async () => {
    const { store, log } = recStore()
    const s = new BoardSession(store)
    const id = s.openNew()
    expect(s.unsaved).toBe(true)
    s.storeNow()
    expect(s.unsaved).toBe(false)
    await s.flush()
    expect(log).toEqual([`create ${id} ""`])
    expect(s.canUndo).toBe(false) // not an op
    s.storeNow()
    s.beginStep()
    s.apply({ t: 0, op: 'problem', text: 'Why is the sky blue?' })
    await tick()
    await s.flush()
    expect(log).toEqual([`create ${id} ""`, `append ${id} 1`, `title ${id} "Why is the sky blue?"`])
    s.openEphemeral()
    s.storeNow()
    await s.flush()
    expect(log).toHaveLength(3)
  })

  it('opening a stored board does not rename it when its title is its problem; a stale title is fixed once', async () => {
    const ops = stored([{ t: 0, op: 'problem', text: 'p' }], [1])
    const { store, log } = recStore({ a: { ops, title: 'p' }, b: { ops, title: 'test board' } })
    const s = new BoardSession(store)
    await s.open('a')
    await tick()
    await s.flush()
    expect(log).toEqual(['open a'])
    await s.open('b')
    await tick()
    await s.flush()
    expect(log.slice(1)).toEqual(['open b', 'title b "p"'])
  })

  it('restores from the latest snapshot (the prefix is not derived again) until an undo reaches into it', async () => {
    const ops: Op[] = [
      { t: 0, op: 'problem', text: 'p' },
      { t: 1, op: 'question', id: 'q', parent: 'P', text: 'q' },
      { t: 2, op: 'question', id: 'r', parent: 'P', text: 'r' }
    ]
    // the snapshot of seqs 1..2, marked so the test can tell it was used
    const snap = derive(ops.slice(0, 2))
    snap.nodes.set('M', { id: 'M', type: 'i', parent: 'P', text: 'from the snapshot', vis: true })
    snap.order.push('M')
    const { store } = recStore({ a: { ops: stored(ops, [1, 2, 3]), title: 'p', snapshot: { seq: 2, state: snap } } })
    const s = new BoardSession(store)
    await s.open('a')
    expect(s.state.nodes.has('M')).toBe(true)
    expect(s.state.nodes.has('r')).toBe(true)
    // later ops never write into the snapshot itself
    s.beginStep()
    s.apply({ t: 3, op: 'restate', text: 'p2' })
    expect(s.state.nodes.get('P')!.text).toBe('p2')
    s.undo()
    expect(s.state.nodes.get('P')!.text).toBe('p')
    s.undo() // step 3 (seq 3): after the snapshot, which still holds
    expect(s.state.nodes.has('r')).toBe(false)
    expect(s.state.nodes.has('M')).toBe(true)
    s.undo() // step 2 (seq 2): inside the snapshot, so it is dropped and the live ops are derived in full
    expect(s.state.nodes.has('M')).toBe(false)
    expect([...s.state.nodes.keys()]).toEqual(['P'])
    s.redo()
    expect([...s.state.nodes.keys()]).toEqual(['P', 'q'])
  })

  it('ignores a snapshot whose flags no longer match what History loaded (a half-undone step)', async () => {
    const ops: Op[] = [
      { t: 0, op: 'problem', text: 'p' },
      { t: 1, op: 'question', id: 'q', parent: 'P', text: 'q' },
      { t: 2, op: 'question', id: 'r', parent: 'P', text: 'r' }
    ]
    const snap = derive(ops.slice(0, 2))
    snap.nodes.set('M', { id: 'M', type: 'i', parent: 'P', text: 'x', vis: true })
    // step 2 holds seqs 2 and 3; seq 3 is undone on disk, so History counts the whole step as undone
    const { store } = recStore({ a: { ops: stored(ops, [1, 2, 2], [false, false, true]), title: 'p', snapshot: { seq: 2, state: snap } } })
    const s = new BoardSession(store)
    await s.open('a')
    expect([...s.state.nodes.keys()]).toEqual(['P'])
  })

  it('reopening a board waits for its own queued writes, so nothing stored is missed', async () => {
    let release!: () => void
    const held = new Promise<void>((r) => { release = r })
    const disk: StoredOp[] = []
    const store = {
      openBoard: async () => ({ ops: [...disk], snapshot: null, title: 'p' }),
      createBoard: async () => ({}),
      renameBoard: async () => {},
      appendOps: async (_id: string, ops: StoredOp[]) => { await held; disk.push(...ops) },
      setFlags: async () => {}
    } as unknown as FlutterStoreApi
    const s = new BoardSession(store)
    await s.open('a')
    s.beginStep()
    s.apply({ t: 0, op: 'problem', text: 'p' })
    const reopened = s.open('a')
    release()
    await reopened
    expect(s.state.nodes.has('P')).toBe(true)
    s.beginStep()
    s.apply({ t: 1, op: 'question', id: 'q', parent: 'P', text: 'q' })
    await s.flush()
    expect(disk.map((o) => o.seq)).toEqual([1, 2])
  })

  it('close leaves no board open', async () => {
    const { store } = recStore({ a: { ops: stored([{ t: 0, op: 'problem', text: 'p' }], [1]), title: 'p' } })
    const s = new BoardSession(store)
    await s.open('a')
    s.close()
    expect(s.boardId).toBeNull()
    expect(s.state.nodes.size).toBe(0)
    expect(() => s.apply({ t: 0, op: 'problem', text: 'x' })).toThrow()
  })

  it('session emits applied ops with their step, and not during replay', async () => {
    const { store } = fakeStore()
    const s = new BoardSession(store)
    await s.open('b')
    const heard: Array<[Op[], number]> = []
    const off = s.onApplied((ops, step) => heard.push([ops, step]))
    expect(s.currentStep()).toBe(0)
    s.beginStep()
    const p: Op = { t: 0, op: 'problem', text: 'p' }
    s.apply(p)
    expect(heard).toEqual([[[p], 1]])
    expect(s.currentStep()).toBe(1)
    s.beginStep()
    s.apply({ t: 0, op: 'problem', text: 'q' })
    expect(s.currentStep()).toBe(2)
    s.undo()
    expect(s.currentStep()).toBe(1)
    const play = s.beginPlay()
    s.beginStep()
    s.apply({ t: 0, op: 'problem', text: 'replayed' })
    s.endPlay(play)
    expect(heard.length).toBe(2) // nothing heard during the replay
    off()
    s.beginStep()
    s.apply({ t: 0, op: 'problem', text: 'after' })
    expect(heard.length).toBe(2)
    // restoring a stored board applies nothing
    const stored: StoredOp = { seq: 1, step: 1, undone: false, dead: false, op: p }
    const r = new BoardSession(fakeStore([stored]).store)
    let n = 0
    r.onApplied(() => n++)
    await r.open('b')
    expect(n).toBe(0)
    expect(r.currentStep()).toBe(1)
    await s.flush()
  })
  it('an agent op lands on the step it names; isLive and onRewind follow undo, redo and board switches', async () => {
    const { store } = fakeStore()
    const s = new BoardSession(store)
    await s.open('b')
    const rw: string[] = []
    s.onRewind((e) => rw.push(e.kind + ':' + e.board + ':' + e.step))
    s.beginStep()
    s.apply({ t: 0, op: 'problem', text: 'p' })
    s.beginStep()
    s.apply({ t: 1, op: 'question', id: 'u1', parent: 'P', text: 'q?' })
    // the coach's note for step 1 arrives after step 2 began: it joins step 1
    s.apply({ t: 2, op: 'think', at: 'P', text: 'hi', tone: null }, 1)
    expect(s.isLive(1)).toBe(true)
    expect(s.isLive(2)).toBe(true)
    expect(s.isLive(9)).toBe(false)
    s.undo()
    expect(s.isLive(2)).toBe(false)
    expect(s.state.notes.map((n) => n.text)).toEqual(['hi']) // step 1's note stays
    s.redo()
    s.undo()
    s.undo()
    expect(s.state.notes).toEqual([]) // undoing step 1 takes its note too
    expect(s.isLive(1)).toBe(false)
    s.openNew()
    expect(rw).toEqual(['undo:b:2', 'redo:b:2', 'undo:b:2', 'undo:b:1', 'board:b:null'])
    await s.flush()
  })
})

describe('BoardSession theme (Plan 3 Task 6)', () => {
  function themed(theme: 'light' | 'dark' | null) {
    const log: string[] = []
    const store = {
      openBoard: async () => ({ ops: [], snapshot: null, title: '', theme }),
      renameBoard: async () => {},
      appendOps: async (id: string, ops: StoredOp[]) => { log.push(`append ${id} ${ops.length}`) },
      setFlags: async () => {},
      createBoard: async (_t: string, id: string) => { log.push(`create ${id}`); return { id } },
      setTheme: async (id: string, t: string | null) => { log.push(`theme ${id} ${t}`) }
    } as unknown as FlutterStoreApi
    return { store, log }
  }
  it('a stored board opens with its own theme; none follows the system; a board list has none', async () => {
    const { store } = themed('dark')
    const s = new BoardSession(store)
    const seen: Array<string | null> = []
    s.onTheme((t) => seen.push(t))
    await s.open('b')
    expect(s.theme).toBe('dark')
    s.close()
    expect(s.theme).toBeNull()
    s.openNew()
    expect(s.theme).toBeNull()
    expect(seen).toEqual(['dark', null])
  })
  it('a store that does not say (an older answer) is no theme', async () => {
    const store = { openBoard: async () => ({ ops: [], snapshot: null, title: '' }), renameBoard: async () => {} } as unknown as FlutterStoreApi
    const s = new BoardSession(store)
    await s.open('b')
    expect(s.theme).toBeNull()
  })
  it('setTheme on a stored board is written at once (not an edit: no step, no undo)', async () => {
    const { store, log } = themed(null)
    const s = new BoardSession(store)
    await s.open('b')
    s.setTheme('dark')
    s.setTheme('dark') // unchanged: nothing more
    await s.flush()
    expect(log).toEqual(['theme b dark'])
    expect(s.theme).toBe('dark')
    expect(s.canUndo).toBe(false)
  })
  it('on a new board the theme is kept until the board is created, then written after it', async () => {
    const { store, log } = themed(null)
    const s = new BoardSession(store)
    const id = s.openNew()
    s.setTheme('dark')
    await s.flush()
    expect(log).toEqual([])
    s.beginStep()
    s.apply({ t: 0, op: 'problem', text: 'p' })
    await s.flush()
    expect(log).toEqual([`create ${id}`, `theme ${id} dark`, `append ${id} 1`])
  })
  it('a demo (never stored) takes a theme in memory only, and the next board does not inherit it', async () => {
    const { store, log } = themed(null)
    const s = new BoardSession(store)
    s.openEphemeral()
    s.setTheme('light')
    expect(s.theme).toBe('light')
    await s.flush()
    expect(log).toEqual([])
    s.openNew()
    expect(s.theme).toBeNull()
  })
})

describe('BoardSession: where the board\'s code lives (the call rule\'s overrides)', () => {
  it('each board opens with its kept choice; a choice is kept at once, notifies, and is never an op; the demo keeps none', async () => {
    const { store, log } = fakeStore()
    const kept = new Map<string, 'auto' | 'left' | 'board'>([['b', 'board']])
    const s = new BoardSession(store)
    s.programPrefs = { get: (id) => kept.get(id) ?? 'auto', set: (id, m) => { kept.set(id, m) } }
    await s.open('b')
    expect(s.programMode).toBe('board')
    let heard = 0
    s.onChange(() => { heard++ })
    s.setProgramMode('left')
    expect(s.programMode).toBe('left')
    expect(kept.get('b')).toBe('left')
    await Promise.resolve()
    expect(heard).toBe(1)
    await s.flush()
    expect(log).toEqual([]) // not an op: nothing written to the board's log, no undo step
    expect(s.canUndo).toBe(false)
    await s.open('c')
    expect(s.programMode).toBe('auto')
    await s.open('b')
    expect(s.programMode).toBe('left')
    s.openEphemeral()
    expect(s.programMode).toBe('auto')
    s.setProgramMode('board')
    expect(s.programMode).toBe('board')
    expect([...kept.keys()].some((k) => k.startsWith('(demo)'))).toBe(false)
    s.close()
    s.setProgramMode('left') // no board open: nothing to choose for
    expect(s.programMode).toBe('auto')
  })
})
