import { describe, it, expect } from 'vitest'
import { drawLinks, LinkRouter, onGrid, planRoutes, SIDE_ALPHA, strokeOf, type LinkCtx, type Placed } from '../../src/renderer/render/links'
import { derive } from '../../src/shared/derive'
import type { Op } from '../../src/shared/types'

/** a fake 2D context that records each stroked path */
type Seg = { kind: 'M' | 'L' | 'Q' | 'C'; c: number[] }
function rec() {
  const paths: { pts: number[][]; segs: Seg[]; style: string; width: number; dash: number[]; alpha: number }[] = []
  let cur: number[][] = []
  let segs: Seg[] = []
  let dash: number[] = []
  const ctx: LinkCtx = {
    strokeStyle: '', lineWidth: 1, globalAlpha: 1,
    beginPath: () => { cur = []; segs = [] },
    moveTo: (x, y) => { cur.push([x, y]); segs.push({ kind: 'M', c: [x, y] }) },
    lineTo: (x, y) => { cur.push([x, y]); segs.push({ kind: 'L', c: [x, y] }) },
    quadraticCurveTo: (cx, cy, x, y) => { cur.push([x, y]); segs.push({ kind: 'Q', c: [cx, cy, x, y] }) },
    bezierCurveTo: (ax, ay, bx, by, x, y) => { cur.push([x, y]); segs.push({ kind: 'C', c: [ax, ay, bx, by, x, y] }) },
    setLineDash: (d) => { dash = d },
    stroke: () => { paths.push({ pts: cur, segs, style: String(ctx.strokeStyle), width: ctx.lineWidth, dash, alpha: ctx.globalAlpha }) }
  }
  return { ctx, paths }
}
/** points along a recorded path (a move then one curve) */
function sample(segs: Seg[], n = 200): number[][] {
  const [x0, y0] = segs[0].c
  const s = segs[1]
  const out: number[][] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t
    if (s.kind === 'Q') {
      const [cx, cy, x, y] = s.c
      out.push([u * u * x0 + 2 * u * t * cx + t * t * x, u * u * y0 + 2 * u * t * cy + t * t * y])
    } else if (s.kind === 'C') {
      const [ax, ay, bx, by, x, y] = s.c
      out.push([u * u * u * x0 + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x, u * u * u * y0 + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y])
    } else out.push([x0 + (s.c[0] - x0) * t, y0 + (s.c[1] - y0) * t])
  }
  return out
}
const inside = (p: number[], b: Placed) => Math.abs(p[0] - b.x) < b.w / 2 && Math.abs(p[1] - b.y) < b.h / 2
/** the recorded path that runs between the cards at a and b (its ends within 20 px of their boxes) */
const near = (pt: number[], b: Placed) => Math.abs(pt[0] - b.x) <= b.w / 2 + 20 && Math.abs(pt[1] - b.y) <= b.h / 2 + 20
const between = (ps: ReturnType<typeof rec>['paths'], a: Placed, b: Placed) =>
  ps.filter((p) => { const s = p.pts[0], e = p.pts[p.pts.length - 1]; return (near(s, a) && near(e, b)) || (near(s, b) && near(e, a)) })
const colors = { ink: 'INK', ink2: 'INK2', ink3: 'INK3', red: 'RED', rule: 'RULE' }
const at = (m: Record<string, [number, number]>): Map<string, Placed> =>
  new Map(Object.entries(m).map(([id, [x, y]]) => [id, { x, y, w: 100, h: 40 }]))
const ops = (o: Partial<Op>[]): Op[] => o.map((x, i) => ({ t: i, ...x }) as Op)

