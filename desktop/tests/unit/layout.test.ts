import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { derive } from '../../src/shared/derive'
import { solve, type LayoutInput, type LNode } from '../../src/renderer/layout/solve'
import { localShape, sizeOf } from '../../src/renderer/layout/shapes'
import type { BoardState, Link, Op } from '../../src/shared/types'

type Pos = Map<string, { x: number; y: number; side?: 1 | -1 }>

const names = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `run-${n}`).concat('flt')
const load = (n: string): Op[] =>
  JSON.parse(readFileSync(join(__dirname, '../fixtures', `${n}.json`), 'utf8')).ops

function toInput(s: BoardState, w = 1440, h = 900, side?: Pos): LayoutInput {
  const nodes: LNode[] = s.order.map((id) => {
    const n = s.nodes.get(id)!
    const size = sizeOf(n)
    const l: LNode = {
      id, type: n.type, parent: n.parent, from: n.from, kind: n.kind, struck: n.struck, refuted: n.refuted,
      open: n.open, vis: n.vis, shape: n.shape, order: n.order, against: n.against, w: size.w, h: size.h
    }
    const sd = side?.get(id)?.side
    if (sd) l.side = sd
    return l
  })
  return { nodes, viewport: { w, h, margin: w > 760 ? 310 : 0 }, links: s.links }
}

const visible = (inp: LayoutInput) => inp.nodes.filter((n) => n.vis)

function overlaps(inp: LayoutInput, r: Pos): string[] {
  const vs = visible(inp)
  const bad: string[] = []
  for (let i = 0; i < vs.length; i++)
    for (let j = i + 1; j < vs.length; j++) {
      const a = vs[i], b = vs[j]
      const pa = r.get(a.id)!, pb = r.get(b.id)!
      const ox = (a.w + b.w) / 2 - Math.abs(pa.x - pb.x)
      const oy = (a.h + b.h) / 2 - Math.abs(pa.y - pb.y)
      if (Math.min(ox, oy) > 20) bad.push(`${a.id}/${b.id} ox=${ox.toFixed(1)} oy=${oy.toFixed(1)}`)
    }
  return bad
}

const same = (a: Pos, b: Pos) => {
  expect([...a.keys()]).toEqual([...b.keys()])
  for (const [id, p] of a) {
    expect(b.get(id)!.x, id).toBe(p.x)
    expect(b.get(id)!.y, id).toBe(p.y)
  }
}

/** the subtree under the child of P that holds `qid` */
function branchOf(s: BoardState, qid: string): Set<string> {
  let top = qid
  for (let g = 0; g < 50; g++) {
    const p = s.nodes.get(top)?.parent
    if (!p || p === 'P') break
    top = p
  }
  const out = new Set([top])
  let grew = true
  while (grew) {
    grew = false
    for (const n of s.nodes.values()) if (n.parent && out.has(n.parent) && !out.has(n.id)) { out.add(n.id); grew = true }
  }
  return out
}

/**
 * Known, reported exceptions (task-5-report.md, "Concerns"). Each is asserted to still be what it was, so a fix (or a
 * new violation) shows up here instead of hiding.
 * - Tall blocks, faithful prototype geometry: a split packs 3 per row and perMax is 3 at 1440 px (floor(970/243)),
 *   so 9-12 long cards make 4 rows; a fan lays its ideas on an arc of up to 1.3 rad around the horizontal, which is
 *   taller than wide for 4+ cards.
 * - Not local, run-8 just before u8 closes (94 ops), an idea on u12 or u13: the board there is jammed in the prototype's
 *   own geometry (u3 hangs into the problem's row; u13's fan of tall cards is pressed into a column), so the re-solved
 *   branch cannot fit beside its held neighbours and they make room (no overlap, but they move).
 */
const NOT_LOCAL: Record<string, string[]> = { 'run-8': ['u12@94', 'u13@94'] }
const TALL: Record<string, string[]> = { 'run-4': ['P'], 'run-5': ['P'], 'run-8': ['u3'], flt: ['u27'] }

