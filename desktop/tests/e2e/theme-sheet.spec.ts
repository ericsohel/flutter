/**
 * The review sheet for Eric (Plan 3 Task 6): the same board, light and dark side by side, rendered from the real app in
 * quiet test mode, in the style of app/living/pen/pen-states.png. The board has Flutter's dock, an example card, a
 * drawing card, a code card and a red pen.
 *
 * Only with THEME_SHEET=1 (it is a picture, not a test): writes review/themes.png.
 */
import { test, expect, type Page } from '@playwright/test'
import { launchApp, menuClick } from './support/launch'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

test.setTimeout(120000)
test.skip(!process.env.THEME_SHEET, 'THEME_SHEET=1 builds the review sheet')

const OUT = path.join(__dirname, '../../review/themes.png')
const fig = {
  w: 214, h: 70, about: 'the cells',
  els: [
    { t: 'rect', x: 6, y: 6, w: 32, h: 26, hl: false }, { t: 'rect', x: 39.6, y: 7.6, w: 28.8, h: 22.8, hl: true },
    { t: 'rect', x: 70, y: 6, w: 32, h: 26, hl: false }, { t: 'rect', x: 102, y: 6, w: 32, h: 26, hl: false },
    { t: 'text', x: 22, y: 23, s: '1', anchor: 'middle', mono: 1 }, { t: 'text', x: 54, y: 23, s: '2', anchor: 'middle', mono: 1 },
    { t: 'text', x: 86, y: 23, s: '3', anchor: 'middle', mono: 1 }, { t: 'text', x: 118, y: 23, s: '5', anchor: 'middle', mono: 1 },
    { t: 'arrow', x1: 54, y1: 58, x2: 54, y2: 36 }, { t: 'text', x: 54, y: 68, s: 'n = 2', anchor: 'middle', dim: 1 }
  ],
  caption: 'ways for n = 1, 2, 3, 4'
}
const CODE = 'def ways(n):\n    if n <= 2:\n        return n\n    return ways(n - 1) + ways(n - 2) + 1'
const OPS = [
  { t: 1, op: 'problem', text: 'In how many ways can you climb n stairs, taking 1 or 2 at a time?' },
  { t: 2, op: 'question', id: 'u1', parent: 'P', text: 'What happens for small n?' },
  { t: 3, op: 'idea', id: 'u2', on: 'u1', kind: 'example', text: 'e.g. ways(4) = 5' },
  { t: 4, op: 'idea', id: 'u3', on: 'u1', kind: 'example', text: 'n = 3: 1+1+1, 1+2, 2+1, so three ways', fig },
  { t: 5, op: 'idea', id: 'u4', on: 'u1', kind: 'attempt', text: CODE },
  { t: 6, op: 'redpen', id: 'u4', line: 'return ways(n - 1) + ways(n - 2) + 1', text: 'What does this line give for n = 4?', from: 'u2', test: 'ways(4)', result: '8', want: '5' },
  { t: 7, op: 'think', at: 'u4', text: 'What does this line give for n = 4? Your own example says 5.', tone: 'red', red: true }
]

const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
const png = (b: Buffer) => 'data:image/png;base64,' + b.toString('base64')

async function shoot(page: Page) {
  await settle(page)
  const full = png(await page.screenshot())
  const r = await page.evaluate(() => {
    const box = (sel: string) => { const b = document.querySelector(sel)!.getBoundingClientRect(); return { x: b.left, y: b.top, r: b.right, b: b.bottom } }
    const cards = ['.n[data-id="u3"]', '.n[data-id="u4"]'].map(box)
    const x = Math.min(...cards.map((c) => c.x)) - 24, y = Math.min(...cards.map((c) => c.y)) - 24
    const pen = document.querySelector('.penwrap')!.getBoundingClientRect()
    const dock = document.getElementById('dock')!.getBoundingClientRect()
    return {
      cards: { x, y, width: Math.max(...cards.map((c) => c.r)) + 24 - x, height: Math.max(...cards.map((c) => c.b)) + 24 - y },
      dock: { x: pen.left - 20, y: dock.top - 12, width: pen.width + 40, height: pen.bottom + 12 - (dock.top - 12) }
    }
  })
  return { full, cards: png(await page.screenshot({ clip: r.cards })), dock: png(await page.screenshot({ clip: r.dock })) }
}

