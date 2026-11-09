/**
 * The review sheet for Eric (Plan 3 Task 2, drawings are cards), rendered from the real app's DOM in the quiet test
 * mode, in the style of app/living/pen/pen-states.png. Each row is a crop of the real window around the cards it is
 * about, at true size, with a number, a short title and a plain description.
 *
 * Only with DRAW_SHEET=1 (it is a picture, not a test): writes review/drawing-cards.png.
 */
import { test, expect, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

test.setTimeout(240000)
test.skip(!process.env.DRAW_SHEET, 'DRAW_SHEET=1 builds the review sheet')

const W = 1440
const H = 900
const OUT = path.join(__dirname, '../../review/drawing-cards.png')

async function write(page: Page, text: string): Promise<void> {
  await page.locator('#pen').click()
  await page.keyboard.type(text, { delay: 4 })
  await page.keyboard.press('Enter')
}

async function rest(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 20000 })
  await page.waitForTimeout(1700) // the strokes finish drawing themselves
}

/** a PNG (data URL) of the window around cards `ids` (and any CSS selectors), with `pad` px around them */
async function crop(page: Page, sel: string[], pad = 28): Promise<string> {
  const r = await page.evaluate((sel) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const s of sel) for (const e of document.querySelectorAll(s)) {
      const b = e.getBoundingClientRect()
      x0 = Math.min(x0, b.left); y0 = Math.min(y0, b.top); x1 = Math.max(x1, b.right); y1 = Math.max(y1, b.bottom)
    }
    return { x0, y0, x1, y1 }
  }, sel)
  const x = Math.max(0, r.x0 - pad), y = Math.max(0, r.y0 - pad)
  const buf = await page.screenshot({ clip: { x, y, width: Math.min(W, r.x1 + pad) - x, height: Math.min(H, r.y1 + pad) - y } })
  return 'data:image/png;base64,' + buf.toString('base64')
}

const card = (id: string) => `.n[data-id="${id}"]`
const diagrams = (page: Page) => page.locator('.n.card.diagram').evaluateAll((es) => es.map((e) => (e as HTMLElement).dataset.id!))

