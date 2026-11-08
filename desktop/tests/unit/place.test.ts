import { describe, it, expect } from 'vitest'
import { place, nextId, type PlaceSession } from '../../src/renderer/pen/place'
import { derive } from '../../src/shared/derive'
import type { Op } from '../../src/shared/types'

function fake(ops: Op[] = []) {
  const s = {
    ops: [...ops] as Op[],
    steps: [] as number[], // the op count at each beginStep
    get state() { return derive(this.ops) },
    beginStep() { this.steps.push(this.ops.length) },
    apply(o: Op) { this.ops.push(o) }
  }
  return s satisfies PlaceSession
}
const added = (s: ReturnType<typeof fake>, from: number) => s.ops.slice(from).map(({ t: _t, ...o }) => o)
const base: Op[] = [{ t: 0, op: 'problem', text: 'Two sum' }]

describe('place', () => {
  it('the first line is the problem, untidied, as one step', () => {
    const s = fake()
    const r = place(s, 'two sum: find i, j with a[i]+a[j]=t', 'observation', 'P')
    expect(added(s, 0)).toEqual([{ op: 'problem', text: 'two sum: find i, j with a[i]+a[j]=t' }])
    expect(s.steps).toEqual([0])
    expect(r.target).toBe('P')
  })

  it('restate rewrites the problem', () => {
    const s = fake(base)
    place(s, 'find two numbers adding to t', 'restate', 'P')
    expect(s.state.nodes.get('P')!.text).toBe('Find two numbers adding to t')
  })

  it('a question is tidied, hangs on the target and becomes the target', () => {
    const s = fake(base)
    const r = place(s, 'what am i asked?', 'question', 'P')
    expect(added(s, 1)).toEqual([{ op: 'question', id: 'u1', parent: 'P', text: 'What am I asked?' }])
    expect(r).toMatchObject({ target: 'u1', id: 'u1' })
    expect(s.steps).toEqual([1])
  })

  it('claim: closes the target question; the target moves to its parent', () => {
    const s = fake([...base, { t: 1, op: 'question', id: 'u1', parent: 'P', text: 'q?' }])
    const r = place(s, 'claim: use a map', 'claim', 'u1')
    expect(added(s, 2)).toEqual([{ op: 'close', id: 'u1', claim: 'use a map' }])
    expect(r.target).toBe('P')
  })

  it('a claim on the problem becomes an answer card (trial 4)', () => {
    const s = fake(base)
    place(s, 'answer: use a hash map', 'claim', 'P')
    expect(added(s, 1)).toEqual([{ op: 'idea', id: 'u1', on: 'P', kind: 'answer', text: 'use a hash map', fig: null }])
  })

  it('an example with an array gets its figure', () => {
    const s = fake(base)
    place(s, 'nums = [2,7,11,15], target = 9 → [0,1]', 'example', 'P')
    const o = s.ops[1] as Extract<Op, { op: 'idea' }>
    expect(o.kind).toBe('example')
    expect(o.fig?.els.some((e) => e.t === 'rect')).toBe(true)
    expect(o.fig?.els.some((e) => e.t === 'path')).toBe(true) // the arc over the answer pair
  })

  it('code is kept as written', () => {
    const s = fake(base)
    place(s, 'def f(a):\n    return a', 'attempt', 'P')
    expect((s.ops[1] as Extract<Op, { op: 'idea' }>).text).toBe('def f(a):\n    return a')
  })

  it('an attempt replacing a red-penned attempt corrects it and strikes it', () => {
    const s = fake([
      ...base,
      { t: 1, op: 'idea', id: 'u1', on: 'P', kind: 'attempt', text: 'def f(): pass' },
      { t: 2, op: 'redpen', id: 'u1', line: '1', text: 'wrong' }
    ])
    place(s, 'def f(): return 1', 'attempt', 'P')
    expect(added(s, 3)).toEqual([
      { op: 'idea', id: 'u2', on: 'P', kind: 'attempt', text: 'def f(): return 1', fig: null },
      { op: 'rel', a: 'u2', b: 'u1', t2: 'corrects' },
      { op: 'strike', id: 'u1' }
    ])
    expect(s.steps).toEqual([3])
  })

  it('a counter refutes the latest conjecture or attempt on that question', () => {
    const s = fake([
      ...base,
      { t: 1, op: 'idea', id: 'u1', on: 'P', kind: 'conjecture', text: 'maybe a' },
      { t: 2, op: 'idea', id: 'u2', on: 'P', kind: 'attempt', text: 'try b' },
      { t: 3, op: 'idea', id: 'u3', on: 'P', kind: 'observation', text: 'c' }
    ])
    place(s, 'but that fails for [3,3]', 'counter', 'P')
    expect(added(s, 4).at(-1)).toEqual({ op: 'rel', a: 'u4', b: 'u2', t2: 'refutes' })
    expect(s.state.nodes.get('u2')!.refuted).toBe(true)
  })

  it('a line on P moves to the matching open question (localPlace) and says where it came from', () => {
    const s = fake([...base, { t: 1, op: 'question', id: 'u1', parent: 'P', text: 'How do I keep the original indices while sorting?' }])
    const r = place(s, 'store the original indices first', 'observation', 'P')
    expect((s.ops[2] as Extract<Op, { op: 'idea' }>).on).toBe('u1')
    expect(r).toMatchObject({ id: 'u2', target: 'P', movedFrom: 'P' })
  })

  it('a question written while on an idea hangs from that idea\'s question', () => {
    const s = fake([...base, { t: 1, op: 'question', id: 'u1', parent: 'P', text: 'q?' }, { t: 2, op: 'idea', id: 'u2', on: 'u1', kind: 'observation', text: 'x' }])
    place(s, 'why?', 'question', 'u2')
    expect((s.ops[3] as Extract<Op, { op: 'question' }>).parent).toBe('u1')
  })

  it('a diagram draws an array locally, and never crashes without one', () => {
    const s = fake(base)
    place(s, 'draw [3,2,4]', 'diagram', 'P')
    expect((s.ops[1] as Extract<Op, { op: 'idea' }>).fig?.caption).toBe('[3,2,4]')
    place(s, 'draw the idea', 'diagram', 'P')
    expect((s.ops[2] as Extract<Op, { op: 'idea' }>).fig).toBeNull()
  })

  it('a missing target falls back to the problem; empty lines place nothing', () => {
    const s = fake(base)
    place(s, 'an observation', 'observation', 'gone')
    expect((s.ops[1] as Extract<Op, { op: 'idea' }>).on).toBe('P')
    const n = s.ops.length
    place(s, '   ', 'observation', 'P')
    expect(s.ops.length).toBe(n)
  })

  it('ids never reuse a live id', () => {
    expect(nextId(derive([...base, { t: 1, op: 'question', id: 'u7', parent: 'P', text: 'q' }]))).toBe('u8')
    expect(nextId(derive(base))).toBe('u1')
  })
})