test('the themes review sheet', async () => {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [1440, 900])
  await page.waitForSelector('#root *')
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await page.evaluate((ops) => window.__test!.loadOps(ops as never), OPS)
  await expect(page.locator('.n[data-id="u4"]')).toBeVisible()
  await page.waitForTimeout(1800)
  const light = await shoot(page)
  await menuClick(app, 'theme-dark')
  await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('dark')
  await page.waitForTimeout(1200)
  const dark = await shoot(page)

  await page.evaluate(([light, dark]) => {
    document.getElementById('root')!.style.display = 'none'
    for (const el of [document.documentElement, document.body]) { el.style.overflow = 'visible'; el.style.height = 'auto' }
    // the sheet itself is always on light paper, so both boards sit on it as pictures
    document.documentElement.setAttribute('data-theme', 'light')
    const s = document.createElement('div')
    s.id = '__sheet'
    const row = (n: number, t: string, d: string, a: string, b: string) =>
      `<div class="st"><div class="tx"><h2><b>${n}</b>${t}</h2><p>${d}</p></div><div class="pair"><figure><img src="${a}"><figcaption>light</figcaption></figure><figure><img src="${b}"><figcaption>dark</figcaption></figure></div></div>`
    s.innerHTML = `<style>
      #__sheet{background:var(--paper);color:var(--ink);font-family:var(--serif);padding:34px 40px 40px;width:1500px}
      #__sheet h1{font:500 29px var(--serif);margin:0 0 4px}#__sheet .lede{font:400 15px/1.5 var(--sans);color:var(--ink2);margin:0 0 20px;max-width:1000px}
      #__sheet .st{display:grid;grid-template-columns:240px 1180px;gap:30px;border-top:1px solid var(--rule);padding:16px 0 22px}
      #__sheet h2{font:400 20px var(--serif);margin:0 0 4px;display:flex;gap:10px;align-items:baseline}#__sheet h2 b{font:500 13px var(--sans);color:var(--ink3)}
      #__sheet p{margin:0;font:400 14px/1.45 var(--serif);color:var(--ink2)}
      #__sheet .pair{display:flex;gap:20px;align-items:flex-start}#__sheet figure{margin:0;flex:1;min-width:0}
      #__sheet img{display:block;width:100%;height:auto;border:1px solid var(--rule);border-radius:4px}
      #__sheet figcaption{font:500 12px var(--sans);color:var(--ink3);margin-top:6px;text-transform:uppercase;letter-spacing:.08em}
      #__sheet .st.small .pair{display:grid;grid-template-columns:auto auto;justify-content:start}#__sheet .st.small img{width:auto;max-width:100%}
    </style><h1>One board, light and dark</h1>
    <p class="lede">Each board keeps its own theme: View › Theme sets it (Light, Dark or Match System), the list and new boards follow the Mac. The window under the page takes the same paper, so nothing flashes. Both sides are the real app, with the same board: the dock, an example, a drawing card, a code card and a red pen.</p>
    ${row(1, 'The whole board', 'The same board in both themes. Ink, rules, links, the fog and the red all come from the same tokens, so they are the same colours seen the other way round.', light.full, dark.full)}
    ${row(2, 'The dock and the Pen', 'Flutter\'s line, the red pen\'s question and the Pen, at true size.', light.dock, dark.dock).replace('class="st"', 'class="st small"')}
    ${row(3, 'Drawing and code', 'The highlighted cell is only a heavier stroke in light; in dark it is also lightly filled, so it still stands out. The code keeps its quiet colours and the red pen underlines the line in red.', light.cards, dark.cards).replace('class="st"', 'class="st small"')}`
    document.body.appendChild(s)
  }, [light, dark] as const)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  mkdirSync(path.dirname(OUT), { recursive: true })
  await page.locator('#__sheet').screenshot({ path: OUT })
  await close()
})
