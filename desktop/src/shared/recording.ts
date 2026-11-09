/**
 * Recordings (Plan 3 Task 7): a board as `{title, ops}`, the format of tests/fixtures/run-*.json and the bundled demo.
 * Export keeps the board's live ops only (no undone or dead op: a recording is what the board shows, played back the
 * way it was made), with times from 0. A recording read from a file is checked before it is played; the player and
 * derive take care of the rest (an op naming a card that is not there changes nothing).
 */
import type { Op, StoredOp } from './types'

export interface Recording { title: string; ops: Op[] }

/** the most ops a recording may hold (the fixtures have under 100; a long session a few thousand) */
export const RECORDING_MAX_OPS = 20000
/** the largest recording file read (bytes) */
export const RECORDING_MAX_BYTES = 20 * 1024 * 1024

/** the board's live ops as a recording: undone and dead ops left out, times from the first op's */
export function recordingOf(title: string, ops: readonly StoredOp[]): Recording {
  const live = ops.filter((o) => !o.undone && !o.dead).map((o) => o.op)
  const t0 = live.length ? Math.min(...live.map((o) => o.t)) : 0
  return { title, ops: live.map((o) => ({ ...o, t: o.t - t0 })) }
}

/** why a recording cannot be exported (it would be refused when opened again), or null: at most RECORDING_MAX_OPS
 *  ops and RECORDING_MAX_BYTES as a file */
export function exportRefusal(rec: Recording): string | null {
  if (rec.ops.length > RECORDING_MAX_OPS)
    return `This board is too long to export as a recording (${rec.ops.length} steps; a recording holds at most ${RECORDING_MAX_OPS}).`
  const bytes = new TextEncoder().encode(JSON.stringify({ title: rec.title, ops: rec.ops })).length
  if (bytes > RECORDING_MAX_BYTES) return 'This board is too large to export as a recording (over 20 MB).'
  return null
}

/** a file name for a recording: its title, without the characters a file name cannot hold, at most 80 characters */
export function recordingName(title: string): string {
  const t = Array.from(title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 80).join('').trim()
  return (t || 'Flutter recording') + '.json'
}

const bad = (m: string): never => { throw new Error(`not a Flutter recording: ${m}`) }
const str = (v: unknown): boolean => typeof v === 'string'

/** the fields the player and the Pen read from an op it types */
function checkOp(o: unknown, i: number): Op {
  const x = o as Record<string, unknown> | null
  if (!x || typeof x !== 'object' || Array.isArray(x)) return bad(`op ${i} is not an object`)
  if (typeof x.op !== 'string' || !x.op) return bad(`op ${i} has no name`)
  if (typeof x.t !== 'number' || !Number.isFinite(x.t)) return bad(`op ${i} has no time`)
  const need = (...ks: string[]) => { for (const k of ks) if (!str(x[k])) bad(`op ${i} (${x.op}) has no ${k}`) }
  if (x.op === 'problem' || x.op === 'restate') need('text')
  else if (x.op === 'question') need('id', 'parent', 'text')
  else if (x.op === 'idea') need('id', 'on', 'kind', 'text')
  return x as unknown as Op
}

/** a recording from a file (already parsed): `{title?, ops}` with at least one op; a missing title is the problem's */
export function checkRecording(d: unknown): Recording {
  const x = d as { title?: unknown; ops?: unknown } | null
  if (!x || typeof x !== 'object' || Array.isArray(x)) return bad('not an object')
  if (!Array.isArray(x.ops)) return bad('no ops')
  if (!x.ops.length) return bad('no ops')
  if (x.ops.length > RECORDING_MAX_OPS) return bad(`more than ${RECORDING_MAX_OPS} ops`)
  if (x.title !== undefined && !str(x.title)) return bad('the title is not text')
  const ops = x.ops.map(checkOp)
  const problem = ops.find((o) => o.op === 'problem') as { text: string } | undefined
  const title = (x.title as string | undefined) ?? (problem ? problem.text.replace(/\s+/g, ' ').trim() : '')
  return { title, ops }
}
