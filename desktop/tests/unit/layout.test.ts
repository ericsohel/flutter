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
  return { nodes, viewport: { w, h }, links: s.links }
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

/** questions with 4+ visible ideas whose ideas' bounding box is taller than wide */
function tallBlocks(inp: LayoutInput, r: Pos): string[] {
  const bad: string[] = []
  for (const q of visible(inp)) {
    if (q.type === 'i') continue
    const ks = visible(inp).filter((k) => k.type === 'i' && k.parent === q.id)
    if (ks.length < 4) continue
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const k of ks) {
      const p = r.get(k.id)!
      x0 = Math.min(x0, p.x - k.w / 2); x1 = Math.max(x1, p.x + k.w / 2)
      y0 = Math.min(y0, p.y - k.h / 2); y1 = Math.max(y1, p.y + k.h / 2)
    }
    if (x1 - x0 < y1 - y0) bad.push(`${q.id}: ${ks.length} ideas, ${(x1 - x0).toFixed(0)} wide x ${(y1 - y0).toFixed(0)} tall`)
  }
  return bad
}

/**
 * A question hung from a card in rows carries on along the branch: sideways beyond the card in its question's side,
 * or past the card's column, further from its question's row than the card. Never back on the question's own row.
 */
function badHangs(inp: LayoutInput, r: Pos): string[] {
  const by = new Map(inp.nodes.map((n) => [n.id, n]))
  const bad: string[] = []
  for (const q of visible(inp)) {
    if (q.type !== 'q' || !q.from) continue
    const c = by.get(q.from), g = c?.parent ? by.get(c.parent) : undefined
    if (!c || !c.vis || !g || !g.vis || c.pinned) continue
    const ideas = visible(inp).filter((k) => k.type === 'i' && k.parent === g.id)
    const shape = g.shape ?? localShape(g, ideas, inp.links ?? [])
    if (shape === 'fan' && ideas.length < 4) continue // an arc: the prototype's outward hang
    const pq = r.get(q.id)!, pc = r.get(c.id)!, pg = r.get(g.id)!, side = pg.side ?? 1
    const sideways = (pq.x - pc.x) * side >= c.w / 2 && Math.abs(pq.y - pc.y) < (c.h + q.h) / 2
    const beyond = Math.abs(pq.y - pg.y) > Math.abs(pc.y - pg.y) + c.h / 2
    if (!sideways && !beyond) bad.push(`${q.id} hung from ${c.id}: at ${pq.x.toFixed(0)},${pq.y.toFixed(0)}, card ${pc.x.toFixed(0)},${pc.y.toFixed(0)}`)
  }
  return bad
}

/** nodes of `a` (outside `skip`) that moved more than 6 px in `b` */
function movedOutside(a: Pos, b: Pos, skip: Set<string>): string[] {
  const out: string[] = []
  for (const [id, p] of a) {
    if (skip.has(id) || !b.has(id)) continue
    const d = Math.hypot(b.get(id)!.x - p.x, b.get(id)!.y - p.y)
    if (d > 6) out.push(`${id} ${d.toFixed(1)}px`)
  }
  return out
}

/** prev as a caller that kept only positions would pass it (a restored board) */
const keyless = (r: Pos): Pos => new Map([...r].map(([id, p]) => [id, p.side ? { x: p.x, y: p.y, side: p.side } : { x: p.x, y: p.y }]))