describe('layout: fixtures', () => {
  for (const name of names) {
    describe(name, () => {
      const ops = load(name)
      const s = derive(ops)
      const inp = toInput(s)
      const r1 = solve(inp, new Map())

      it('places every visible node, and only those', () => {
        expect([...r1.keys()].sort()).toEqual(visible(inp).map((n) => n.id).sort())
      })

      it('0 overlaps', () => {
        expect(overlaps(inp, r1)).toEqual([])
      })

      it('bounded', () => {
        for (const p of r1.values()) {
          expect(Math.abs(p.x)).toBeLessThan(8000)
          expect(Math.abs(p.y)).toBeLessThan(8000)
          expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true)
        }
      })

      it('wide before tall', () => {
        for (const q of visible(inp)) {
          if (q.type === 'i') continue
          const ks = visible(inp).filter((k) => k.type === 'i' && k.parent === q.id)
          if (ks.length < 4) continue
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
          for (const k of ks) {
            const p = r1.get(k.id)!
            x0 = Math.min(x0, p.x - k.w / 2); x1 = Math.max(x1, p.x + k.w / 2)
            y0 = Math.min(y0, p.y - k.h / 2); y1 = Math.max(y1, p.y + k.h / 2)
          }
          if (TALL[name]?.includes(q.id)) expect(x1 - x0, `${q.id}: known tall block`).toBeLessThan(y1 - y0)
          else expect(x1 - x0, `${q.id}: ${ks.length} ideas`).toBeGreaterThanOrEqual(y1 - y0)
        }
      })

      it('stable: re-solving with prev is identical, and leaves the board still', () => {
        const inp2 = toInput(s, 1440, 900, r1)
        const r2 = solve(inp2, r1)
        const r3 = solve(inp2, r1)
        same(r2, r3)
        same(r1, r2)
      })

      it('deterministic from scratch', () => {
        same(r1, solve(toInput(s), new Map()))
      })

      it('local: adding one idea moves only its top-level branch', () => {
        // the board as it stood just before each question closed (its ideas still out), and the final board
        const cases: { ops: Op[]; q: string }[] = []
        ops.forEach((o, k) => { if (o.op === 'close') cases.push({ ops: ops.slice(0, k), q: o.id }) })
        for (const n of s.nodes.values()) if (n.type === 'q' && n.vis && n.open) cases.push({ ops, q: n.id })
        expect(cases.length).toBeGreaterThan(0)
        const bad: string[] = []
        for (const c of cases) {
          const sA = derive(c.ops)
          const rA = solve(toInput(sA), new Map())
          const sB = derive([...c.ops, { t: 1e9, op: 'idea', id: 'zz-new', on: c.q, kind: 'observation', text: 'one more small thing I noticed' }])
          const rB = solve(toInput(sB, 1440, 900, rA), rA)
          const branch = branchOf(sB, c.q)
          const moved: string[] = []
          for (const [id, p] of rA) {
            if (branch.has(id)) continue
            const b = rB.get(id)!
            const d = Math.hypot(b.x - p.x, b.y - p.y)
            if (d > 6) moved.push(`${id} ${d.toFixed(1)}px`)
          }
          const at = `idea on ${c.q} after ${c.ops.length} ops`
          const known = NOT_LOCAL[name]?.includes(`${c.q}@${c.ops.length}`)
          if (known && !moved.length) bad.push(`${at}: known exception no longer moves anything: remove it`)
          if (!known && moved.length) bad.push(`${at}: moved ${moved.join(', ')}`)
          const ov = overlaps(toInput(sB), rB)
          if (ov.length) bad.push(`${at}: overlaps ${ov.join(', ')}`)
        }
        expect(bad).toEqual([])
      })
    })
  }
})

