import Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import type { BoardMeta } from '../shared/api'
import { derive as defaultDerive } from '../shared/derive'
import type { BoardNode, BoardState, Op, StoredOp } from '../shared/types'

export type { BoardMeta }

/** A derived state is stored every this many ops. */
export const SNAPSHOT_EVERY = 200

type OpRow = { seq: number; step: number; undone: number; json: string }

/** Flags are stored in the `undone` column: 0 = live, 1 = undone, 2 = dead (dead implies undone). */
const flagsToInt = (f: { undone: boolean; dead: boolean }): number => (f.dead ? 2 : f.undone ? 1 : 0)

/** `BoardState.nodes` is a Map, so it is serialised as entries. */
export function serializeState(s: BoardState): string {
  return JSON.stringify({ ...s, nodes: [...s.nodes.entries()] })
}
export function parseState(json: string): BoardState {
  const o = JSON.parse(json) as Omit<BoardState, 'nodes'> & { nodes: [string, BoardNode][] }
  return { ...o, nodes: new Map(o.nodes) }
}

/**
 * The schema version (`PRAGMA user_version`) this app writes. Each step up is one migration, run in order in its own
 * transaction on open; a file at a higher version (a newer app) is not opened.
 *   1: boards, ops, snapshots (Plan 1)
 *   2: settings(key, value): per-role models (Plan 2)
 *   3: boards.theme, 'light' | 'dark' | null (null: follow the system) (Plan 3)
 *   4: boards.deleted, when the board went to the trash (null: not in it) (Plan 3 Task 7)
 *   5: drafts(board_id, json, updated): what the Pen and the program column hold unplaced on a board (its words, its
 *      tucked code), kept so Esc can leave a board and the drafts come back when it opens again, even after a quit
 */
export const SCHEMA_VERSION = 5
/** a board's kept drafts, as JSON, are at most this long (the renderer keeps less: each source is at most 256 KB) */
export { DRAFTS_MAX } from './validate'
import { DRAFTS_MAX } from './validate'
/** a board in the trash is removed for good this long after it was deleted (on the next open of the store) */
export const TRASH_DAYS = 30
const TRASH_MS = TRASH_DAYS * 86400000
const MIGRATIONS: Record<number, (db: Database.Database) => void> = {
  2: (db) => db.exec('CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)'),
  3: (db) => {
    // a file made by the first Plan 3 build may have the column already (a version that was never recorded)
    const has = (db.prepare('PRAGMA table_info(boards)').all() as Array<{ name: string }>).some((c) => c.name === 'theme')
    if (!has) db.exec('ALTER TABLE boards ADD COLUMN theme TEXT')
  },
  4: (db) => db.exec('ALTER TABLE boards ADD COLUMN deleted INT'),
  5: (db) => db.exec('CREATE TABLE IF NOT EXISTS drafts(board_id TEXT PRIMARY KEY, json TEXT NOT NULL, updated INT)')
}

export class Store {
  private db: Database.Database