test('the drawing cards review sheet', async () => {
  const { app, close } = await launchApp({ env: { FLUTTER_TEST_BRAIN: 'default' } })
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [W, H])
  await page.waitForSelector('#root *')
  const shots: string[] = []

  await page.click('#bNewBoard')
  await write(page, 'Find two numbers in a list that add up to a target.')
  await rest(page)

  // 1. "draw …": the Pen's side panel sketches it from the words; Enter places the ◫ card
  await page.locator('#pen').click()
  await page.keyboard.type('draw [2, 7, 11, 15]', { delay: 4 })
  await expect(page.locator('#drawp svg.ink')).toBeVisible()
  await page.waitForTimeout(1700)
  const panel = await crop(page, ['.penwrap', '#drawp'], 14)
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.card.diagram')).toHaveCount(1)
  const drawn = (await diagrams(page))[0]
  await rest(page)
  shots.push(panel, await crop(page, [card(drawn)], 40))

  // 2. a line with a shape: the Visualizer proposes its picture as a card of its own, linked to the line
  await write(page, 'e.g. nums [3, 2, 4] with target = 6 → [1, 2]')
  await expect(page.locator('.n.card.diagram')).toHaveCount(2, { timeout: 10000 })
  const pic = (await diagrams(page)).find((id) => id !== drawn)!
  const ex = await page.evaluate(() => window.__test!.camera().subject)
  await rest(page)
  const exId = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.n.card.example')].pop()!.dataset.id!)
  shots.push(await crop(page, [card(exId), card(pic)]))
  expect(ex).toBe(pic)

  // 3. the same picture (the same kind of figure on the same numbers) redrawn in place by a later line
  const before3 = await page.locator(card(pic) + ' svg.ink').innerHTML()
  await write(page, 'e.g. nums [3, 2, 4] with target = 7 → [0, 2]')
  await expect.poll(() => page.locator(card(pic) + ' svg.ink').innerHTML(), { timeout: 10000 }).not.toBe(before3)
  await rest(page)
  const ex1b = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.n.card.example')].pop()!.dataset.id!)
  shots.push(await crop(page, [card(exId), card(ex1b), card(pic)]))
  await expect(page.locator('.n.card.diagram')).toHaveCount(2)

  // 4. another kind of figure: a new picture, a new card (the example's card keeps its own)
  await write(page, 'keep a table of each number seen so far, and look up its partner')
  await expect(page.locator('.n.card.diagram')).toHaveCount(3, { timeout: 10000 })
  const pic2 = (await diagrams(page)).find((id) => id !== drawn && id !== pic)!
  await rest(page)
  const memoLine = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.n.card.observation')].pop()!.dataset.id!)
  shots.push(await crop(page, [card(memoLine), card(pic2)]))

  // 5. a line with no shape: no drawing, the board stays still
  await write(page, 'this feels too easy, there must be a catch somewhere')
  await page.waitForTimeout(2500)
  await rest(page)
  await expect(page.locator('.n.card.diagram')).toHaveCount(3)
  const quiet = await page.evaluate(() => window.__test!.camera().subject!)
  shots.push(await crop(page, [card(quiet)], 14))

  // 6. a fitted box: the card is its figure's width plus its padding (the figure's own bounds outlined, for the sheet)
  await page.evaluate((id) => {
    const svg = document.querySelector(`.n[data-id="${id}"] svg.ink`) as SVGElement
    svg.style.outline = '1px dashed #b3362c'
    const c = document.querySelector(`.n[data-id="${id}"]`) as HTMLElement
    c.style.outline = '1px solid #9a948a'
    c.style.outlineOffset = '8px'
  }, pic)
  await page.waitForTimeout(200)
  shots.push(await crop(page, [card(pic)], 30))

  const rows: Array<[string, string, string[]]> = [
    ['"draw …" gives a card', 'Type "draw …" and the side panel shows what lands. Asking for nothing but data (here the array) draws it at once, as the board\'s own figure. Asking for more ("as heights", "with pointers") goes to Claude first, with the board\'s own figure only as the fallback. Enter places it as a ◫ diagram card.', [shots[0], shots[1]]],
    ['A line with a shape gets a picture card', 'Your example has a shape (an arrangement of numbers), so the Visualizer proposes a picture: a ◫ card of its own beside the line, joined to it by a faint line. It becomes what the camera frames.', [shots[2]]],
    ['The same picture, updated in place', 'The same kind of picture of the same numbers (here the same array with another target) redraws that same card: one change, one calm glide only if it was out of view. No second card. Undo gives the old picture back.', [shots[3]]],
    ['A new picture is a new card', 'Another kind of picture ("keep a table…" draws the walk and its table) gets its own card, linked to the line it came from; the example\'s card keeps its picture. A picture never shows the answer pair until you have written it.', [shots[4]]],
    ['No shape, no drawing', 'A feeling or an opinion has no shape to draw. The Visualizer stays quiet and the board stays still.', [shots[5]]],
    ['A fitted box', 'The figure is drawn in its own bounds (dashed), and the card is the figure\'s width plus its padding (grey): no spare white space. The caption wraps under it.', [shots[6]]]
  ]
  await page.evaluate((rows) => {
    document.getElementById('root')!.style.display = 'none'
    for (const el of [document.documentElement, document.body]) { el.style.overflow = 'visible'; el.style.height = 'auto' }
    const s = document.createElement('div')
    s.id = '__sheet'
    s.innerHTML = `<style>
      #__sheet{background:var(--paper);color:var(--ink);font-family:var(--serif);padding:34px 40px 40px;width:1260px}
      #__sheet h1{font:500 29px var(--serif);margin:0 0 4px}#__sheet .lede{font:400 15px/1.5 var(--sans);color:var(--ink2);margin:0 0 20px;max-width:1000px}
      #__sheet .st{display:grid;grid-template-columns:280px 900px;gap:30px;border-top:1px solid var(--rule);padding:16px 0 22px}
      #__sheet h2{font:400 20px var(--serif);margin:0 0 4px;display:flex;gap:10px;align-items:baseline}#__sheet h2 b{font:500 13px var(--sans);color:var(--ink3)}
      #__sheet p{margin:0;font:400 14px/1.45 var(--serif);color:var(--ink2)}#__sheet .im{display:flex;flex-direction:column;align-items:center;gap:10px}
      #__sheet img{display:block;width:auto;height:auto;max-width:900px}
    </style><h1>Drawings are cards</h1>
    <p class="lede">No pictures in the margin or under ideas any more. A picture is a ◫ diagram card on the board, made only from your lines. Each row is the real app, at true size. Numbered so you can say which feel right.</p>
    ${rows.map(([t, d, imgs], i) => `<div class="st"><div><h2><b>${i + 1}</b>${t}</h2><p>${d}</p></div><div class="im">${imgs.map((im) => `<img src="${im}">`).join('')}</div></div>`).join('')}`
    document.body.appendChild(s)
  }, rows)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  mkdirSync(path.dirname(OUT), { recursive: true })
  await page.locator('#__sheet').screenshot({ path: OUT })
  await close()
})
