/** Recordings (Plan 3 Task 7): a board exported as `{title, ops}` in the tests/fixtures/run-*.json format, without
 *  undone ops; a recording read back is checked before it is played. */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { checkRecording, exportRefusal, recordingOf, recordingName } from '../../src/shared/recording'
import type { Op, StoredOp } from '../../src/shared/types'

const fixture = (n: string): { title: string; ops: Op[] } =>
  JSON.parse(readFileSync(path.join(__dirname, '../fixtures', `${n}.json`), 'utf8'))
const stored = (ops: Op[], at = 1_700_000_000_000): StoredOp[] =>
  ops.map((op, i) => ({ seq: i, step: i, undone: false, dead: false, op: { ...op, t: op.t + at } as Op }))

describe('recordingOf', () => {
  it('is the fixtures\' format: {title, ops}, times from 0', () => {
    const fx = fixture('run-8')
    const r = recordingOf(fx.title, stored(fx.ops))
    expect(Object.keys(r)).toEqual(['title', 'ops'])
    expect(r).toEqual(fx)
  })

  it('leaves out undone and dead ops', () => {
    const ops: Op[] = [
      { t: 10, op: 'problem', text: 'p' },
      { t: 20, op: 'idea', id: 'i1', on: 'P', kind: 'example', text: 'kept' },
      { t: 30, op: 'idea', id: 'i2', on: 'P', kind: 'example', text: 'undone' },
      { t: 40, op: 'idea', id: 'i3', on: 'P', kind: 'example', text: 'dead' }
    ]
    const s = stored(ops, 0)
    s[2].undone = true
    s[3].undone = true
    s[3].dead = true
    const r = recordingOf('p', s)
    expect(r.ops.map((o) => (o as { text?: string }).text)).toEqual(['p', 'kept'])
    expect(r.ops.map((o) => o.t)).toEqual([0, 10])
  })

  it('an empty board is an empty recording', () => {
    expect(recordingOf('', [])).toEqual({ title: '', ops: [] })
  })

  it('names the file after the title', () => {
    expect(recordingName('How do I tell if a linked list has a cycle using O(1) memory?')).toBe('How do I tell if a linked list has a cycle using O(1) memory.json')
    expect(recordingName('a/b:c*d?')).toBe('a b c d.json')
    expect(recordingName('   ')).toBe('Flutter recording.json')
    expect(recordingName('x'.repeat(200)).length).toBeLessThanOrEqual(85)
  })
})

describe('checkRecording', () => {
  it('takes every fixture and the bundled demo', () => {
    for (let i = 1; i <= 8; i++) {
      const fx = fixture('run-' + i)
      expect(checkRecording(fx)).toEqual(fx)
    }
    const demo = JSON.parse(readFileSync(path.join(__dirname, '../../resources/demos/two-sum.json'), 'utf8'))
    expect(checkRecording(demo).ops.length).toBe(demo.ops.length)
  })

  it('a missing title is the problem\'s', () => {
    expect(checkRecording({ ops: [{ t: 0, op: 'problem', text: 'Why  is\nthe sky blue?' }] }).title).toBe('Why is the sky blue?')
  })

  it('rejects what is not a recording', () => {
    const bad: unknown[] = [
      null, 5, 'x', [], {}, { title: 3, ops: [] }, { title: 't', ops: {} },
      { title: 't', ops: [null] }, { title: 't', ops: [{ op: 'problem', text: 'p' }] },
      { title: 't', ops: [{ t: 'x', op: 'problem', text: 'p' }] },
      { title: 't', ops: [{ t: 0, op: 3 }] },
      { title: 't', ops: [{ t: 0, op: 'problem' }] },
      { title: 't', ops: [{ t: 0, op: 'question', id: 'q1', text: 'q' }] },
      { title: 't', ops: [{ t: 0, op: 'idea', id: 'i1', on: 'P', text: 'i' }] },
      { title: 't', ops: [{ t: Infinity, op: 'phase', p: 'x' }] },
      { title: 't', ops: [] }
    ]
    for (const b of bad) expect(() => checkRecording(b), JSON.stringify(b)).toThrow(/recording/)
  })

  it('rejects a recording over 20 000 ops', () => {
    const ops = Array.from({ length: 20001 }, (_, i) => ({ t: i, op: 'phase', p: 'gathering' }))
    expect(() => checkRecording({ title: 't', ops })).toThrow(/recording/)
  })
})

describe('exportRefusal (final review: an export over the limits says so)', () => {
  it('says why a board is too long or too large, and nothing for a usual one', () => {
    const op = (i: number) => ({ t: i, op: 'phase', p: 'gathering' }) as unknown as Op
    expect(exportRefusal({ title: 't', ops: [op(0)] })).toBeNull()
    expect(exportRefusal({ title: 't', ops: Array.from({ length: 20001 }, (_, i) => op(i)) })).toMatch(/too long to export as a recording \(20001 steps; a recording holds at most 20000\)/)
    const big = 'x'.repeat(1024 * 1024)
    const ops = Array.from({ length: 21 }, (_, i) => ({ t: i, op: 'problem', text: big }) as unknown as Op)
    expect(exportRefusal({ title: 't', ops })).toMatch(/too large to export as a recording \(over 20 MB\)/)
  })
})
