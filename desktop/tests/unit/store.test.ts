import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../../src/main/store'
import type { Op, StoredOp } from '../../src/shared/types'

const mk = (n: number): StoredOp[] =>
  Array.from({ length: n }, (_, i) => ({
    seq: i, step: i, undone: false, dead: false,
    op: { op: 'idea', id: `i${i}`, on: 'P', kind: 'attempt', text: `idea ${i}`, t: i } as Op
  }))

let dir: string
let store: Store
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'flt-')); store = new Store(join(dir, 't.db')) })
afterEach(() => { store.close(); rmSync(dir, { recursive: true, force: true }) })

describe('Store', () => {
  it('create/list/rename/delete', () => {
    const a = store.createBoard('A')
    expect(a.title).toBe('A')
    expect(store.listBoards().map((b) => b.id)).toEqual([a.id])
    store.renameBoard(a.id, 'B')
    expect(store.listBoards()[0].title).toBe('B')
    store.appendOps(a.id, mk(3))
    store.deleteBoard(a.id)
    expect(store.listBoards()).toEqual([])
    expect(store.loadBoard(a.id)).toEqual([])
  })
  it('appends 500 ops and reloads in seq order', () => {
    const b = store.createBoard('x')
    store.appendOps(b.id, mk(300))
    store.appendOps(b.id, mk(500).slice(300))
    const got = store.loadBoard(b.id)
    expect(got).toEqual(mk(500))
  })
  it('flags (undone, dead) survive reload and invalidate snapshots', () => {
    const b = store.createBoard('x')
    store.appendOps(b.id, mk(450))
    expect(store.snapshotSeqs(b.id)).toEqual([199, 399])
    store.setFlags(b.id, [10, 11], { undone: true, dead: false })
    store.setFlags(b.id, [420], { undone: true, dead: true })
    expect(store.snapshotSeqs(b.id)).toEqual([])
    const got = store.loadBoard(b.id)
    expect(got[10].undone).toBe(true)
    expect(got[10].dead).toBe(false)
    expect(got[420]).toMatchObject({ undone: true, dead: true })
    expect(got[12].undone).toBe(false)
    store.setFlags(b.id, [10], { undone: false, dead: false })
    expect(store.loadBoard(b.id)[10].undone).toBe(false)
  })
  it('keeps earlier snapshots when a later seq flips', () => {
    const b = store.createBoard('x')
    store.appendOps(b.id, mk(450))
    store.setFlags(b.id, [300], { undone: true, dead: false })
    expect(store.snapshotSeqs(b.id)).toEqual([199])
    expect(store.loadBoard(b.id)).toHaveLength(450)
  })
  it('round-trips the run-8 fixture byte-identically', () => {
    const fx = JSON.parse(readFileSync(join(__dirname, '../fixtures/run-8.json'), 'utf8')) as { title: string; ops: Op[] }
    const stored: StoredOp[] = fx.ops.map((op, i) => ({ seq: i, step: i, undone: false, dead: false, op }))
    const b = store.createBoard(fx.title)
    store.appendOps(b.id, stored)
    expect(JSON.stringify(store.loadBoard(b.id))).toBe(JSON.stringify(stored))
  })
  it('does not mix boards', () => {
    const a = store.createBoard('a'), c = store.createBoard('c')
    store.appendOps(a.id, mk(5)); store.appendOps(c.id, mk(2))
    expect(store.loadBoard(a.id)).toHaveLength(5)
    expect(store.loadBoard(c.id)).toHaveLength(2)
    store.setFlags(c.id, [0], { undone: true, dead: false })
    expect(store.loadBoard(a.id)[0].undone).toBe(false)
  })
  it('persists across reopen and uses WAL', () => {
    const b = store.createBoard('x'); store.appendOps(b.id, mk(3)); store.close()
    store = new Store(join(dir, 't.db'))
    expect(store.loadBoard(b.id)).toHaveLength(3)
    expect(store.journalMode()).toBe('wal')
  })
})