describe('drawLinks', () => {
  it('draws serves to the question, and in a chain to the predecessor', () => {
    const s = derive(ops([
      { op: 'problem', text: 'p' },
      { op: 'question', id: 'q', parent: 'P', text: 'q' },
      { op: 'idea', id: 'a', on: 'q', kind: 'example', text: 'a' },
      { op: 'idea', id: 'b', on: 'q', kind: 'observation', text: 'b' },
      { op: 'shape', q: 'q', shape: 'chain', order: ['a', 'b'] }
    ]))
    const pos = at({ P: [0, 0], q: [300, 0], a: [500, 0], b: [700, 0] })
    const { ctx, paths } = rec()
    drawLinks(ctx, s, pos, colors)
    const serves = paths.filter((p) => p.style === 'INK3' && p.dash.length === 0 && p.width === 0.7)
    expect(serves.length).toBe(2)
    // a → q (ends near q, x ≈ 300 + 56), b → a (ends near a, x ≈ 500 + 56), never b → q
    const ends = serves.map((p) => Math.round(p.pts[p.pts.length - 1][0])).sort((x, y) => x - y)
    expect(ends).toEqual([356, 556])
    // sub from q to P (a side link: faint), and the frontier trail from the open question
    expect(paths.some((p) => p.style === 'INK3' && p.width === 1 && p.alpha === SIDE_ALPHA)).toBe(true)
    expect(paths.some((p) => p.style === 'INK3' && p.dash.join() === '2,6')).toBe(true)
  })

  it('skips links to hidden nodes and draws no trail from a closed question', () => {
    const s = derive(ops([
      { op: 'problem', text: 'p' },
      { op: 'question', id: 'q', parent: 'P', text: 'q' },
      { op: 'idea', id: 'a', on: 'q', kind: 'example', text: 'a' },
      { op: 'close', id: 'q', claim: 'c' }
    ]))
    const { ctx, paths } = rec()
    drawLinks(ctx, s, at({ P: [0, 0], q: [300, 0], a: [500, 0] }), colors)
    expect(paths.length).toBe(1) // just the sub link q → P (faint)
    expect(paths[0].style).toBe('INK3')
    expect(paths[0].alpha).toBe(SIDE_ALPHA)
  })

  it('draws the split divide (rule colour, dotted) for an open split question', () => {
    const s = derive(ops([
      { op: 'problem', text: 'p' },
      { op: 'question', id: 'q', parent: 'P', text: 'q' },
      { op: 'idea', id: 'a', on: 'q', kind: 'conjecture', text: 'a' },
      { op: 'idea', id: 'b', on: 'q', kind: 'conjecture', text: 'b' },
      { op: 'strike', id: 'b' }
    ]))
    const { ctx, paths } = rec()
    drawLinks(ctx, s, at({ P: [0, 0], q: [300, 0], a: [500, -40], b: [500, 40] }), colors)
    const d = paths.find((p) => p.style === 'RULE')
    expect(d).toBeTruthy()
    expect(d!.dash).toEqual([1, 5])
    expect(d!.pts[0][1]).toBe(0)
  })

  it('draws refutes in red', () => {
    const s = derive(ops([
      { op: 'problem', text: 'p' },
      { op: 'question', id: 'q', parent: 'P', text: 'q' },
      { op: 'idea', id: 'a', on: 'q', kind: 'conjecture', text: 'a' },
      { op: 'idea', id: 'c', on: 'q', kind: 'counter', text: 'c' },
      { op: 'rel', a: 'c', b: 'a', t2: 'refutes' }
    ]))
    const { ctx, paths } = rec()
    drawLinks(ctx, s, at({ P: [0, 0], q: [300, 0], a: [500, -40], c: [500, 60] }), colors)
    expect(paths.some((p) => p.style === 'RED' && p.width === 1.1)).toBe(true)
  })

  it('trunk: an idea that refutes a sibling draws no serves line to the question; the sibling link carries it', () => {
    const s = derive(ops([
      { op: 'problem', text: 'p' },
      { op: 'question', id: 'q', parent: 'P', text: 'q' },
      { op: 'idea', id: 'a', on: 'q', kind: 'conjecture', text: 'a' },
      { op: 'idea', id: 'c', on: 'q', kind: 'counter', text: 'c' },
      { op: 'rel', a: 'c', b: 'a', t2: 'refutes' }
    ]))
    const pos = at({ P: [0, 0], q: [300, 0], a: [500, -60], c: [500, 60] })
    const { ctx, paths } = rec()
    drawLinks(ctx, s, pos, colors)
    expect(between(paths, pos.get('a')!, pos.get('q')!).length).toBe(1)
    expect(between(paths, pos.get('c')!, pos.get('q')!).length).toBe(0)
    const ca = between(paths, pos.get('c')!, pos.get('a')!)
    expect(ca.length).toBe(1)
    expect(ca[0].style).toBe('RED')
  })

  it('draws a pair of cards once: a chain card that also uses its predecessor gets one line', () => {
    const s = derive(ops([
      { op: 'problem', text: 'p' },
      { op: 'question', id: 'q', parent: 'P', text: 'q' },
      { op: 'idea', id: 'a', on: 'q', kind: 'example', text: 'a' },
      { op: 'idea', id: 'b', on: 'q', kind: 'observation', text: 'b' },
      { op: 'rel', a: 'b', b: 'a', t2: 'uses' },
      { op: 'shape', q: 'q', shape: 'chain', order: ['a', 'b'] }
    ]))
    const pos = at({ P: [0, 0], q: [300, 0], a: [500, 0], b: [700, 0] })
    const { ctx, paths } = rec()
    drawLinks(ctx, s, pos, colors)
    const ab = between(paths, pos.get('a')!, pos.get('b')!)
    expect(ab.length).toBe(1)
    // the tree line wins: the chain's serves, not the dashed uses
    expect(ab[0].style).toBe('INK3')
    expect(ab[0].dash).toEqual([])
  })

  it('a line that would pass through a card bends around it', () => {
    const s = derive(ops([
      { op: 'problem', text: 'p' },
      { op: 'question', id: 'q', parent: 'P', text: 'q' },
      { op: 'question', id: 'm', parent: 'P', text: 'm' },
      { op: 'close', id: 'q', claim: 'c' },
      { op: 'close', id: 'm', claim: 'c' }
    ]))
    const pos = at({ P: [0, 0], m: [300, 0], q: [600, 0] })
    const { ctx, paths } = rec()
    drawLinks(ctx, s, pos, colors)
    const qp = between(paths, pos.get('q')!, pos.get('P')!).filter((p) => !near(p.pts[0], pos.get('m')!))
    expect(qp.length).toBe(1)
    expect(qp[0].segs[1].kind).toBe('Q')
    expect(sample(qp[0].segs).some((pt) => inside(pt, pos.get('m')!))).toBe(false)
    // the plain bend (.08) would have run through m
    const [x1, , mx, my] = [qp[0].segs[0].c[0], 0, qp[0].segs[1].c[0], qp[0].segs[1].c[1]]
    expect(Math.abs(my)).toBeGreaterThan(0.08 * Math.abs(x1 - pos.get('P')!.x))
    expect(mx).toBeGreaterThan(0)
  })

  const row = () => {
    const s = derive(ops([
      { op: 'problem', text: 'p' },
      { op: 'question', id: 'q', parent: 'P', text: 'q' },
      { op: 'idea', id: 'a', on: 'q', kind: 'example', text: 'a' },
      { op: 'idea', id: 'b', on: 'q', kind: 'example', text: 'b' },
      { op: 'idea', id: 'c', on: 'q', kind: 'example', text: 'c' },
      { op: 'shape', q: 'q', shape: 'stack' }
    ]))
    // three ideas in a straight row, in line with their question: b's and c's lines to q run behind a (and b)
    const box = (x: number, y: number): Placed => ({ x, y, w: 100, h: 100 })
    const pos = new Map<string, Placed>([['P', box(-400, 0)], ['q', box(0, 0)], ['a', box(200, 0)], ['b', box(400, 0)], ['c', box(600, 0)]])
    return { s, pos }
  }

  it('the straight row: the far ideas\' lines detour (a cubic) and never pass behind the cards between', () => {
    const { s, pos } = row()
    const { ctx, paths } = rec()
    drawLinks(ctx, s, pos, colors)
    for (const [far, mids] of [['b', ['a']], ['c', ['a', 'b']]] as const) {
      const l = between(paths, pos.get(far)!, pos.get('q')!).filter((p) => p.style === 'INK3')
      expect(l.length, far).toBe(1)
      expect(l[0].segs[1].kind, far).toBe('C')
      for (const m of mids) expect(sample(l[0].segs).some((pt) => inside(pt, pos.get(m)!)), far + ' behind ' + m).toBe(false)
    }
    // the near idea's line is the plain curve (the open question's dashed frontier trail also ends by a)
    const a = between(paths, pos.get('a')!, pos.get('q')!).filter((p) => p.dash.length === 0)
    expect(a.length).toBe(1)
    expect(a[0].segs[1].kind).toBe('Q')
  })

  it('a line that must bend goes round the side that crosses no other line', () => {
    // a to b runs through a tall card m: either side clears m, but a long line runs under the row (or over it)
    const box = (x: number, y: number, w = 100, h = 40): Placed => ({ x, y, w, h })
    const side = (y: number) => {
      const at = new Map<string, Placed>([['a', box(0, 0)], ['b', box(600, 0)], ['m', box(300, 0, 100, 150)],
        ['c', box(-150, y, 10, 10)], ['d', box(750, y, 10, 10)]])
      const r = planRoutes([{ a: 'a', b: 'b', t: 'uses' }, { a: 'c', b: 'd', t: 'refutes' }], at).get('a>b')!
      return 'side' in r ? r.side : Math.sign(r.k)
    }
    const under = side(60), over = side(-60)
    expect(under).not.toBe(over)
    // with nothing in the way the first side tried is kept: the line under the row turns it to the other side
    const alone = planRoutes([{ a: 'a', b: 'b', t: 'uses' }], new Map<string, Placed>([['a', box(0, 0)], ['b', box(600, 0)], ['m', box(300, 0, 100, 150)]])).get('a>b')!
    expect('side' in alone ? alone.side : Math.sign(alone.k)).toBe(over)
  })

  it('routes are chosen once per layout: while cards glide the cached route is applied to the drawn places', () => {
    const { s, pos: target } = row()
    const router = new LinkRouter()
    const drawAt = (dx: number, ver: number) => {
      const pos = new Map([...target].map(([id, p]) => [id, { ...p, x: p.x + dx * (id === 'c' ? 1 : 0.5), y: p.y + dx * 0.2 }]))
      const { ctx, paths } = rec()
      drawLinks(ctx, s, pos, colors, router.plan(s, ver, () => target))
      return { pos, paths }
    }
    for (const dx of [-60, -40, -20, -5, 0]) {
      const { pos, paths } = drawAt(dx, 1)
      // the detour follows the drawn places: it leaves c's drawn box, not its target
      const l = between(paths, pos.get('c')!, pos.get('q')!).filter((p) => p.style === 'INK3')
      expect(l.length).toBe(1)
      expect(l[0].segs[1].kind).toBe('C')
      expect(near(l[0].pts[0], pos.get('c')!)).toBe(true)
    }
    expect(router.computes).toBe(1)
    drawAt(0, 2)
    expect(router.computes).toBe(2)
    // a new state (a new op) also routes again
    router.plan(derive(ops([{ op: 'problem', text: 'p' }])), 2, () => target)
    expect(router.computes).toBe(3)
  })
})

