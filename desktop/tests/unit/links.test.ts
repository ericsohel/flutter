import { describe, it, expect } from 'vitest'
import { drawLinks, type LinkCtx, type Placed } from '../../src/renderer/render/links'
import { derive } from '../../src/shared/derive'
import type { Op } from '../../src/shared/types'

/** a fake 2D context that records each stroked path */
function rec() {
  const paths: { pts: number[][]; style: string; width: number; dash: number[]; alpha: number }[] = []
  let cur: number[][] = []
  let dash: number[] = []
  const ctx: LinkCtx = {
    strokeStyle: '', lineWidth: 1, globalAlpha: 1,
    beginPath: () => { cur = [] },
    moveTo: (x, y) => { cur.push([x, y]) },
    lineTo: (x, y) => { cur.push([x, y]) },
    quadraticCurveTo: (_cx, _cy, x, y) => { cur.push([x, y]) },
    setLineDash: (d) => { dash = d },
    stroke: () => { paths.push({ pts: cur, style: String(ctx.strokeStyle), width: ctx.lineWidth, dash, alpha: ctx.globalAlpha }) }
  }
  return { ctx, paths }
}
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
    const serves = paths.filter((p) => p.style === 'INK3' && p.dash.length === 0)
    expect(serves.length).toBe(2)
    // a → q (ends near q, x ≈ 300 + 56), b → a (ends near a, x ≈ 500 + 56), never b → q
    const ends = serves.map((p) => Math.round(p.pts[p.pts.length - 1][0])).sort((x, y) => x - y)
    expect(ends).toEqual([356, 556])
    // sub from q to P, and the frontier trail from the open question
    expect(paths.some((p) => p.style === 'INK2' && p.width === 1)).toBe(true)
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
    expect(paths.length).toBe(1) // just the sub link q → P
    expect(paths[0].style).toBe('INK2')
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
})
