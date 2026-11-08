import { describe, it, expect } from 'vitest'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeRecovery } from '../../src/main/recovery'
import { checkRecovery } from '../../src/main/validate'

describe('recovery file', () => {
  it('writes the failed writes as JSON under recovery/<board>-<time>.json, with a safe file name', () => {
    const dir = mkdtempSync(join(tmpdir(), 'flutter-rec-'))
    try {
      const p = writeRecovery(dir, '../evil/b1', { writes: [{ kind: 'append', ops: [{ seq: 1 }] }], error: 'invalid argument' }, 1234)
      expect(p.startsWith(join(dir, 'recovery'))).toBe(true)
      const files = readdirSync(join(dir, 'recovery'))
      expect(files).toEqual(['___evil_b1-1234.json'])
      const j = JSON.parse(readFileSync(p, 'utf8'))
      expect(j.board).toBe('../evil/b1')
      expect(j.writes[0].ops[0].seq).toBe(1)
      // a second one in the same ms does not overwrite
      const p2 = writeRecovery(dir, 'b1', { writes: [] }, 1234)
      const p3 = writeRecovery(dir, 'b1', { writes: [] }, 1234)
      expect(p2).not.toBe(p3)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })
  it('validates the payload', () => {
    expect(checkRecovery({ writes: [] })).toBeTruthy()
    for (const bad of [null, 'x', {}, { writes: 'x' }, { writes: [], error: 5 }]) expect(() => checkRecovery(bad)).toThrow(/recovery/)
    expect(() => checkRecovery({ writes: ['x'.repeat(11 * 1024 * 1024)] })).toThrow(/large/)
  })
})
