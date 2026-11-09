import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { DRAFTS_MAX, SCHEMA_VERSION, Store, serializeState } from '../../src/main/store'
import { derive } from '../../src/shared/derive'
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

  const run8 = (): Op[] => {
    const fx = JSON.parse(readFileSync(join(__dirname, '../fixtures/run-8.json'), 'utf8')) as { ops: Op[] }
    return Array.from({ length: 450 }, (_, i) => ({ ...fx.ops[i % fx.ops.length] }) as Op)
  }
  const stored = (ops: Op[]): StoredOp[] => ops.map((op, i) => ({ seq: i, step: i, undone: false, dead: false, op }))
  const live = (all: StoredOp[], upTo: number): Op[] => all.filter((o) => o.seq <= upTo && !o.undone).map((o) => o.op)

  it('snapshot equals derive of the ops up to its seq', () => {
    const ops = stored(run8())
    const b = store.createBoard('x')
    store.appendOps(b.id, ops)
    const snap = store.latestSnapshot(b.id)!
    expect(snap.seq).toBe(399)
    expect(serializeState(snap.state)).toBe(serializeState(derive(ops.slice(0, snap.seq + 1).map((o) => o.op))))
  })
  it('stale snapshot is dropped after setFlags and the next one matches live ops', () => {
    const ops = stored(run8())
    const b = store.createBoard('x')
    store.appendOps(b.id, ops.slice(0, 250))
    store.setFlags(b.id, [5, 6], { undone: true, dead: false })
    store.setFlags(b.id, [7], { undone: true, dead: true })
    expect(store.latestSnapshot(b.id)).toBeNull()
    store.appendOps(b.id, ops.slice(250))
    const snap = store.latestSnapshot(b.id)!
    expect(snap.seq).toBe(399)
    const all = store.loadBoard(b.id)
    expect(serializeState(snap.state)).toBe(serializeState(derive(live(all, 399))))
  })
  it('a snapshot failure never loses ops', () => {
    store.close()
    const err = console.error
    console.error = () => {}
    store = new Store(join(dir, 'f.db'), () => { throw new Error('boom') })
    const b = store.createBoard('x')
    store.appendOps(b.id, mk(250))
    console.error = err
    expect(store.loadBoard(b.id)).toHaveLength(250)
    expect(store.latestSnapshot(b.id)).toBeNull()
  })
  it('appendOps to an unknown board throws and writes nothing', () => {
    expect(() => store.appendOps('nope', mk(2))).toThrow(/unknown board/)
    expect(store.loadBoard('nope')).toEqual([])
  })
  it('a duplicate seq leaves the batch unwritten', () => {
    const b = store.createBoard('x')
    store.appendOps(b.id, mk(1))
    expect(() => store.appendOps(b.id, [...mk(3).slice(1), ...mk(1)])).toThrow()
    expect(store.loadBoard(b.id)).toHaveLength(1)
  })
})

describe('Store boards for the board list', () => {
  it('createBoard takes the id a new board was given in the renderer, and a repeat of it changes nothing', () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e'
    const a = store.createBoard('', id)
    expect(a.id).toBe(id)
    store.appendOps(id, mk(2))
    store.renameBoard(id, 'Two sum')
    // the same create again (a retried write whose answer was lost): no error, no second board, nothing reset
    expect(store.createBoard('', id).id).toBe(id)
    expect(store.listBoards().map((b) => [b.id, b.title])).toEqual([[id, 'Two sum']])
    expect(store.loadBoard(id)).toHaveLength(2)
  })

  it('openBoard returns the ops, the latest snapshot and the title in one read', () => {
    const b = store.createBoard('T')
    store.appendOps(b.id, mk(250))
    const got = store.openBoard(b.id)
    expect(got.title).toBe('T')
    expect(got.ops).toEqual(store.loadBoard(b.id))
    expect(got.snapshot?.seq).toBe(199)
    expect(serializeState(got.snapshot!.state)).toBe(serializeState(derive(mk(200).map((s) => s.op))))
    expect(() => store.openBoard('nope')).toThrow(/unknown board/)
  })
})