/** the subtree under the child of P that holds `qid`; for P itself, its ideas and the questions hung from them */
function branchOf(s: BoardState, qid: string): Set<string> {
  if (qid === 'P') {
    const out = new Set(['P'])
    for (const n of s.nodes.values()) if (n.parent === 'P' && n.type === 'i') out.add(n.id)
    for (const n of s.nodes.values()) if (n.type === 'q' && n.from && out.has(n.from)) for (const id of branchOf(s, n.id)) out.add(id)
    return out
  }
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
 * Branches that make room, by fixture and case. The approved shape (polish: each free question takes the best-scoring
 * spot around its anchor) packs the board tighter than the plain forces did, so in these cases a neighbouring branch
 * no longer has the slack to stay put and glides once instead (nothing overlaps; see shape-port-report.md):
 * - flt, an idea on P on the final board: P's ideas turn from a row of two into an arc of three, which the questions
 *   polished in beside them (u3, u9, u15) stand on;
 * - flt, the problem card grows: u22 is let go by the clash and settles on its spot grid, 11 px from where it was.
 */
const MAKE_ROOM: Record<string, Record<string, string[]>> = {
  flt: { 'idea on P after 238 ops': ['u3', 'u9', 'u15'], 'P grows': ['u22'] }
}
const makeRoom = (name: string, at: string, s: BoardState): Set<string> => {
  const out = new Set<string>()
  for (const q of MAKE_ROOM[name]?.[at] ?? []) for (const id of branchOf(s, q)) out.add(id)
  return out
}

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
        expect(tallBlocks(inp, r1)).toEqual([])
      })

      it('a hung question carries on along its branch, never back onto its question\'s row', () => {
        expect(badHangs(inp, r1)).toEqual([])
      })

      it('stable: re-solving with prev is identical, and leaves the board still', () => {
        const inp2 = toInput(s, 1440, 900, r1)
        const r2 = solve(inp2, r1)
        const r3 = solve(inp2, r1)
        same(r2, r3)
        same(r1, r2)
      })

      it('stable without keys: a board restored from positions alone moves at most 6 px', () => {
        const r2 = solve(toInput(s, 1440, 900, r1), keyless(r1))
        expect(movedOutside(r1, r2, new Set())).toEqual([])
      })

      it('the full path at rest: forced on an unchanged board, it moves nothing more than 6 px', () => {
        // a different size bucket in P's key forces the whole-board path while the geometry is unchanged
        const forced: Pos = new Map([...r1].map(([id, p]) => {
          if (id !== 'P') return [id, p]
          const k = (p as { key: string }).key.split('\u001f')
          k[3] = String(+k[3] + 1)
          return [id, { ...p, key: k.join('\u001f') }]
        }))
        const r2 = solve(toInput(s, 1440, 900, r1), forced)
        expect(movedOutside(r1, r2, new Set(['P']))).toEqual([])
      })

      it('the problem card grows: only its own rows, and what it now covers, move', () => {
        const grown = derive([...ops, { t: 1e9, op: 'restate', text: (s.nodes.get('P')!.text + ' ').repeat(4) }])
        const inpG = toInput(grown, 1440, 900, r1)
        const rG = solve(inpG, r1)
        const P = inpG.nodes.find((n) => n.id === 'P')!
        const allowed = branchOf(grown, 'P')
        for (const id of makeRoom(name, 'P grows', grown)) allowed.add(id)
        for (const n of visible(inpG)) {
          const p = r1.get(n.id)!
          const covered = (P.w + n.w) / 2 + 22 > Math.abs(p.x) && (P.h + n.h) / 2 + 22 > Math.abs(p.y)
          if (covered) for (const id of branchOf(grown, n.type === 'i' && n.parent === 'P' ? 'P' : n.id)) allowed.add(id)
        }
        expect(movedOutside(r1, rG, allowed)).toEqual([])
        expect(overlaps(inpG, rG)).toEqual([])
      })

      it('replay: after every op, and undoing every op, no overlap, no jump over 1,500 px, no runaway', () => {
        const states = Array.from({ length: ops.length }, (_, k) => derive(ops.slice(0, k + 1)))
        const bad: string[] = []
        const check = (at: string, inpK: LayoutInput, r: Pos, prev: Pos) => {
          for (const [id, p] of r) {
            if (!(Math.abs(p.x) < 8000 && Math.abs(p.y) < 8000)) bad.push(`${at}: ${id} out of bounds`)
            const q = prev.get(id)
            if (q && Math.hypot(p.x - q.x, p.y - q.y) > 1500) bad.push(`${at}: ${id} jumped ${Math.hypot(p.x - q.x, p.y - q.y).toFixed(0)}px`)
          }
          for (const o of overlaps(inpK, r)) bad.push(`${at}: overlap ${o}`)
          for (const h of badHangs(inpK, r)) bad.push(`${at}: hang ${h}`)
        }
        let prev: Pos = new Map()
        const fwd: Pos[] = []
        states.forEach((sk, k) => {
          const inpK = toInput(sk, 1440, 900, prev)
          const r = solve(inpK, prev)
          check(`op ${k + 1}`, inpK, r, prev)
          fwd.push(r)
          prev = r
        })
        for (const t of tallBlocks(inp, prev)) bad.push(`final replay: ${t}`)
        // undo, one op at a time, from the end
        for (let k = states.length - 2; k >= 0; k--) {
          const inpK = toInput(states[k], 1440, 900, prev)
          const r = solve(inpK, prev)
          check(`undo to op ${k + 1}`, inpK, r, prev)
          prev = r
        }
        expect(bad).toEqual([])
      })

      it('deterministic from scratch', () => {
        same(r1, solve(toInput(s), new Map()))
      })

      it('local: adding one idea, and undoing it, moves only its top-level branch', () => {
        // the board as it stood just before each question closed (its ideas still out), and the final board; P too
        const cases: { ops: Op[]; q: string }[] = []
        ops.forEach((o, k) => { if (o.op === 'close') cases.push({ ops: ops.slice(0, k), q: o.id }) })
        for (const n of s.nodes.values()) if (n.type === 'q' && n.vis && n.open) cases.push({ ops, q: n.id })
        cases.push({ ops, q: 'P' })
        const bad: string[] = []
        for (const c of cases) {
          const sA = derive(c.ops)
          const rA = solve(toInput(sA), new Map())
          const sB = derive([...c.ops, { t: 1e9, op: 'idea', id: 'zz-new', on: c.q, kind: 'observation', text: 'one more small thing I noticed' }])
          const rB = solve(toInput(sB, 1440, 900, rA), rA)
          if (c.q === 'P') {
            // as the client sends it: with P's position in the input
            const withP = toInput(sB, 1440, 900, rA)
            for (const n of withP.nodes) if (n.id === 'P') Object.assign(n, { x: 0, y: 0 })
            const rP = solve(withP, rA)
            const m = movedOutside(rA, rP, new Set([...branchOf(sB, 'P'), ...makeRoom(name, `idea on P after ${c.ops.length} ops`, sB)]))
            if (m.length) bad.push(`idea on P with P's position given: moved ${m.join(', ')}`)
          }
          const branch = branchOf(sB, c.q)
          const at = `idea on ${c.q} after ${c.ops.length} ops`
          const moved = movedOutside(rA, rB, new Set([...branch, ...makeRoom(name, at, sB)]))
          if (moved.length) bad.push(`${at}: moved ${moved.join(', ')}`)
          for (const o of overlaps(toInput(sB), rB)) bad.push(`${at}: overlap ${o}`)
          // undo: the idea leaves the input
          const rC = solve(toInput(sA, 1440, 900, rB), rB)
          const back = movedOutside(rB, rC, branch)
          if (back.length) bad.push(`${at}, undone: moved ${back.join(', ')}`)
          for (const o of overlaps(toInput(sA), rC)) bad.push(`${at}, undone: overlap ${o}`)
        }
        expect(bad).toEqual([])
      })
    })
  }
})