/** Lines in two weights (Plan 3 Task 7, Eric's decision in app/living/DECISIONS.md "The board"): a card to its question
 *  is the main line, solid; the side links are faint until the person hovers one of their cards; red only refutes. */
describe('lines in two weights', () => {
  const s = derive(ops([
    { op: 'problem', text: 'p' },
    { op: 'question', id: 'q', parent: 'P', text: 'q' },
    { op: 'idea', id: 'a', on: 'q', kind: 'example', text: 'a' },
    { op: 'idea', id: 'b', on: 'P', kind: 'attempt', text: 'b' },
    { op: 'idea', id: 'c', on: 'P', kind: 'attempt', text: 'c' },
    { op: 'idea', id: 'd', on: 'P', kind: 'counter', text: 'd' },
    { op: 'idea', id: 'e', on: 'q', kind: 'observation', text: 'e' },
    { op: 'rel', a: 'b', b: 'a', t2: 'uses' },
    { op: 'rel', a: 'c', b: 'a', t2: 'corrects' },
    { op: 'rel', a: 'e', b: 'b', t2: 'opens' },
    { op: 'rel', a: 'd', b: 'b', t2: 'refutes' }
  ]))
  const pos = at({ P: [0, 0], q: [0, 300], a: [400, 300], b: [400, -200], c: [-400, -200], d: [800, -200], e: [-400, 300] })
  const draw = (hover?: string | null) => {
    const { ctx, paths } = rec()
    drawLinks(ctx, s, pos, colors, undefined, hover)
    return paths
  }
  const kind = (p: ReturnType<typeof draw>[0]) => p.style === 'RED' ? 'refutes' : p.dash.join() === '5,4' ? 'uses' : p.dash.join() === '1,4' ? 'corrects' : p.dash.join() === '3,4' ? 'opens' : p.dash.join() === '2,6' ? 'frontier' : p.width === 1 ? 'sub' : 'serves'

  it('side links are drawn faint by default and full on hover', () => {
    const off = draw()
    const side = off.filter((p) => ['uses', 'corrects', 'opens', 'sub'].includes(kind(p)))
    expect(side.map(kind).sort()).toEqual(['corrects', 'opens', 'sub', 'uses'])
    for (const p of side) {
      expect(p.style, kind(p)).toBe('INK3')
      expect(p.alpha, kind(p)).toBe(SIDE_ALPHA)
    }
    // the main lines (a card to its question) stay solid and as they were
    const serves = off.filter((p) => kind(p) === 'serves')
    expect(serves.length).toBeGreaterThan(0)
    for (const p of serves) { expect(p.style).toBe('INK3'); expect(p.alpha).toBe(0.7); expect(p.dash).toEqual([]) }
    // hover b: its own side links (uses to a, opened by e) show at full weight; the others stay faint
    const on = draw('b')
    const full = on.filter((p) => p.alpha === 1 && p.style === 'INK2').map(kind).sort()
    expect(full).toEqual(['opens', 'uses'])
    expect(on.filter((p) => kind(p) === 'corrects')[0].alpha).toBe(SIDE_ALPHA)
    expect(on.filter((p) => kind(p) === 'sub')[0].alpha).toBe(SIDE_ALPHA)
    // a hovered card's lines keep their own dash
    expect(on.find((p) => kind(p) === 'uses')!.dash).toEqual([5, 4])
  })

  it('refutes is always red', () => {
    for (const h of [null, 'b', 'd', 'a']) {
      const r = draw(h).filter((p) => p.style === 'RED')
      expect(r, String(h)).toHaveLength(1)
      expect(r[0].alpha).toBe(1)
      expect(r[0].width).toBe(1.1)
      expect(r[0].dash).toEqual([])
    }
    // and red is only for refutations: no other line is red, hovered or not
    for (const h of [null, 'a', 'b', 'c', 'e']) expect(draw(h).filter((p) => p.style === 'RED').length).toBe(1)
  })
})

