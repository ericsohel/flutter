/**
 * What a board holds unplaced, kept per board (Eric: Esc goes home, and nothing typed is ever lost): the Pen's words,
 * the code tucked under the Pen (its slot first, then its shelf) and the drafts tucked in the program column. The Pen
 * and the column hand theirs over when their board closes (`keepDrafts`) and take them back when it opens
 * (`keptDrafts`); each part is kept in memory for the app's life and stored with the board (`store.setDrafts`, schema
 * 5), so a quit keeps them too. The demo keeps none. While a board is open its Pen and column report what they hold
 * (`liveDrafts`), so a quit stores that as well.
 *
 * The same row keeps where the board's code lives when the person chose (model/program.ts `ProgramMode`: 'left' after
 * "move code to the left", 'board' after "back to the board"); 'auto', the rule, is kept as nothing. A row from an
 * earlier version has no `program`: the rule.
 */
import type { FlutterStoreApi } from '../../shared/api'
import type { EditorRun } from '../pen/runcode'
import type { ProgramMode } from '../model/program'

/** a tucked draft: its code, the card it edits, its last run */
export interface KeptDraft { src: string; editing: string | null; run: { src: string; r: EditorRun } | null }
export interface BoardDrafts {
  /** the Pen's words, as typed */
  words: string
  /** code tucked under the Pen: its slot's draft first, then the shelf (newest first) */
  pen: KeptDraft[]
  /** drafts tucked in the program column, newest first */
  column: KeptDraft[]
  /** where the board's code lives, when the person chose (absent: the rule) */
  program?: 'left' | 'board'
}
export type DraftPart = 'pen' | 'column'

const EMPTY: BoardDrafts = { words: '', pen: [], column: [] }
const SRC_MAX = 256 * 1024
const MAX_DRAFTS = 40

const mem = new Map<string, BoardDrafts>()
let store: Pick<FlutterStoreApi, 'listDrafts' | 'setDrafts'> | null = null
let loading: Promise<void> | null = null
/** what the mounted Pen and column hold now, by part (their board and drafts) */
const live = new Map<DraftPart, () => { board: string | null; drafts: Partial<BoardDrafts> } | null>()

const isRun = (r: unknown): r is { src: string; r: EditorRun } => {
  if (!r || typeof r !== 'object') return false
  const o = r as { src?: unknown; r?: { out?: unknown; checks?: unknown } }
  return typeof o.src === 'string' && !!o.r && typeof o.r === 'object' && typeof o.r.out === 'string' && Array.isArray(o.r.checks)
}
const draftOf = (d: unknown): KeptDraft | null => {
  if (!d || typeof d !== 'object') return null
  const o = d as Record<string, unknown>
  if (typeof o.src !== 'string' || !o.src.trim() || o.src.length > SRC_MAX) return null
  return { src: o.src, editing: typeof o.editing === 'string' ? o.editing : null, run: isRun(o.run) ? o.run : null }
}
/** a board's drafts as read back (stored JSON from any version): anything malformed is left out */
export function sanitizeDrafts(o: unknown): BoardDrafts {
  if (!o || typeof o !== 'object') return { ...EMPTY }
  const r = o as Record<string, unknown>
  const list = (l: unknown) => (Array.isArray(l) ? l.map(draftOf).filter((x): x is KeptDraft => !!x).slice(0, MAX_DRAFTS) : [])
  const d: BoardDrafts = { words: typeof r.words === 'string' && r.words.length <= SRC_MAX ? r.words : '', pen: list(r.pen), column: list(r.column) }
  if (r.program === 'left' || r.program === 'board') d.program = r.program
  return d
}
export const draftsEmpty = (d: BoardDrafts): boolean => !d.words.trim() && !d.pen.length && !d.column.length && !d.program

/** read every stored board's drafts once (the app's start); later calls wait for the same read */
export function loadDrafts(api: Pick<FlutterStoreApi, 'listDrafts' | 'setDrafts'>): Promise<void> {
  store = api
  loading ??= api.listDrafts().then(
    (all) => {
      for (const [id, json] of Object.entries(all)) {
        if (mem.has(id)) continue // kept in this session already: newer
        try {
          const d = sanitizeDrafts(JSON.parse(json))
          if (!draftsEmpty(d)) mem.set(id, d)
        } catch { /* a malformed row keeps nothing */ }
      }
    },
    (e) => { console.error('Flutter could not read the kept drafts:', e) }
  )
  return loading
}

/** board `id`'s kept drafts (empty when none) */
export function keptDrafts(id: string | null): BoardDrafts {
  const d = id ? mem.get(id) : undefined
  return d ? { words: d.words, pen: [...d.pen], column: [...d.column] } : { ...EMPTY, pen: [], column: [] }
}

/** where board `id`'s code lives: the person's choice, else the rule ('auto') */
export function programModeOf(id: string | null): ProgramMode {
  return (id && mem.get(id)?.program) || 'auto'
}

/** keep the person's choice for board `id` (in memory and in the store); 'auto' forgets it */
export function keepProgramMode(id: string | null, m: ProgramMode): void {
  keepDrafts(id, { program: m === 'auto' ? undefined : m })
}

/** keep `part` of board `id`'s drafts (the Pen's: words and pen; the column's: column), in memory and in the store */
export function keepDrafts(id: string | null, part: Partial<BoardDrafts>): void {
  if (!id) return
  const was = mem.get(id) ?? EMPTY
  const d = sanitizeDrafts({ ...was, ...part })
  if (draftsEmpty(d)) {
    if (!mem.has(id)) return
    mem.delete(id)
  } else mem.set(id, d)
  write(id)
}

/** the same JSON is not written twice in a row */
const written = new Map<string, string | null>()
function write(id: string): void {
  if (!store) return
  const d = mem.get(id)
  const json = d ? JSON.stringify(d) : null
  if (written.get(id) === json) return
  written.set(id, json)
  store.setDrafts(id, json).then((ok) => {
    // a board the store does not know yet: the next keep writes again
    if (!ok && written.get(id) === json) written.delete(id)
  }, (e) => {
    written.delete(id)
    console.error('Flutter could not keep the drafts:', e)
  })
}

/** the mounted Pen or column reports what it holds now (null: nothing of a board); returns the release */
export function liveDrafts(part: DraftPart, fn: () => { board: string | null; drafts: Partial<BoardDrafts> } | null): () => void {
  live.set(part, fn)
  return () => { if (live.get(part) === fn) live.delete(part) }
}

/** keep what the open board's Pen and column hold now (the app is quitting): resolves once the store has it */
export async function keepLiveDrafts(): Promise<void> {
  const ids = new Set<string>()
  for (const fn of live.values()) {
    const l = fn()
    if (!l?.board) continue
    keepDrafts(l.board, l.drafts)
    ids.add(l.board)
  }
  if (!store) return
  // the writes above went out in order; one more read of each id's write is not needed: wait for the store to answer
  await Promise.all([...ids].map((id) => {
    const d = mem.get(id)
    return store!.setDrafts(id, d ? JSON.stringify(d) : null).catch(() => false)
  }))
}

/** tests: forget everything */
export function resetDrafts(): void {
  mem.clear()
  written.clear()
  live.clear()
  store = null
  loading = null
}