describe('layout: edge cases', () => {
  const vp = { w: 1440, h: 900, margin: 310 }
  const node = (id: string, type: 'P' | 'q' | 'i', text: string, parent?: string, src?: string): LNode => {
    const { w, h } = sizeOf({ type, text, src })
    return { id, type, parent, vis: true, kind: type === 'i' ? (src ? 'attempt' : 'observation') : undefined, w, h }
  }

  it('an empty input returns an empty map', () => {
    expect(solve({ nodes: [], viewport: vp }, new Map()).size).toBe(0)
  })

  it('one node gives P at (0,0)', () => {
    const r = solve({ nodes: [node('P', 'P', 'a problem')], viewport: vp }, new Map())
    expect(r.size).toBe(1)
    expect(r.get('P')).toMatchObject({ x: 0, y: 0 })
  })

  it('a 2,000-char node and a 60-line code node do not overlap anything', () => {
    const code = Array.from({ length: 60 }, (_, i) => `x${i} = f(x${i - 1}) + ${i}`).join('\n')
    const nodes = [
      node('P', 'P', 'find all n such that something holds'),
      node('q1', 'q', 'what happens for small n?', 'P'),
      node('i1', 'i', 'w'.repeat(2000), 'q1'),
      node('i2', 'i', '', 'q1', code),
      node('i3', 'i', 'a short one', 'q1'),
      node('i4', 'i', 'another observation about it', 'q1'),
      node('q2', 'q', 'is there a pattern?', 'P'),
      node('i5', 'i', 'w'.repeat(2000), 'q2'),
      node('i6', 'i', 'n = 1 works', 'P')
    ]
    expect(nodes[2].w).toBe(262)
    expect(nodes[3].h).toBe(19 * 60 + 40)
    const inp: LayoutInput = { nodes, viewport: vp }
    const r = solve(inp, new Map())
    expect(r.size).toBe(nodes.length)
    expect(overlaps(inp, r)).toEqual([])
    for (const p of r.values()) expect(Math.abs(p.x) < 8000 && Math.abs(p.y) < 8000).toBe(true)
  })

  it('returns the sticky side and honours it when given back', () => {
    const nodes = [node('P', 'P', 'p'), node('q1', 'q', 'q', 'P'),
      ...['a', 'b', 'c'].map((id) => node(id, 'i', 'idea ' + id, 'q1'))]
    const r = solve({ nodes, viewport: vp }, new Map())
    const side = r.get('q1')!.side
    expect(side === 1 || side === -1).toBe(true)
    const flipped = nodes.map((n) => (n.id === 'q1' ? { ...n, side: (-side!) as 1 | -1 } : n))
    const r2 = solve({ nodes: flipped, viewport: vp }, r)
    expect(r2.get('q1')!.side).toBe(-side!)
    // the ideas now grow out of the other side of their question
    const qx = r2.get('q1')!.x
    for (const id of ['a', 'b', 'c']) expect(Math.sign(r2.get(id)!.x - qx)).toBe(-side!)
  })

  it('an unchanged board does not move, even after an edit elsewhere is undone', () => {
    const nodes = [node('P', 'P', 'p'), node('q1', 'q', 'first question', 'P'), node('q2', 'q', 'second question', 'P'),
      ...['a', 'b', 'c'].map((id) => node(id, 'i', 'idea ' + id, 'q1')), node('d', 'i', 'idea d', 'q2')]
    const r1 = solve({ nodes, viewport: vp }, new Map())
    const r2 = solve({ nodes: [...nodes, node('e', 'i', 'a new idea', 'q2')], viewport: vp }, r1)
    for (const id of ['P', 'q1', 'a', 'b', 'c']) expect(r2.get(id)).toEqual(r1.get(id))
    const r3 = solve({ nodes, viewport: vp }, r2)
    expect(r3.has('e')).toBe(false)
    for (const id of ['P', 'q1', 'a', 'b', 'c']) expect(r3.get(id)).toEqual(r1.get(id))
  })

  it('a card moved to another question leaves its old rows closed up', () => {
    const nodes = [node('P', 'P', 'p'), node('q1', 'q', 'first question', 'P'), node('q2', 'q', 'second question', 'P'),
      ...['a', 'b', 'c', 'd'].map((id) => ({ ...node(id, 'i', 'example ' + id, 'q1'), kind: 'example' as const })),
      { ...node('e', 'i', 'example e', 'q2'), kind: 'example' as const }]
    const inp: LayoutInput = { nodes, viewport: vp }
    const r1 = solve(inp, new Map())
    const moved = nodes.map((n) => (n.id === 'a' ? { ...n, parent: 'q2' } : n))
    const r2 = solve({ nodes: moved, viewport: vp }, r1)
    const d = (id: string, q: string) => Math.hypot(r2.get(id)!.x - r2.get(q)!.x, r2.get(id)!.y - r2.get(q)!.y)
    expect(d('a', 'q2')).toBeLessThan(d('a', 'q1'))
    // b now leads q1's row, where a was
    const fresh = solve({ nodes: moved, viewport: vp }, new Map())
    const off = (r: Map<string, { x: number; y: number }>, id: string) => [r.get(id)!.x - r.get('q1')!.x, r.get(id)!.y - r.get('q1')!.y]
    for (const id of ['b', 'c', 'd']) {
      const [x1, y1] = off(r2, id), [x2, y2] = off(fresh, id)
      expect(Math.hypot(x1 - x2, y1 - y2), id).toBeLessThan(30)
    }
    expect(overlaps({ nodes: moved, viewport: vp }, r2)).toEqual([])
  })

  it('pinned cards stay where they are put', () => {
    const nodes = [node('P', 'P', 'p'), node('q1', 'q', 'q', 'P'),
      ...['a', 'b', 'c'].map((id) => node(id, 'i', 'idea ' + id, 'q1')),
      { ...node('pin', 'i', 'pinned', 'q1'), pinned: true, x: 900, y: 700 }]
    const r = solve({ nodes, viewport: vp }, new Map())
    expect(r.get('pin')).toMatchObject({ x: 900, y: 700 })
  })

  it('rows follow the viewport: fewer per row on a narrow window', () => {
    const nodes = [node('P', 'P', 'p'), node('q1', 'q', 'q', 'P'),
      ...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ ...node(id, 'i', 'idea ' + id, 'q1'), kind: 'example' as const }))]
    const rows = (w: number) => {
      const r = solve({ nodes, viewport: { w, h: 900, margin: w > 760 ? 310 : 0 } }, new Map())
      return new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => Math.round(r.get(id)!.y / 10))).size
    }
    expect(rows(900)).toBeGreaterThan(rows(1440))
  })
})