describe('Store settings (schema version 2)', () => {
  const version = (file: string): number => {
    const db = new Database(file, { readonly: true })
    try { return db.pragma('user_version', { simple: true }) as number } finally { db.close() }
  }
  it('a new file is at the current version and settings round-trip and persist', () => {
    expect(SCHEMA_VERSION).toBe(5)
    expect(version(join(dir, 't.db'))).toBe(5)
    expect(store.getSetting('model.coach')).toBeNull()
    store.setSetting('model.coach', 'claude-opus-5-5')
    store.setSetting('model.coach', 'claude-sonnet-5-5')
    expect(store.getSetting('model.coach')).toBe('claude-sonnet-5-5')
    store.close()
    store = new Store(join(dir, 't.db'))
    expect(store.getSetting('model.coach')).toBe('claude-sonnet-5-5')
  })
  it('a version 1 file (Plan 1) opens, keeps its boards and gains the settings table', () => {
    const f = join(dir, 'v1.db')
    const db = new Database(f)
    db.exec(`
      CREATE TABLE boards(id TEXT PRIMARY KEY, title TEXT, created INT, updated INT);
      CREATE TABLE ops(board_id TEXT, seq INT, step INT, undone INT, json TEXT, PRIMARY KEY(board_id, seq));
      CREATE TABLE snapshots(board_id TEXT, seq INT, json TEXT);
      CREATE INDEX snapshots_board ON snapshots(board_id, seq);
      INSERT INTO boards VALUES('b1', 'Old board', 1, 2);
      INSERT INTO ops VALUES('b1', 0, 0, 0, '{"op":"problem","id":"P","text":"x","t":0}');
    `)
    db.pragma('user_version = 1')
    db.close()
    const s = new Store(f)
    expect(s.listBoards()).toEqual([{ id: 'b1', title: 'Old board', created: 1, updated: 2, theme: null }])
    expect(s.loadBoard('b1')).toHaveLength(1)
    s.setSetting('k', 'v')
    expect(s.getSetting('k')).toBe('v')
    s.close()
    expect(version(f)).toBe(SCHEMA_VERSION)
  })
  it('a file from a newer Flutter is not opened (nothing is changed in it)', () => {
    const f = join(dir, 'new.db')
    const db = new Database(f)
    db.pragma('user_version = 99')
    db.close()
    expect(() => new Store(f)).toThrow(/newer version of Flutter/)
    expect(version(f)).toBe(99)
  })
})

