// Regenerates tests/fixtures/figs-golden.json: runs the prototype's built-in figure family in headless chromium on the
// Two Sum example, so the desktop port can be checked against it.
// usage: node scripts/gen-fig-golden.mjs   (needs `npx playwright install chromium` once)
//
// It runs tests/fixtures/proto-figs/lantern-figs.js: a verbatim snapshot of the functions from app/lantern/lantern.html
// (its header names the source and date), never lantern.html itself, so the golden is reproducible from this commit.
// The board they read is tests/fixtures/proto-figs/two-sum-board.json: the prototype's Two Sum demo at its end.
// Every card's ideaFig is taken on that board, with the example data it was drawn on, and each family function is
// called on fixed inputs.
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const proto = path.resolve(here, '../tests/fixtures/proto-figs/lantern-figs.js')
const board = JSON.parse(readFileSync(path.resolve(here, '../tests/fixtures/proto-figs/two-sum-board.json'), 'utf8'))
const out = path.resolve(here, '../tests/fixtures/figs-golden.json')

const browser = await chromium.launch()
const page = await browser.newPage()
page.on('pageerror', (e) => console.error('page error:', e))
await page.setContent('<!doctype html><meta charset="utf-8"><title>proto figs</title>')
await page.addScriptTag({ content: readFileSync(proto, 'utf8') })
const golden = JSON.parse(await page.evaluate(([cards, problem]) => {
  const P = window.PROTO_FIGS
  P.setBoard(cards, problem)
  const { exampleData, ideaFig, arrFig, gridFig, permFig, dictFig, autoFig, mirrorFig, memoFig, sortedFig, pairsFig, shiftEls } = P
  const d = exampleData()
  return JSON.stringify({
    data: d,
    cards: cards.map((n) => ({ id: n.id, kind: n.kind, text: n.text, src: n.src ?? null, struck: !!n.struck, fig: ideaFig({ ...n, el: { querySelector: () => (n.svg ? {} : null) } }) })),
    family: {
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
      'shiftEls': shiftEls([{ t: 'rect', x: 1, y: 2, w: 3, h: 4 }, { t: 'line', x1: 0, y1: 0, x2: 5, y2: 5 }, { t: 'dot', cx: 2, cy: 2 }, { t: 'path', d: 'M1 2 C3 4 5 6 7 8' }], 10)
    }
  })
}, [board.cards, board.problem]))
await browser.close()
writeFileSync(out, JSON.stringify(golden, null, 1) + '\n')
console.log('wrote', out, golden.cards.length, 'cards')