  /** `derive` is injectable so tests can force snapshot failures. */
  constructor(file: string, private derive: (ops: Op[]) => BoardState = defaultDerive) {
    this.db = new Database(file)
    // a file from a newer app is left exactly as it is
    const v = this.db.pragma('user_version', { simple: true }) as number
    if (v > SCHEMA_VERSION) {
      this.db.close()
      throw new Error(`this database was made by a newer version of Flutter (schema ${v}; this app knows ${SCHEMA_VERSION})`)
    }
    this.db.pragma('journal_mode = WAL')
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS boards(id TEXT PRIMARY KEY, title TEXT, created INT, updated INT);
      CREATE TABLE IF NOT EXISTS ops(board_id TEXT, seq INT, step INT, undone INT, json TEXT, PRIMARY KEY(board_id, seq));
      CREATE TABLE IF NOT EXISTS snapshots(board_id TEXT, seq INT, json TEXT);
      CREATE INDEX IF NOT EXISTS snapshots_board ON snapshots(board_id, seq);
    `)
    // 0: a new file (or a Plan 1 file from before versions), whose version 1 tables were just made
    for (let to = Math.max(v, 1) + 1; to <= SCHEMA_VERSION; to++) {
      this.db.transaction(() => {
        MIGRATIONS[to](this.db)
        this.db.pragma(`user_version = ${to}`)
      })()
    }
    // the trash keeps a deleted board 30 days; after that it goes for good, on open
    try { this.purgeTrash() } catch (e) { console.error('the trash could not be emptied', e) }
  }

  /** a stored setting (Plan 2: `model.<role>`), or null */
  getSetting(key: string): string | null {
    const r = this.db.prepare('SELECT value FROM settings WHERE key=?').get(key) as { value: string } | undefined
    return r ? r.value : null
  }

  setSetting(key: string, value: string): void {
    this.db.prepare('INSERT INTO settings(key, value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, value)
  }

  close(): void { this.db.close() }

  /** every stored board's kept drafts (JSON, as the renderer gave them), by board; boards in the trash included */
  listDrafts(): Record<string, string> {
    const rows = this.db.prepare('SELECT d.board_id id, d.json json FROM drafts d JOIN boards b ON b.id = d.board_id').all() as Array<{ id: string; json: string }>
    return Object.fromEntries(rows.map((r) => [r.id, r.json]))
  }

  /** keep a board's drafts (`json`), or forget them (null). Not an edit: the list keeps its order. A board that is
   *  not stored (a new board with nothing written yet) keeps none: false */
  setDrafts(id: string, json: string | null): boolean {
    if (json === null) {
      this.db.prepare('DELETE FROM drafts WHERE board_id=?').run(id)
      return true
    }
    if (json.length > DRAFTS_MAX) throw new Error('invalid argument: drafts too large')
    if (!this.db.prepare('SELECT 1 FROM boards WHERE id=?').get(id)) return false
    this.db.prepare('INSERT INTO drafts(board_id, json, updated) VALUES(?,?,?) ON CONFLICT(board_id) DO UPDATE SET json=excluded.json, updated=excluded.updated').run(id, json, Date.now())
    return true
  }

  journalMode(): string { return String(this.db.pragma('journal_mode', { simple: true })) }

  /** the boards not in the trash, newest first */
  listBoards(): BoardMeta[] {
    return this.db.prepare('SELECT id, title, created, updated, theme FROM boards WHERE deleted IS NULL ORDER BY updated DESC, created DESC').all() as BoardMeta[]
  }

  /** the boards in the trash, the most recently deleted first, each with when it was deleted */
  listTrash(): Array<BoardMeta & { deleted: number }> {
    return this.db.prepare('SELECT id, title, created, updated, theme, deleted FROM boards WHERE deleted IS NOT NULL ORDER BY deleted DESC').all() as Array<BoardMeta & { deleted: number }>
  }

  /** delete a board the person's way: it moves to the trash (off the list, its ops kept) for TRASH_DAYS. Not an edit:
   *  `updated` is kept, so a restored board takes its old place in the list */
  trashBoard(id: string, now: number = Date.now()): void {
    if (this.db.prepare('UPDATE boards SET deleted=? WHERE id=?').run(now, id).changes === 0) throw new Error(`unknown board: ${id}`)
  }

  /** a board back from the trash, as it was */
  restoreBoard(id: string): void {
    if (this.db.prepare('UPDATE boards SET deleted=NULL WHERE id=? AND deleted IS NOT NULL').run(id).changes === 0) throw new Error(`not in the trash: ${id}`)
  }

  /** remove for good the boards deleted more than TRASH_DAYS before `now`; how many went */
  purgeTrash(now: number = Date.now()): number {
    const old = this.db.prepare('SELECT id FROM boards WHERE deleted IS NOT NULL AND deleted < ?').all(now - TRASH_MS) as Array<{ id: string }>
    for (const { id } of old) this.deleteBoard(id)
    return old.length
  }

  /** `id`: the id the renderer gave a new board. Creating a board that exists already changes nothing (a retried
   *  write whose answer was lost) and returns it as it is. */
  createBoard(title: string, id: string = randomUUID()): BoardMeta {
    const now = Date.now()
    this.db.prepare('INSERT INTO boards(id, title, created, updated) VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING').run(id, title, now, now)
    return this.db.prepare('SELECT id, title, created, updated, theme FROM boards WHERE id=?').get(id) as BoardMeta
  }

  /** the board's own theme: 'light', 'dark', or null to follow the system. Not an edit: the board keeps its place in the list. */
  setTheme(id: string, theme: 'light' | 'dark' | null): void {
    if (theme !== null && theme !== 'light' && theme !== 'dark') throw new Error(`invalid argument: theme must be 'light', 'dark' or null`)
    if (this.db.prepare('UPDATE boards SET theme=? WHERE id=?').run(theme, id).changes === 0) throw new Error(`unknown board: ${id}`)
  }

  renameBoard(id: string, title: string): void {
    this.db.prepare('UPDATE boards SET title=?, updated=? WHERE id=?').run(title, Date.now(), id)
  }

  /** remove a board and everything of it for good (the trash's end; the person deletes with trashBoard) */
  deleteBoard(id: string): void {
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM ops WHERE board_id=?').run(id)
      this.db.prepare('DELETE FROM snapshots WHERE board_id=?').run(id)
      this.db.prepare('DELETE FROM drafts WHERE board_id=?').run(id)
      this.db.prepare('DELETE FROM boards WHERE id=?').run(id)
    })()
  }

  /** Ops are committed first; a snapshot failure is logged and skipped, never rolled back into the ops. */
  appendOps(boardId: string, ops: StoredOp[]): void {
    if (!ops.length) return
    const crossed: number[] = []
    this.db.transaction(() => {
      if (!this.db.prepare('SELECT 1 FROM boards WHERE id=?').get(boardId)) throw new Error(`unknown board: ${boardId}`)
      const ins = this.db.prepare('INSERT INTO ops(board_id, seq, step, undone, json) VALUES(?,?,?,?,?)')
      let n = (this.db.prepare('SELECT COUNT(*) c FROM ops WHERE board_id=?').get(boardId) as { c: number }).c
      for (const s of ops) {
        ins.run(boardId, s.seq, s.step, flagsToInt(s), JSON.stringify(s.op))
        n += 1
        if (n % SNAPSHOT_EVERY === 0) crossed.push(s.seq)
      }
      this.touch(boardId)
    })()
    for (const seq of crossed) {
      try { this.writeSnapshot(boardId, seq) } catch (e) { console.error('snapshot skipped', boardId, seq, e) }
    }
  }

  /** Replaces the old `setUndone`: dead implies undone. Snapshots at or after the lowest flipped seq are dropped. */
  setFlags(boardId: string, seqs: number[], flags: { undone: boolean; dead: boolean }): void {
    if (!seqs.length) return
    const v = flagsToInt(flags)
    this.db.transaction(() => {
      const up = this.db.prepare('UPDATE ops SET undone=? WHERE board_id=? AND seq=?')
      for (const q of seqs) up.run(v, boardId, q)
      this.db.prepare('DELETE FROM snapshots WHERE board_id=? AND seq>=?').run(boardId, seqs.reduce((a, b) => (b < a ? b : a), Infinity))
      this.touch(boardId)
    })()
  }

  loadBoard(boardId: string): StoredOp[] {
    const rows = this.db.prepare('SELECT seq, step, undone, json FROM ops WHERE board_id=? ORDER BY seq').all(boardId) as OpRow[]
    return rows.map(rowToStored)
  }

  /** Everything a restore needs, read at one moment: the full op list, the latest valid snapshot and the title. */
  openBoard(boardId: string): { ops: StoredOp[]; snapshot: { seq: number; state: BoardState } | null; title: string; theme: 'light' | 'dark' | null } {
    return this.db.transaction(() => {
      const b = this.db.prepare('SELECT title, theme FROM boards WHERE id=?').get(boardId) as { title: string; theme: 'light' | 'dark' | null } | undefined
      if (!b) throw new Error(`unknown board: ${boardId}`)
      return { ops: this.loadBoard(boardId), snapshot: this.latestSnapshot(boardId), title: b.title, theme: b.theme }
    })()
  }

  /** Latest still-valid snapshot: the derived state of the live ops with seq <= `seq`. */
  latestSnapshot(boardId: string): { seq: number; state: BoardState } | null {
    const r = this.db.prepare('SELECT seq, json FROM snapshots WHERE board_id=? ORDER BY seq DESC LIMIT 1').get(boardId) as
      | { seq: number; json: string } | undefined
    return r ? { seq: r.seq, state: parseState(r.json) } : null
  }

  snapshotSeqs(boardId: string): number[] {
    return (this.db.prepare('SELECT seq FROM snapshots WHERE board_id=? ORDER BY seq').all(boardId) as { seq: number }[]).map((r) => r.seq)
  }

  private writeSnapshot(boardId: string, seq: number): void {
    const rows = this.db.prepare('SELECT seq, step, undone, json FROM ops WHERE board_id=? AND seq<=? AND undone=0 ORDER BY seq').all(boardId, seq) as OpRow[]
    const state = this.derive(rows.map((r) => JSON.parse(r.json) as Op))
    this.db.prepare('DELETE FROM snapshots WHERE board_id=? AND seq=?').run(boardId, seq)
    this.db.prepare('INSERT INTO snapshots(board_id, seq, json) VALUES(?,?,?)').run(boardId, seq, serializeState(state))
  }

  private touch(boardId: string): void {
    this.db.prepare('UPDATE boards SET updated=? WHERE id=?').run(Date.now(), boardId)
  }
}

function rowToStored(r: OpRow): StoredOp {
  return { seq: r.seq, step: r.step, undone: r.undone >= 1, dead: r.undone === 2, op: JSON.parse(r.json) as Op }
}
