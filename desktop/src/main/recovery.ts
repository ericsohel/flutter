/**
 * Recovery files: writes the store rejected for good (a validation error, an unknown board) are kept as JSON under
 * `<userData>/recovery/<board>-<time>.json`, so a failed save never drops work silently.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export function writeRecovery(userData: string, boardId: string, data: { writes: unknown[]; error?: string }, now = Date.now()): string {
  const dir = join(userData, 'recovery')
  mkdirSync(dir, { recursive: true })
  const safe = boardId.replace(/[^\w-]/g, '_').slice(0, 80) || 'board'
  const body = JSON.stringify({ board: boardId, at: now, ...data }, null, 1)
  for (let i = 0; ; i++) {
    const p = join(dir, `${safe}-${now}${i ? '-' + i : ''}.json`)
    try {
      writeFileSync(p, body, { flag: 'wx' }) // never overwrite an earlier recovery file
      return p
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST' || i > 1000) throw e
    }
  }
}