describe('localShape', () => {
  const k = (id: string, kind: LNode['kind'], o: Partial<LNode> = {}) => ({ id, kind, ...o })
  const q = { id: 'q' }
  it('fewer than two ideas: fan', () => {
    expect(localShape(q, [], [])).toBe('fan')
    expect(localShape(q, [k('a', 'attempt')], [])).toBe('fan')
  })
  it('something failed and something holds: split', () => {
    expect(localShape(q, [k('a', 'attempt', { struck: true }), k('b', 'check')], [])).toBe('split')
    expect(localShape(q, [k('a', 'conjecture', { refuted: true }), k('b', 'example')], [])).toBe('split')
  })
  it('a counterexample that names its target is evidence, not a failed side', () => {
    const links: Link[] = [{ a: 'c', b: 'x', t: 'refutes' }]
    expect(localShape(q, [k('c', 'counter'), k('b', 'example'), k('d', 'attempt')], links)).not.toBe('split')
    expect(localShape(q, [k('c', 'counter'), k('b', 'example')], [])).toBe('split')
  })
  it('one kind, or mostly examples: stack', () => {
    expect(localShape(q, [k('a', 'attempt'), k('b', 'attempt')], [])).toBe('stack')
    expect(localShape(q, [k('a', 'example'), k('b', 'example'), k('c', 'example'), k('d', 'attempt')], [])).toBe('stack')
  })
  it('rising rank, or uses/corrects links: chain', () => {
    expect(localShape(q, [k('a', 'example'), k('b', 'conjecture'), k('c', 'check')], [])).toBe('chain')
    expect(localShape(q, [k('a', 'check'), k('b', 'example')], [{ a: 'b', b: 'a', t: 'uses' }])).toBe('chain')
  })
  it('otherwise: fan', () => {
    expect(localShape(q, [k('a', 'check'), k('b', 'example')], [])).toBe('fan')
  })
})
