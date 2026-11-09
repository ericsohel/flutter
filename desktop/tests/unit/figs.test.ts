import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  arrFig, autoFig, dictFig, exampleData, gridFig, ideaFig, memoFig, mirrorFig, pairsFig, permFig, shiftEls, sortedFig
} from '../../src/renderer/render/figs'
import { derive } from '../../src/shared/derive'
import type { Fig, FigEl, Op } from '../../src/shared/types'

/** the prototype's own output (scripts/gen-fig-golden.mjs ran lantern.html's functions in chromium once) */
const golden = JSON.parse(readFileSync(join(__dirname, '../fixtures/figs-golden.json'), 'utf8')) as {
  data: { nums: number[]; t: number }
  cards: Array<{ id: string; kind: string; fig: Fig | null }>
  family: Record<string, unknown>
}
const demo = JSON.parse(readFileSync(join(__dirname, '../../resources/demos/two-sum.json'), 'utf8')) as { ops: Op[] }
/** as JSON keeps it (undefined fields dropped) */
const json = (x: unknown): unknown => JSON.parse(JSON.stringify(x ?? null))

describe('the built-in figure family', () => {
  it('each family function matches the prototype\'s output for the Two Sum example', () => {
    const st = derive(demo.ops)
    const d = exampleData(st)!
    expect(d).toEqual(golden.data)
    const mine: Record<string, unknown> = {
      'arrFig([2,7,11,15])': arrFig([2, 7, 11, 15]),
      'arrFig hl arc': arrFig([2, 7, 11, 15], { hl: [0, 1], arc: '2 + 7 = 9' }),
      'arrFig ptr note red': arrFig([3, 2, 4], { ptr: [[0, 'L'], [2, 'R']], note: '3 + 4 > 6', red: [1] }),
      'gridFig(4)': gridFig(4),
      'permFig([3,2,4],[2,3,4])': permFig([3, 2, 4], [2, 3, 4]),
      'dictFig()': dictFig(),
      'autoFig(answer)': autoFig('nums = [2, 7, 11, 15], target = 9 → [0, 1]'),
      'autoFig(plain)': autoFig('try [3, 2, 4]'),
      'autoFig(none)': autoFig('no array here'),
      'mirrorFig(d)': mirrorFig(d),
      'mirrorFig(missing)': mirrorFig({ nums: [3, 2, 4, 8], t: 6 }),
      'memoFig(d)': memoFig(d),
      'memoFig(miss)': memoFig({ nums: [1, 2, 3], t: 100 }),
      'sortedFig(d)': sortedFig(d),
      'sortedFig(3,2,4)': sortedFig({ nums: [3, 2, 4], t: 6 }),
      'pairsFig(d)': pairsFig(d),
      'pairsFig(null)': pairsFig(null),
      'shiftEls': shiftEls([{ t: 'rect', x: 1, y: 2, w: 3, h: 4 }, { t: 'line', x1: 0, y1: 0, x2: 5, y2: 5 }, { t: 'dot', cx: 2, cy: 2 }, { t: 'path', d: 'M1 2 C3 4 5 6 7 8' }] as FigEl[], 10)
    }
    expect(Object.keys(mine).sort()).toEqual(Object.keys(golden.family).sort())
    for (const k of Object.keys(golden.family)) expect(json(mine[k]), k).toEqual(golden.family[k])
    // ideaFig on every card of the demo's board, as the prototype drew it at the end of its demo
    expect(golden.cards.length).toBeGreaterThan(10)
    for (const c of golden.cards) {
      const n = st.nodes.get(c.id)
      expect(n, c.id).toBeTruthy()
      expect(json(ideaFig(st, n)), c.id + ' (' + c.kind + ')').toEqual(c.fig)
    }
    // every branch of ideaFig is on that board
    expect(new Set(golden.cards.map((c) => c.fig?.kind ?? null))).toEqual(new Set(['example', null, 'pairs', 'sorted', 'mirror', 'memo']))
  })

  it('memoFig centred, highlighted cells inset', () => {
    const f = memoFig({ nums: [2, 7, 11, 15], t: 9 })
    const rects = f.els.filter((e): e is Extract<FigEl, { t: 'rect' }> => e.t === 'rect')
    const box = rects[rects.length - 1]
    const cells = rects.slice(0, -1)
    // the array's cells and the seen table share one centre line, the figure's own
    const left = Math.min(...cells.map((r) => r.x)), right = Math.max(...cells.map((r) => r.x + r.w))
    expect(Math.abs((left + right) / 2 - f.w / 2)).toBeLessThan(2)
    expect(box.x + box.w / 2).toBeCloseTo(f.w / 2, 5)
    // the highlighted cells (the pair found) sit 1.6 px inside their cell on every side, so the thick stroke stays in
    const hl = cells.filter((r) => r.hl)
    const plain = cells.filter((r) => !r.hl)
    expect(hl.length).toBe(2)
    expect(hl[0].w).toBeCloseTo(plain[0].w - 3.2, 5)
    expect(hl[0].h).toBeCloseTo(plain[0].h - 3.2, 5)
    expect(hl[0].y).toBeCloseTo(plain[0].y + 1.6, 5)
    // the seen label hangs to the left of the box, never inside it
    const seen = f.els.find((e) => e.t === 'text' && e.s === 'seen') as Extract<FigEl, { t: 'text' }>
    expect(seen.anchor).toBe('end')
    expect(seen.x).toBeLessThan(box.x)
  })

  it('ideaFig draws only on the learner\'s example data, and nothing for a diagram that has its figure', () => {
    const P: Op = { t: 1, op: 'problem', text: 'Two Sum: find two indices that add to target' }
    const idea = (id: string, text: string, kind: 'observation' | 'diagram' | 'example' = 'observation', fig: Fig | null = null): Op => ({ t: 2, op: 'idea', id, on: 'P', kind, text, fig })
    // no example data: words alone draw nothing
    expect(ideaFig(derive([P, idea('u1', 'keep a table of what I have seen')]), derive([P, idea('u1', 'keep a table of what I have seen')]).nodes.get('u1'))).toBeNull()
    const st = derive([P, idea('u1', 'nums = [3, 2, 4], target = 6', 'example'), idea('u2', 'keep a table of what I have seen'), idea('u3', 'draw the table', 'diagram', { w: 10, h: 10, els: [] })])
    expect(ideaFig(st, st.nodes.get('u2'))?.kind).toBe('memo')
    expect(ideaFig(st, st.nodes.get('u3'))).toBeNull()
    expect(ideaFig(st, st.nodes.get('u1'))?.caption).toBe('Your example, drawn.')
  })
})