describe('Store themes (schema version 3)', () => {
  const version = (file: string): number => {
    const db = new Database(file, { readonly: true })
    try { return db.pragma('user_version', { simple: true }) as number } finally { db.close() }
  }
  it('a board has no theme until one is set; set, change and clear round-trip and persist', () => {
    const a = store.createBoard('A')
    expect(a.theme).toBeNull()
    store.setTheme(a.id, 'dark')
    expect(store.listBoards()[0].theme).toBe('dark')
    expect(store.openBoard(a.id).theme).toBe('dark')
    store.setTheme(a.id, 'light')
    expect(store.openBoard(a.id).theme).toBe('light')
    store.setTheme(a.id, 'dark')
    store.close()
    store = new Store(join(dir, 't.db'))
    expect(store.listBoards()[0].theme).toBe('dark')
    store.setTheme(a.id, null)
    expect(store.listBoards()[0].theme).toBeNull()
  })
  it('a theme is one board\'s: other boards keep theirs, and a change does not reorder the list', () => {
    const a = store.createBoard('A')
    const b = store.createBoard('B')
    store.setTheme(a.id, 'dark')
    expect(store.listBoards().map((x) => [x.id, x.theme])).toEqual(expect.arrayContaining([[a.id, 'dark'], [b.id, null]]))
    const before = store.listBoards().map((x) => [x.id, x.updated])
    store.setTheme(b.id, 'light')
    expect(store.listBoards().map((x) => [x.id, x.updated])).toEqual(before)
  })
  it('only light, dark or none are stored; an unknown board is refused', () => {
    const a = store.createBoard('A')
    expect(() => store.setTheme(a.id, 'sepia' as never)).toThrow(/theme/)
    expect(() => store.setTheme('nope', 'dark')).toThrow(/unknown board/)
  })
  it('a version 1 file opens at the current version with its boards and no theme', () => {
    const f = join(dir, 'v1.db')
    const db = new Database(f)
    db.exec(`
      CREATE TABLE boards(id TEXT PRIMARY KEY, title TEXT, created INT, updated INT);
      CREATE TABLE ops(board_id TEXT, seq INT, step INT, undone INT, json TEXT, PRIMARY KEY(board_id, seq));
      CREATE TABLE snapshots(board_id TEXT, seq INT, json TEXT);
      INSERT INTO boards VALUES('b1', 'Old', 1, 2);
    `)
    db.pragma('user_version = 1')
    db.close()
    const s = new Store(f)
    expect(s.listBoards()).toEqual([{ id: 'b1', title: 'Old', created: 1, updated: 2, theme: null }])
    s.setTheme('b1', 'dark')
    expect(s.openBoard('b1').theme).toBe('dark')
    s.close()
    expect(version(f)).toBe(SCHEMA_VERSION)
  })
  it('a version 2 file (settings, no theme) opens at the current version and keeps its settings and boards', () => {
    const f = join(dir, 'v2.db')
    const db = new Database(f)
    db.exec(`
      CREATE TABLE boards(id TEXT PRIMARY KEY, title TEXT, created INT, updated INT);
      CREATE TABLE ops(board_id TEXT, seq INT, step INT, undone INT, json TEXT, PRIMARY KEY(board_id, seq));
      CREATE TABLE snapshots(board_id TEXT, seq INT, json TEXT);
      CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO settings VALUES('model.coach', 'm');
      INSERT INTO boards VALUES('b2', 'Two', 3, 4);
    `)
    db.pragma('user_version = 2')
    db.close()
    const s = new Store(f)
    expect(s.getSetting('model.coach')).toBe('m')
    expect(s.listBoards()).toEqual([{ id: 'b2', title: 'Two', created: 3, updated: 4, theme: null }])
    s.close()
    expect(version(f)).toBe(SCHEMA_VERSION)
  })
})

describe('Store trash (schema version 4): a deleted board is kept 30 days', () => {
  const DAY = 86400000
  const version = (file: string): number => {
    const db = new Database(file, { readonly: true })
    try { return db.pragma('user_version', { simple: true }) as number } finally { db.close() }
  }
  it('delete a board asks first and moves it to a 30-day trash: off the list, kept with its ops, restorable', () => {
    const a = store.createBoard('A'), b = store.createBoard('B')
    store.appendOps(a.id, mk(3))
    const updated = store.listBoards().find((x) => x.id === a.id)!.updated
    store.trashBoard(a.id, 1_000)
    expect(store.listBoards().map((x) => x.id)).toEqual([b.id])
    expect(store.listTrash()).toEqual([{ id: a.id, title: 'A', created: a.created, updated, theme: null, deleted: 1_000 }])
    expect(store.loadBoard(a.id)).toHaveLength(3)
    store.restoreBoard(a.id)
    expect(store.listTrash()).toEqual([])
    expect(store.listBoards().map((x) => x.id).sort()).toEqual([a.id, b.id].sort())
    expect(store.listBoards().find((x) => x.id === a.id)!.updated).toBe(updated)
  })
  it('the trash empties itself of boards deleted over 30 days ago (on open), and only those', () => {
    const now = Date.now()
    const old = store.createBoard('old'), recent = store.createBoard('recent')
    store.appendOps(old.id, mk(250))
    store.appendOps(recent.id, mk(2))
    store.trashBoard(old.id, now - 31 * DAY)
    store.trashBoard(recent.id, now - 29 * DAY)
    store.close()
    store = new Store(join(dir, 't.db'))
    expect(store.listTrash().map((x) => x.id)).toEqual([recent.id])
    expect(store.loadBoard(old.id)).toEqual([])
    expect(store.snapshotSeqs(old.id)).toEqual([])
    expect(store.loadBoard(recent.id)).toHaveLength(2)
    expect(store.purgeTrash(now + 2 * DAY)).toBe(1)
    expect(store.listTrash()).toEqual([])
  })
  it('an unknown or live board cannot be restored; an unknown one cannot be trashed', () => {
    const a = store.createBoard('A')
    expect(() => store.restoreBoard(a.id)).toThrow(/not in the trash/)
    expect(() => store.trashBoard('nope')).toThrow(/unknown board/)
  })
  it('a version 3 file opens at 4 with its boards and themes, none in the trash', () => {
    const f = join(dir, 'v3.db')
    const db = new Database(f)
    db.exec(`
      CREATE TABLE boards(id TEXT PRIMARY KEY, title TEXT, created INT, updated INT, theme TEXT);
      CREATE TABLE ops(board_id TEXT, seq INT, step INT, undone INT, json TEXT, PRIMARY KEY(board_id, seq));
      CREATE TABLE snapshots(board_id TEXT, seq INT, json TEXT);
      CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO boards VALUES('b3', 'Three', 5, 6, 'dark');
    `)
    db.pragma('user_version = 3')
    db.close()
    const s = new Store(f)
    expect(s.listBoards()).toEqual([{ id: 'b3', title: 'Three', created: 5, updated: 6, theme: 'dark' }])
    expect(s.listTrash()).toEqual([])
    s.close()
    expect(version(f)).toBe(SCHEMA_VERSION)
  })
})

