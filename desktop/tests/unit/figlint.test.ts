import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { figIssues } from '../../src/renderer/agents/guards'
import { dictFig, gridFig, memoFig, mirrorFig, pairsFig, permFig, sortedFig, autoFig } from '../../src/renderer/render/figs'
import type { Fig, Op } from '../../src/shared/types'

const fixtures = join(__dirname, '../fixtures')
const isFig = (f: unknown): f is Fig => !!f && typeof f === 'object' && Array.isArray((f as Fig).els)

/** every figure a recording holds: an idea's or a fig op's own, a live picture, a note's sketch */
function figsOf(ops: Op[]): Array<{ where: string; fig: Fig }> {
  const out: Array<{ where: string; fig: Fig }> = []
  ops.forEach((o, i) => {
    const f = (o as { fig?: unknown }).fig
    if (isFig(f)) out.push({ where: o.op + ' #' + i, fig: f })
  })
  return out
}

describe('the figure lint', () => {
  it('figIssues is 0 for every figure in app/review-sheet/allfigs.json and every fig/livefig/think.fig in tests/fixtures/run-*.json', () => {
    const all: Array<{ where: string; fig: Fig }> = []
    // a tracked copy of app/review-sheet/allfigs.json (that folder is not in the repo), so a clean checkout runs this
    const sheet = JSON.parse(readFileSync(join(fixtures, 'allfigs.json'), 'utf8')) as unknown[]
    expect(sheet.length).toBe(73)
    sheet.forEach((f, i) => { if (isFig(f)) all.push({ where: 'allfigs #' + i, fig: f }) })
    expect(all.length).toBe(sheet.length)
    const runs = readdirSync(fixtures).filter((f) => /^run-\d+\.json$/.test(f))
    expect(runs.length).toBe(8)
    for (const r of runs) {
      const j = JSON.parse(readFileSync(join(fixtures, r), 'utf8')) as { ops: Op[] }
      for (const x of figsOf(j.ops)) all.push({ where: r + ' ' + x.where, fig: x.fig })
    }
    const demo = JSON.parse(readFileSync(join(__dirname, '../../resources/demos/two-sum.json'), 'utf8')) as { ops: Op[] }
    for (const x of figsOf(demo.ops)) all.push({ where: 'two-sum ' + x.where, fig: x.fig })
    expect(all.length).toBeGreaterThan(100)
    const bad = all.filter((x) => figIssues(x.fig) > 0).map((x) => x.where + ': ' + figIssues(x.fig))
    expect(bad).toEqual([])
  })

  it('every built-in figure lints at 0', () => {
    const d = { nums: [2, 7, 11, 15], t: 9 }
    const figs: Fig[] = [
      autoFig('nums = [2, 7, 11, 15], target = 9 → [0, 1]')!, autoFig('[3, 2, 4]')!, gridFig(4), gridFig(5), permFig([3, 2, 4], [2, 3, 4]),
      dictFig(), mirrorFig(d), mirrorFig({ nums: [3, 2, 4, 8], t: 6 }), memoFig(d), memoFig({ nums: [3, 2, 4], t: 6 }), memoFig({ nums: [1, 2, 3], t: 100 }),
      sortedFig(d), sortedFig({ nums: [3, 2, 4], t: 6 }), pairsFig(d), pairsFig(null)
    ]
    expect(figs.map(figIssues)).toEqual(figs.map(() => 0))
  })

  it('every figure the test brain\'s Visualizer and drawing replies give lints at 0', () => {
    const dir = join(fixtures, 'brain')
    let n = 0
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const j = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Record<string, unknown>
      for (const role of ['visual', 'draw']) for (const r of (j[role] as unknown[] | undefined) ?? []) {
        const text = typeof r === 'string' ? r : (r as { text?: string }).text
        const fig = text ? JSON.parse(text) : null
        if (!isFig(fig)) continue
        n++
        expect(figIssues(fig), f + ' ' + role).toBe(0)
      }
    }
    expect(n).toBeGreaterThanOrEqual(4)
  })
})
