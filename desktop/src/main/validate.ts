import type { StoredOp } from '../shared/types'

const bad = (m: string): never => { throw new Error(`invalid argument: ${m}`) }

export function checkId(id: unknown): string {
  if (typeof id !== 'string' || id.length === 0) bad('board id must be a non-empty string')
  return id as string
}
export function checkTitle(t: unknown): string {
  if (typeof t !== 'string') bad('title must be a string')
  if ((t as string).length > 500) bad('title must be 500 characters or fewer')
  return t as string
}
export function checkTheme(t: unknown): 'light' | 'dark' | null {
  if (t !== null && t !== 'light' && t !== 'dark') bad("theme must be 'light', 'dark' or null")
  return t as 'light' | 'dark' | null
}
export function checkSeqs(s: unknown): number[] {
  if (!Array.isArray(s) || !s.every((x) => Number.isInteger(x))) bad('seqs must be an array of integers')
  return s as number[]
}
export function checkFlags(f: unknown): { undone: boolean; dead: boolean } {
  const o = f as { undone?: unknown; dead?: unknown } | null
  if (!o || typeof o !== 'object' || typeof o.undone !== 'boolean' || typeof o.dead !== 'boolean') bad('flags must be {undone:boolean, dead:boolean}')
  return o as { undone: boolean; dead: boolean }
}
export function checkOps(ops: unknown): StoredOp[] {
  if (!Array.isArray(ops)) bad('ops must be an array')
  for (const s of ops as unknown[]) {
    const o = s as Partial<StoredOp> | null
    if (!o || typeof o !== 'object' || !Number.isInteger(o.seq) || !Number.isInteger(o.step) ||
        typeof o.undone !== 'boolean' || typeof o.dead !== 'boolean' ||
        !o.op || typeof o.op !== 'object' || typeof (o.op as { op?: unknown }).op !== 'string') bad('malformed stored op')
  }
  return ops as StoredOp[]
}

const RECOVERY_MAX = 10 * 1024 * 1024
/** a recovery payload: `{ writes: unknown[], error?: string }`, at most 10 MB as JSON */
export function checkRecovery(d: unknown): { writes: unknown[]; error?: string } {
  const o = d as { writes?: unknown; error?: unknown } | null
  if (!o || typeof o !== 'object' || !Array.isArray(o.writes) || (o.error !== undefined && typeof o.error !== 'string')) bad('recovery must be {writes: array, error?: string}')
  if (JSON.stringify(o).length > RECOVERY_MAX) bad('recovery payload too large')
  return o as { writes: unknown[]; error?: string }
}

/** a Brain call's id: the caller's name for it (it names the call's deltas) */
export function checkCallId(id: unknown): string {
  if (typeof id !== 'string' || id.length === 0 || id.length > 200) bad('call id must be a string of 1 to 200 characters')
  return id as string
}
const PROMPT_MAX = 1024 * 1024
export function checkPrompt(p: unknown): string {
  if (typeof p !== 'string' || p.trim().length === 0) bad('prompt must be a non-empty string')
  if ((p as string).length > PROMPT_MAX) bad('prompt too large')
  return p as string
}
export function checkAskOpts(o: unknown): { board: string; step: number; stream?: boolean } {
  const x = o as { board?: unknown; step?: unknown; stream?: unknown } | null
  if (!x || typeof x !== 'object' || typeof x.board !== 'string' || x.board.length === 0 || !Number.isInteger(x.step) ||
      (x.stream !== undefined && typeof x.stream !== 'boolean')) bad('ask opts must be {board: string, step: integer, stream?: boolean}')
  return { board: x!.board as string, step: x!.step as number, ...(x!.stream !== undefined ? { stream: x!.stream as boolean } : {}) }
}
export function checkCancel(m: unknown): { board: string; step?: number; id?: string } {
  const x = m as { board?: unknown; step?: unknown; id?: unknown } | null
  if (!x || typeof x !== 'object' || typeof x.board !== 'string' || x.board.length === 0 ||
      (x.step !== undefined && !Number.isInteger(x.step)) || (x.id !== undefined && typeof x.id !== 'string')) {
    bad('cancel must be {board: string, step?: integer, id?: string}')
  }
  return {
    board: x!.board as string,
    ...(x!.step !== undefined ? { step: x!.step as number } : {}),
    ...(x!.id !== undefined ? { id: x!.id as string } : {})
  }
}

/** a code run's card id (the renderer's name for the card) */
export function checkCardId(id: unknown): string {
  if (typeof id !== 'string' || id.length === 0 || id.length > 200) bad('card id must be a string of 1 to 200 characters')
  return id as string
}
export function checkLang(l: unknown): 'py' | 'js' {
  if (l !== 'py' && l !== 'js') bad("lang must be 'py' or 'js'")
  return l as 'py' | 'js'
}
const SRC_MAX = 256 * 1024
/** a code card's source: a string of at most 256 KB */
export function checkSrc(s: unknown): string {
  if (typeof s !== 'string' || s.length > SRC_MAX) bad('source must be a string of at most 256 KB')
  return s as string
}

/** a board's kept drafts, as JSON, are at most this long (the store refuses longer; the renderer keeps less: each
 *  source is at most 256 KB) */
export const DRAFTS_MAX = 4 * 1024 * 1024

/** a board's kept drafts: their JSON (an object), or null to forget them */
export function checkDrafts(j: unknown): string | null {
  if (j === null) return null
  if (typeof j !== 'string' || j.length > DRAFTS_MAX) bad('drafts must be a JSON string of at most 4 MB, or null')
  let o: unknown
  try { o = JSON.parse(j as string) } catch { bad('drafts must be JSON') }
  if (!o || typeof o !== 'object' || Array.isArray(o)) bad('drafts must be a JSON object')
  return j as string
}
