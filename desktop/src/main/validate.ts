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