describe('layout: edge cases', () => {
  const vp = { w: 1440, h: 900 }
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
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
    const nodes = [node('P', 'P', 'p'), node('q1', 'q', 'q', 'P'),
      ...ids.map((id) => ({ ...node(id, 'i', 'idea ' + id, 'q1'), kind: 'example' as const }))]
    const rows = (w: number) => {
      const r = solve({ nodes, viewport: { w, h: 900 } }, new Map())
      return new Set(ids.map((id) => Math.round(r.get(id)!.y / 10))).size
    }
    expect(rows(900)).toBeGreaterThan(rows(1440))
  })

  it('rows use the full window width (no margin reserved on the right): 3 per row at 900 px, 4 from 1120 px', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
    const nodes = [node('P', 'P', 'p'), node('q1', 'q', 'q', 'P'),
      ...ids.map((id) => ({ ...node(id, 'i', 'idea ' + id, 'q1'), kind: 'example' as const }))]
    const perRow = (w: number) => {
      const r = solve({ nodes, viewport: { w, h: 900 } }, new Map())
      const ys = ids.map((id) => Math.round(r.get(id)!.y / 10))
      return Math.max(...[...new Set(ys)].map((y) => ys.filter((v) => v === y).length))
    }
    expect(perRow(900)).toBe(3)
    expect(perRow(1180)).toBe(4)
    expect(perRow(1440)).toBe(4)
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

describe('solve counter', () => {
  it('every solve counts itself on its realm (the e2e reads the window\'s: 0)', () => {
    const g = globalThis as { __flutterSolves?: number }
    const before = g.__flutterSolves ?? 0
    solve({ nodes: [{ id: 'P', type: 'P', vis: true, w: 300, h: 120 }], viewport: { w: 1440, h: 900 } }, new Map())
    expect(g.__flutterSolves).toBe(before + 1)
  })
})

describe('layout: the approved shape (flow and polish)', () => {
  const vp = { w: 1440, h: 900 }
  const proposal: Record<string, Record<string, [number, number]>> =
    JSON.parse(readFileSync(join(__dirname, '../fixtures', 'shape-proposal.json'), 'utf8'))
  /** replay `ops` as the app does (a solve after every op, the last result and sides passed back), up to `stop`
   *  questions and ideas; the review sheet's six boards were made this way */
  function replay(ops: Op[], stop: number): { inp: LayoutInput; r: Pos } {
    let prev: Pos = new Map()
    let count = 0
    let inp!: LayoutInput
    for (let i = 0; i < ops.length; i++) {
      if (ops[i].op === 'question' || ops[i].op === 'idea') count++
      if (count > stop) break
      const st = derive(ops.slice(0, i + 1))
      const ideas = new Map<string, BoardState['nodes'] extends Map<string, infer V> ? V[] : never>()
      for (const id of st.order) {
        const n = st.nodes.get(id)!
        if (n.type === 'i' && n.vis && n.parent) (ideas.get(n.parent) ?? ideas.set(n.parent, []).get(n.parent)!).push(n)
      }
      inp = toInput(st, 1440, 900, prev)
      for (const l of inp.nodes) {
        const ks = ideas.get(l.id)
        if (!l.shape && l.type !== 'i' && ks?.length) l.shape = localShape(l, ks, st.links)
      }
      prev = solve(inp, prev)
    }
    return { inp, r: prev }
  }
  const flt = load('flt')
  const cases: [string, Op[], number][] = [
    ['flt-12', flt, 11], ['flt-24', flt, 23], ['flt-all', flt, 999],
    ['run-3', load('run-3'), 999], ['run-5', load('run-5'), 999], ['run-8', load('run-8'), 999]
  ]
  for (const [name, ops, stop] of cases) {
    it(`${name}: solves to the reviewed board, with no overlaps, the same every time`, () => {
      const a = replay(ops, stop)
      const want = proposal[name]
      expect([...a.r.keys()].filter((id) => a.inp.nodes.find((n) => n.id === id)?.vis).sort()).toEqual(Object.keys(want).sort())
      for (const [id, [x, y]] of Object.entries(want)) {
        const p = a.r.get(id)!
        expect(Math.hypot(p.x - x, p.y - y), id).toBeLessThan(1.5)
      }
      expect(overlaps(a.inp, a.r)).toEqual([])
      same(a.r, replay(ops, stop).r)
    })
  }

  it('run-5 — "Group by first step?" sits next to the cards it uses (link gap below 450)', () => {
    // the moment Eric watched (the claim card just closed, before the code ideas): u5 uses the counter u3 and the
    // first example u1. Its links arrive after the card, and the row must re-flow for them: written last, it sat at the
    // far end of the row with two long arcs over the conjecture (a link gap of 916 px)
    const ops = load('run-5')
    const at = ops.findIndex((o) => o.op === 'close') + 1
    const a = replay(ops.slice(0, at + 1), 999)
    const box = (i: string, j: string) => {
      const p = a.r.get(i)!, q = a.r.get(j)!, n = a.inp.nodes.find((k) => k.id === i)!, m = a.inp.nodes.find((k) => k.id === j)!
      return Math.max(0, Math.abs(p.x - q.x) - (n.w + m.w) / 2) + Math.max(0, Math.abs(p.y - q.y) - (n.h + m.h) / 2)
    }
    expect(box('u5', 'u3') + box('u5', 'u1')).toBeLessThan(450)
    // one column past the counter, not past the conjecture
    expect(Math.abs(a.r.get('u5')!.x - a.r.get('u4')!.x)).toBeLessThan(1)
    // and on top of the column, so its arc back to the first example goes over the row: level with the row, it ran
    // through the counter and bent under it, across the counter's line to the refuted conjecture (a knot)
    expect(a.r.get('u5')!.y).toBeLessThan(a.r.get('u4')!.y)
    expect(overlaps(a.inp, a.r)).toEqual([])
  })

  it('flow: ideas that use one another read outward in one row, the thread first and a loose idea after it', () => {
    const node = (id: string, type: 'P' | 'q' | 'i', parent?: string): LNode =>
      ({ id, type, parent, vis: true, kind: type === 'i' ? 'observation' : undefined, open: type === 'q' || undefined, ...sizeOf({ type, text: 'card ' + id }) })
    // written a, d, b, c: plain rows would put the loose d second; flow puts the thread a → b → c first
    const nodes = [node('P', 'P'), node('q', 'q', 'P'), node('a', 'i', 'q'), node('d', 'i', 'q'), node('b', 'i', 'q'), node('c', 'i', 'q')]
    const links: Link[] = [{ a: 'b', b: 'a', t: 'uses' }, { a: 'c', b: 'b', t: 'uses' }]
    const inp: LayoutInput = { nodes: nodes.map((n) => (n.id === 'q' ? { ...n, shape: 'chain' as const } : n)), viewport: vp, links }
    const r = solve(inp, new Map())
    const q = r.get('q')!, side = q.side!
    const out = (id: string) => (r.get(id)!.x - q.x) * side
    expect(r.get('a')!.y).toBe(r.get('b')!.y)
    expect(r.get('b')!.y).toBe(r.get('c')!.y)
    expect(out('a')).toBeLessThan(out('b'))
    expect(out('b')).toBeLessThan(out('c'))
    expect(out('d')).toBeGreaterThan(out('c'))
    expect(overlaps(inp, r)).toEqual([])
    same(r, solve(inp, new Map()))
  })
})

describe('layout: a card that grows does not nudge its neighbours', () => {
  const vp = { w: 1440, h: 900 }
  const node = (id: string, type: 'P' | 'q' | 'i', parent?: string, o: Partial<LNode> = {}): LNode =>
    ({ id, type, parent, vis: true, kind: type === 'i' ? 'attempt' : undefined, ...sizeOf({ type, text: 'card ' + id }), ...o })
  // a split: a, b and c hold, x broke; the holding rows centre on their tallest card
  const nodes = [node('P', 'P'), node('q', 'q', 'P', { open: true }),
    node('a', 'i', 'q', { kind: 'reframing' }), node('b', 'i', 'q'), node('c', 'i', 'q'), node('x', 'i', 'q', { struck: true })]
  const inp: LayoutInput = { nodes, viewport: vp }

  it('b grows (its output arrives): a, c and the rest stay put, b alone moves', () => {
    const r1 = solve(inp, new Map())
    const grown = nodes.map((n) => (n.id === 'b' ? { ...n, h: n.h + 40 } : n))
    const r2 = solve({ nodes: grown, viewport: vp }, r1)
    for (const id of ['P', 'q', 'a', 'c', 'x']) expect([r2.get(id)!.x, r2.get(id)!.y], id).toEqual([r1.get(id)!.x, r1.get(id)!.y])
    expect(overlaps({ nodes: grown, viewport: vp }, r2)).toEqual([])
    // and as it shrinks back, nothing else moves either
    const r3 = solve(inp, r2)
    for (const id of ['P', 'q', 'a', 'c', 'x']) expect([r3.get(id)!.x, r3.get(id)!.y], id).toEqual([r1.get(id)!.x, r1.get(id)!.y])
  })
})
