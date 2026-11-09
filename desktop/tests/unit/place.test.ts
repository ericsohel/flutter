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

  it('an example carries no figure of its own (its picture is a card the Visualizer proposes); a "draw …" gets the board\'s own figure', () => {
    const s = fake(base)
    place(s, 'nums = [2,7,11,15], target = 9 → [0,1]', 'example', 'P')
    const o = s.ops[1] as Extract<Op, { op: 'idea' }>
    expect(o.kind).toBe('example')
    expect(o.fig).toBeNull()
    place(s, 'draw [2, 7, 11, 15] → [0, 1] with target 9', 'diagram', 'P')
    const d = s.ops[s.ops.length - 1] as Extract<Op, { op: 'idea' }>
    expect(d.kind).toBe('diagram')
    expect(d.fig?.els.some((e) => e.t === 'path')).toBe(true) // the arc over the answer pair
    expect(d.fig?.about).toBe('array 2 7 11 15')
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

  it('with the Scribe there, a counter refutes nothing locally: the Scribe names what it refutes (L968)', () => {
    const s = fake([
      ...base,
      { t: 1, op: 'idea', id: 'u1', on: 'P', kind: 'conjecture', text: 'maybe a' }
    ])
    place(s, 'but that fails for [3,3]', 'counter', 'P', 5, { scribe: true })
    expect(added(s, 2).map((o) => o.op)).toEqual(['idea'])
    expect(s.state.nodes.get('u1')!.refuted).toBeUndefined()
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
    const f = (s.ops[1] as Extract<Op, { op: 'idea' }>).fig
    expect(f?.els.some((e) => e.t === 'rect')).toBe(true)
    expect(f?.caption).toBeUndefined() // the array is its own caption
    // more than the data: Claude draws it once placed (the board's own figure is only the fallback)
    place(s, 'draw [4,5,6,7,0,1,2] as heights', 'diagram', 'P')
    expect((s.ops[2] as Extract<Op, { op: 'idea' }>).fig).toBeNull()
    place(s, 'draw the idea', 'diagram', 'P')
    expect((s.ops[3] as Extract<Op, { op: 'idea' }>).fig).toBeNull()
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

  it('ids never reuse an id the board has ever used: place, undo, place again gives a new id', async () => {
    const { BoardSession } = await import('../../src/renderer/model/session')
    const store = {
      openBoard: async () => ({ ops: [], snapshot: null, title: '' }),
      renameBoard: async () => {}, appendOps: async () => {}, setFlags: async () => {}
    } as unknown as import('../../src/shared/api').FlutterStoreApi
    const s = new BoardSession(store)
    await s.open('b')
    place(s, 'Two sum', 'problem', 'P')
    const a = place(s, 'what am i asked?', 'question', 'P')
    expect(a.id).toBe('u1')
    s.undo()
    expect(s.state.nodes.has('u1')).toBe(false)
    const b = place(s, 'what is given?', 'question', 'P')
    expect(b.id).toBe('u2') // u1 is undone (and now dead) in the log: never handed out again
    // a restored board counts its stored undone and dead ops too
    const s2 = new BoardSession({
      ...store,
      openBoard: async () => ({
        ops: [
          { seq: 1, step: 1, undone: false, dead: false, op: { t: 0, op: 'problem', text: 'p' } },
          { seq: 2, step: 2, undone: true, dead: true, op: { t: 1, op: 'question', id: 'u5', parent: 'P', text: 'q' } },
          { seq: 3, step: 3, undone: true, dead: false, op: { t: 2, op: 'idea', id: 'u9', on: 'P', kind: 'example', text: 'e' } }
        ],
        snapshot: null, title: 'p'
      })
    } as unknown as import('../../src/shared/api').FlutterStoreApi)
    await s2.open('c')
    expect(place(s2, 'why?', 'question', 'P').id).toBe('u10')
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
