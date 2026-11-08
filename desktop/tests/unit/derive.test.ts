import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { derive } from '../../src/renderer/model/derive'
import type { Op } from '../../src/shared/types'

const names = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `run-${n}`).concat('flt')
const load = (n: string): Op[] =>
  JSON.parse(readFileSync(join(__dirname, '../fixtures', `${n}.json`), 'utf8')).ops

describe('derive', () => {
  it('empty log gives an empty board in the gathering phase', () => {
    const s = derive([])
    expect(s.nodes.size).toBe(0)
    expect(s.phase).toBe('gathering')
  })

  for (const n of names) {
    it(`${n}: counts match`, () => {
      const ops = load(n)
      const s = derive(ops)
      const made = ops.filter((o) => o.op === 'question' || o.op === 'idea').length
      expect(s.nodes.size).toBe(1 + made)
      const closed = new Set(ops.filter((o) => o.op === 'close').map((o) => (o as { id: string }).id))
      expect([...s.nodes.values()].filter((x) => x.open === false).length).toBe(closed.size)
    })
  }

  it('run-3: refuted ideas are marked', () => {
    const ops = load('run-3')
    const s = derive(ops)
    const targets = ops.filter((o) => o.op === 'rel' && o.t2 === 'refutes').map((o) => (o as { b: string }).b)
    const ideas = targets.filter((id) => s.nodes.get(id)?.type === 'i')
    expect(ideas.length).toBeGreaterThan(0)
    for (const id of ideas) expect(s.nodes.get(id)!.refuted).toBe(true)
  })

  it('a corrects link gives its target the quiet corrected mark, not refuted (run-1 is the one fixture that has one)', () => {
    const ops = load('run-1')
    const s = derive(ops)
    const targets = ops.filter((o) => o.op === 'rel' && o.t2 === 'corrects').map((o) => (o as { b: string }).b)
    expect(targets.length).toBe(1)
    for (const id of targets) expect(s.nodes.get(id)!.corrected).toBe(true)
    const t = derive([
      { t: 0, op: 'problem', text: 'p' },
      { t: 1, op: 'idea', id: 'i1', on: 'P', kind: 'conjecture', text: 'a' },
      { t: 2, op: 'idea', id: 'i2', on: 'P', kind: 'conjecture', text: 'b' },
      { t: 3, op: 'rel', a: 'i2', b: 'i1', t2: 'corrects' }
    ])
    expect(t.nodes.get('i1')).toMatchObject({ corrected: true })
    expect(t.nodes.get('i1')!.refuted).toBeUndefined()
    expect(t.nodes.get('i1')!.struck).toBeUndefined()
  })

  it('close folds descendant ideas out of sight', () => {
    const s = derive([
      { t: 0, op: 'problem', text: 'p' },
      { t: 1, op: 'question', id: 'q1', parent: 'P', text: 'q?' },
      { t: 2, op: 'idea', id: 'i1', on: 'q1', kind: 'observation', text: 'a' },
      { t: 3, op: 'idea', id: 'i2', on: 'q1', kind: 'example', text: 'b' },
      { t: 4, op: 'close', id: 'q1', claim: 'done' },
    ])
    expect(s.nodes.get('q1')).toMatchObject({ open: false, claim: 'done', folded: ['i1', 'i2'] })
    expect(s.nodes.get('i1')!.vis).toBe(false)
    expect(s.nodes.get('i2')!.vis).toBe(false)
    expect(s.nodes.get('q1')!.vis).toBe(true)
  })

  it('creates serves/sub links and parent P', () => {
    const s = derive([
      { t: 0, op: 'problem', text: 'p' },
      { t: 1, op: 'idea', id: 'i0', on: 'P', kind: 'observation', text: 'x' },
      { t: 2, op: 'question', id: 'q1', parent: 'P', text: 'q?' },
    ])
    expect(s.nodes.get('i0')!.parent).toBe('P')
    expect(s.links).toContainEqual({ a: 'i0', b: 'P', t: 'serves' })
    expect(s.links).toContainEqual({ a: 'q1', b: 'P', t: 'sub' })
  })

  it('a code attempt keeps its source', () => {
    const text = 'def f(x):\n    return x'
    const s = derive([
      { t: 0, op: 'problem', text: 'p' },
      { t: 1, op: 'idea', id: 'i1', on: 'P', kind: 'attempt', text },
    ])
    expect(s.nodes.get('i1')!.src).toBe(text)
  })

  it('skips missing ids and unknown ops without throwing', () => {
    const ops = [
      { t: 0, op: 'strike', id: 'nope' },
      { t: 1, op: 'bogus' },
      { t: 2, op: 'problem', text: 'p' },
      { t: 3, op: 'rel', a: 'x', b: 'P', t2: 'uses' },
      { t: 4, op: 'close', id: 'zz', claim: 'c' },
    ] as unknown as Op[]
    expect(() => derive(ops)).not.toThrow()
    expect(derive(ops).nodes.size).toBe(1)
  })

  it('is pure', () => {
    const ops = load('run-1')
    const copy = JSON.stringify(ops)
    derive(ops)
    expect(JSON.stringify(ops)).toBe(copy)
  })
})
