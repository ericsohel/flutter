/**
 * The review sheet for Eric (Plan 3 Task 0): Flutter's dock through its states, rendered from the real app's DOM in
 * the quiet test mode, in the style of app/living/pen/pen-states.png (builder: app/living/pen/build.js). Each row is
 * a crop of the real window around the Pen, at true size, with a number, a short title and a plain description.
 *
 * Only with DOCK_SHEET=1 (it is a picture, not a test): writes review/dock-states.png.
 */
import { test, expect, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

test.setTimeout(240000)
test.skip(!process.env.DOCK_SHEET, 'DOCK_SHEET=1 builds the review sheet')

const W = 1440
const H = 900
const OUT = path.join(__dirname, '../../review/dock-states.png')

async function write(page: Page, text: string): Promise<void> {
  await page.locator('#pen').click()
  await page.keyboard.type(text, { delay: 4 })
  await page.keyboard.press('Enter')
}

const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

/** a PNG (data URL) of the window around the Pen: the dock and whatever is open above it, and `above` px of board */
async function crop(page: Page, above = 70, extra?: string): Promise<string> {
  await settle(page)
  const r = await page.evaluate(([extra]) => {
    const wrap = document.querySelector('.penwrap')!.getBoundingClientRect()
    let top = document.getElementById('dock')!.getBoundingClientRect().top
    if (extra) top = Math.min(top, document.querySelector(extra)!.getBoundingClientRect().top)
    return { x: wrap.left - 40, y: top, w: wrap.width + 80, b: wrap.bottom + 14 }
  }, [extra] as const)
  const y = Math.max(0, r.y - above)
  const buf = await page.screenshot({ clip: { x: r.x, y, width: r.w, height: r.b - y } })
  return 'data:image/png;base64,' + buf.toString('base64')
}

test('the dock review sheet', async () => {
  // the margin fixture, each coach reply led by an empty piece: his first sentence comes one gap (1.1 s) after the ask,
  // so the thinking state can be captured before anything streams
  const dir = mkdtempSync(path.join(tmpdir(), 'flutter-sheet-brain-'))
  const script = JSON.parse(readFileSync(path.join(__dirname, '../fixtures/brain/margin.json'), 'utf8'))
  for (const r of script.coach) if (r && Array.isArray(r.pieces)) r.pieces.unshift('')
  writeFileSync(path.join(dir, 'margin.json'), JSON.stringify(script))
  const { app, close } = await launchApp({ env: { FLUTTER_TEST_BRAIN: 'margin', FLUTTER_TEST_BRAIN_DIR: dir } })
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [W, H])
  await page.waitForSelector('#root *')
  const shots: Record<number, string> = {}

  // 1. resting: a new board, nothing said yet
  await page.click('#bNewBoard')
  await expect(page.locator('#fstate')).toHaveText('listening')
  await page.waitForTimeout(600)
  shots[1] = await crop(page)

  // 2. thinking, 3. a note streaming
  await write(page, 'In how many ways can you climb a staircase of n steps, taking 1 or 2 steps at a time?')
  await expect(page.locator('#fstate')).toHaveText('thinking…')
  await expect(page.locator('#fnow .thought')).toHaveCount(0)
  shots[2] = await crop(page)
  await expect(page.locator('#fnow .thought .s')).toHaveCount(2, { timeout: 15000 })
  await page.waitForTimeout(900)
  shots[3] = await crop(page)
  await expect(page.locator('#fnow .thought .s')).toHaveCount(3, { timeout: 15000 })
  await expect(page.locator('#fstate')).not.toHaveText('thinking…', { timeout: 15000 })

  // more notes, then 6. earlier notes open
  await write(page, 'One step: only one way. Two steps: 1+1 or 2, so two ways.')
  await expect(page.locator('#fnow .tone')).toHaveText('warmer', { timeout: 15000 })
  await expect(page.locator('#fstate')).not.toHaveText('thinking…', { timeout: 15000 })
  await write(page, 'Three steps: 1+1+1, 1+2, 2+1, so three ways.')
  await expect(page.locator('#fnow .thought')).toContainText('Warmer still.', { timeout: 15000 })
  await expect(page.locator('#fstate')).not.toHaveText('thinking…', { timeout: 15000 })
  await write(page, 'What does the last move tell me?')
  await expect(page.locator('#earlier')).toHaveText('3 earlier notes', { timeout: 15000 })
  await expect(page.locator('#fstate')).not.toHaveText('thinking…', { timeout: 15000 })
  await page.waitForTimeout(800)
  await page.click('#earlier')
  await page.waitForTimeout(900)
  shots[6] = await crop(page)
  await page.click('#earlier')

  // 7. a red pen note
  await page.locator('#pen').click()
  await page.locator('#pen').fill('def ways(n):\n    if n <= 2:\n        return n\n    return ways(n - 1) + ways(n - 2) + 1')
  await page.keyboard.press('Meta+Shift+Enter') // the editor places it unrun (Plan 3 Task 4a)
  // Flutter's red pen is a question; it is red only while one of the learner's own checks fails (none here)
  await expect(page.locator('#fnow .thought')).toContainText('What does this line return?', { timeout: 10000 })
  await expect(page.locator('#fstate')).not.toHaveText('thinking…', { timeout: 15000 })
  await page.waitForTimeout(900)
  shots[7] = await crop(page)

  // 8. offline: the top bar says so, and the local habits answer by the Pen
  await write(page, 'e.g. four steps = 5 ways')
  await expect(page.locator('#offline')).toHaveText('Flutter is offline · local rules', { timeout: 10000 })
  await expect(page.locator('#fnow .thought')).toContainText('A concrete case.')
  await page.waitForTimeout(900)
  const bar = await page.evaluate(() => {
    const r = document.getElementById('offline')!.getBoundingClientRect()
    return { x: r.left - 16, y: 4, width: r.width + 32, height: 40 }
  })
  const top = 'data:image/png;base64,' + (await page.screenshot({ clip: bar })).toString('base64')
  shots[8] = await crop(page)

  // 4. a note with a sketch (applied after the coach went offline: nothing else answers), 5. the sketch open
  const fig = {
    w: 210, h: 66,
    els: [
      { t: 'rect', x: 6, y: 18, w: 28, h: 28 }, { t: 'rect', x: 40, y: 18, w: 28, h: 28 }, { t: 'rect', x: 74, y: 18, w: 28, h: 28 },
      { t: 'text', x: 20, y: 36, s: '?', anchor: 'middle', italic: 1 }, { t: 'text', x: 54, y: 36, s: '?', anchor: 'middle', italic: 1 },
      { t: 'text', x: 88, y: 36, s: '?', anchor: 'middle', italic: 1 },
      { t: 'arrow', x1: 112, y1: 32, x2: 152, y2: 32 },
      { t: 'rect', x: 160, y: 18, w: 40, h: 28, dash: 1 }, { t: 'text', x: 180, y: 36, s: 'last', anchor: 'middle', dim: 1 }
    ],
    caption: 'Every way ends with one last move. What can it be?'
  }
  await page.evaluate((fig) => window.__test!.apply([{ t: Date.now(), op: 'think', at: 'u3', text: 'Sort the ways by their last move. What is left before it?', tone: 'hint', fig } as never]), fig)
  await expect(page.locator('#thumb')).toBeVisible()
  await page.waitForTimeout(900)
  shots[4] = await crop(page)
  await page.locator('#thumb').click()
  await expect(page.locator('#sketch')).toBeVisible()
  await page.waitForTimeout(1500)
  shots[5] = await crop(page)
  await page.keyboard.press('Escape')

  const rows: Array<[string, string, string]> = [
    ['Resting', 'A new board. His line sits just above the Pen, as wide as it. The butterfly rests at its start; he is listening.', shots[1]],
    ['Thinking', 'You placed a line. He says thinking… and the butterfly flaps. Nothing else moves; the board keeps the full width.', shots[2]],
    ['A note streaming', 'His reply arrives a sentence at a time, each fading in. Only checked sentences show; the tone label would sit before them.', shots[3]],
    ['A note with a sketch', 'When he has a picture of his question, a small thumbnail takes the butterfly\'s place. It shows the question, never the answer.', shots[4]],
    ['The sketch open', 'Click the thumbnail: the sketch opens above the line in the board\'s ink. A second click, or Esc, closes it. The camera stays put.', shots[5]],
    ['Earlier notes open', 'Click "N earlier notes" at the end of the line: they open upward from the line, the newest nearest it, each saying what it was about. Click one to glide to its card.', shots[6]],
    ['A red pen note', 'A question back to your own examples, never a test or the line. Red, labelled red pen, only while one of your own checks fails.', shots[7]],
    ['Offline', 'Claude cannot be reached. The top bar says so once, and the local habits keep answering on the same line.', shots[8]]
  ]
  // the sheet, laid out in the app's own page (its fonts and colours), then captured whole
  await page.evaluate(([rows, top]) => {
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
      #__sheet img{display:block;width:auto;height:auto;max-width:900px}#__sheet .bar{border:1px dashed var(--rule);border-radius:4px}
    </style><h1>Flutter by the Pen, through its states</h1>
    <p class="lede">The right margin is gone. Flutter speaks on one quiet line just above the Pen, and everything else opens upward from it. Each row is the real app, at true size. Numbered so you can say which feel right.</p>
    ${rows.map(([t, d, img], i) => `<div class="st"><div><h2><b>${i + 1}</b>${t}</h2><p>${d}</p></div><div class="im">${i === 7 ? `<img class="bar" src="${top}">` : ''}<img src="${img}"></div></div>`).join('')}`
    document.body.appendChild(s)
  }, [rows, top] as const)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  mkdirSync(path.dirname(OUT), { recursive: true })
  await page.locator('#__sheet').screenshot({ path: OUT })
  await close()
  rmSync(dir, { recursive: true, force: true })
})
