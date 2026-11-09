// Regenerates tests/fixtures/figs-golden.json: runs the prototype's built-in figure family (app/lantern/lantern.html
// L298-321, L793-830) in headless chromium on the Two Sum example, so the desktop port can be checked against it.
// usage: node scripts/gen-fig-golden.mjs   (needs `npx playwright install chromium` once)
//
// The prototype's Two Sum demo plays to its end first (as gen-two-sum.mjs does); then every card's ideaFig is taken
// from that board, with the example data it was drawn on, and each family function is called on fixed inputs.
import { chromium } from '@playwright/test'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const html = path.resolve(here, '../../app/lantern/lantern.html')
const out = path.resolve(here, '../tests/fixtures/figs-golden.json')

// the prototype keeps its functions inside one closure and exposes some on window.LANTERN.fig; a temporary copy of
// the page (it loads nothing by a relative URL) also exposes exampleData, ideaFig, shiftEls and the board's nodes
const src = readFileSync(html, 'utf8')
const hook = 'fig:{figIssues,'
if (!src.includes(hook)) throw new Error('lantern.html no longer exposes LANTERN.fig as expected')
const copy = path.join(mkdtempSync(path.join(os.tmpdir(), 'figs-golden-')), 'lantern.html')
writeFileSync(copy, src.replace(hook, 'fig:{exampleData,ideaFig,shiftEls,nodes:()=>nodes,figIssues,'))

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
await page.addInitScript(() => { window.__fast = 20 })
page.on('pageerror', (e) => console.error('page error:', e))
await page.goto('file://' + copy)
await page.waitForSelector('#bPlay:not([hidden])', { timeout: 30000 })
await page.waitForSelector('#bPlay', { state: 'hidden', timeout: 300000 })
const golden = JSON.parse(await page.evaluate(() => {
  const { exampleData, ideaFig, arrFig, gridFig, permFig, dictFig, autoFig, mirrorFig, memoFig, sortedFig, pairsFig, shiftEls } = window.LANTERN.fig
  const nodes = window.LANTERN.fig.nodes()
  const d = exampleData()
  const cards = nodes.filter((n) => n.type === 'i').map((n) => ({ id: n.id, kind: n.kind, text: n.text, src: n.src ?? null, struck: !!n.struck, fig: ideaFig(n) }))
  return JSON.stringify({
    data: d,
    cards,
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
}))
await browser.close()
writeFileSync(out, JSON.stringify(golden, null, 1) + '\n')
console.log('wrote', out, golden.cards.length, 'cards')