describe('place: growFrom, forced problem, corrections', () => {
  const withCounter = (tc: number): Op[] => [...base, { t: tc, op: 'idea', id: 'u1', on: 'P', kind: 'counter', text: 'but [3,3] fails' }]

  it('a question asked within 2 minutes of a counter on the same question hangs from that counter, in the same step', () => {
    const s = fake(withCounter(1000))
    place(s, 'why does it fail?', 'question', 'P', 1000 + 60000)
    expect(added(s, 2)).toEqual([
      { op: 'question', id: 'u2', parent: 'P', text: 'Why does it fail?' },
      { op: 'from', q: 'u2', from: 'u1' }
    ])
    expect(s.steps).toEqual([2])
    expect(s.state.nodes.get('u2')!.from).toBe('u1')
  })

  it('later than 2 minutes, the question hangs on its question as usual', () => {
    const s = fake(withCounter(1000))
    place(s, 'why does it fail?', 'question', 'P', 1000 + 120001)
    expect(added(s, 2)).toEqual([{ op: 'question', id: 'u2', parent: 'P', text: 'Why does it fail?' }])
  })

  it('a forced problem kind is never tidied', () => {
    const s = fake(base)
    place(s, 'two  sum ,  again', 'problem', 'P')
    expect(s.state.nodes.get('P')!.text).toBe('two  sum ,  again')
  })

  it('an attempt moved by localPlace that corrects a red-penned one is not offered back', () => {
    const s = fake([
      ...base,
      { t: 1, op: 'question', id: 'u1', parent: 'P', text: 'How do I loop over the array pairs?' },
      { t: 2, op: 'idea', id: 'u2', on: 'u1', kind: 'attempt', text: 'loop over pairs badly' },
      { t: 3, op: 'redpen', id: 'u2', line: '1', text: 'wrong' }
    ])
    const r = place(s, 'loop over the array pairs, i < j', 'attempt', 'P')
    expect((s.ops[4] as Extract<Op, { op: 'idea' }>).on).toBe('u1')
    expect(s.state.nodes.get('u2')!.struck).toBe(true)
    expect(r.movedFrom).toBeUndefined()
  })
})