describe('Store drafts (schema version 5): what a board holds unplaced, kept across a quit', () => {
  it('a board keeps its drafts (JSON) until they are forgotten; a quit keeps them', () => {
    const a = store.createBoard('A'), b = store.createBoard('B')
    expect(store.listDrafts()).toEqual({})
    const updated = store.listBoards().find((x) => x.id === a.id)!.updated
    expect(store.setDrafts(a.id, '{"words":"hi"}')).toBe(true)
    expect(store.setDrafts(a.id, '{"words":"hello"}')).toBe(true)
    expect(store.setDrafts(b.id, '{"pen":[]}')).toBe(true)
    // not an edit: the list keeps its order
    expect(store.listBoards().find((x) => x.id === a.id)!.updated).toBe(updated)
    store.close()
    store = new Store(join(dir, 't.db'))
    expect(store.listDrafts()).toEqual({ [a.id]: '{"words":"hello"}', [b.id]: '{"pen":[]}' })
    store.setDrafts(b.id, null)
    expect(store.listDrafts()).toEqual({ [a.id]: '{"words":"hello"}' })
  })
  it('a board that is not stored keeps none; drafts go with a board removed for good; too large is refused', () => {
    expect(store.setDrafts('nope', '{}')).toBe(false)
    expect(store.listDrafts()).toEqual({})
    const a = store.createBoard('A')
    store.setDrafts(a.id, '{}')
    store.trashBoard(a.id)
    expect(Object.keys(store.listDrafts())).toEqual([a.id])
    store.deleteBoard(a.id)
    expect(store.listDrafts()).toEqual({})
    const b = store.createBoard('B')
    expect(() => store.setDrafts(b.id, 'x'.repeat(DRAFTS_MAX + 1))).toThrow(/too large/)
  })
  it('a version 4 file opens at 5 with its boards and no drafts', () => {
    const f = join(dir, 'v4.db')
    const db = new Database(f)
    db.exec(`
      CREATE TABLE boards(id TEXT PRIMARY KEY, title TEXT, created INT, updated INT, theme TEXT, deleted INT);
      CREATE TABLE ops(board_id TEXT, seq INT, step INT, undone INT, json TEXT, PRIMARY KEY(board_id, seq));
      CREATE TABLE snapshots(board_id TEXT, seq INT, json TEXT);
      CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO boards VALUES('b4', 'Four', 5, 6, NULL, NULL);
    `)
    db.pragma('user_version = 4')
    db.close()
    const s = new Store(f)
    expect(s.listBoards().map((x) => x.id)).toEqual(['b4'])
    expect(s.listDrafts()).toEqual({})
    expect(s.setDrafts('b4', '{"words":"w"}')).toBe(true)
    s.close()
    const db2 = new Database(f, { readonly: true })
    try { expect(db2.pragma('user_version', { simple: true })).toBe(5) } finally { db2.close() }
  })
})