describe('lines on the device pixels', () => {
  it('a hairline is never thinner than one device pixel; thinner, it keeps its weight as lighter ink', () => {
    expect(strokeOf(0.7, 0.7, 2)).toEqual({ w: 0.7, a: 0.7 }) // 1.4 device px: as drawn
    const k = strokeOf(0.7, 0.7, 0.8) // 0.56 device px (a board zoomed out to 0.4 on a 2x display)
    expect(k.w * 0.8).toBeCloseTo(1)
    expect(k.a).toBeCloseTo(0.7 * 0.56)
    expect(strokeOf(1, 1, 1)).toEqual({ w: 1, a: 1 })
  })
  it('the split line sits on whole device pixel rows', () => {
    for (const dev of [{ px: 2, ox: 0, oy: 0.37 }, { px: 1, ox: 0, oy: 13.6 }, { px: 1.78, ox: 0, oy: 401.2 }, { px: 0.8, ox: 0, oy: 3.3 }]) {
      for (const y of [0, 10.3, -55.71, 123.5]) {
        const g = onGrid(y, 1, dev)
        const dw = g.w * dev.px
        expect(Math.abs(dw - Math.round(dw))).toBeLessThan(1e-9)
        const top = (g.y * dev.px + dev.oy) - dw / 2
        expect(Math.abs(top - Math.round(top))).toBeLessThan(1e-9)
        expect(Math.abs(g.y - y) * dev.px).toBeLessThanOrEqual(0.5 + 1e-9)
      }
    }
  })
  it('drawLinks draws at least a device pixel at any scale', () => {
    const widths: number[] = []
    const ctx: LinkCtx = {
      strokeStyle: '', lineWidth: 1, globalAlpha: 1, beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {}, setLineDash() {},
      stroke() { widths.push(ctx.lineWidth) }
    }
    const st = derive([
      { t: 0, op: 'problem', text: 'p' }, { t: 1, op: 'question', id: 'q', parent: 'P', text: 'q?' },
      { t: 2, op: 'idea', id: 'a', on: 'q', kind: 'example', text: 'a' }
    ] as Op[])
    const pos = new Map<string, Placed>([['P', { x: 0, y: 0, w: 100, h: 40 }], ['q', { x: 0, y: 120, w: 100, h: 30 }], ['a', { x: 0, y: 220, w: 80, h: 30 }]])
    drawLinks(ctx, st, pos, undefined, undefined, null, { px: 0.5, ox: 0, oy: 0 })
    expect(widths.length).toBeGreaterThan(0)
    for (const w of widths) expect(w * 0.5).toBeGreaterThanOrEqual(1 - 1e-9)
  })
})
