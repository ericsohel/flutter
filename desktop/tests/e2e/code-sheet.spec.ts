/**
 * The review sheet for Eric (Plan 3 Task 4a): the Pen and the code editor through their states, rendered from the real
 * app's DOM in the quiet test mode, in the style of app/living/pen/pen-states.png (builder: app/living/pen/build.js).
 * Each row is a crop of the real window around the Pen (or a card), at true size, with a number, a short title and a
 * plain description.
 *
 * Only with CODE_SHEET=1 (it is a picture, not a test): writes review/pen-editor-states.png.
 */
import { test, expect, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

test.setTimeout(240000)
test.skip(!process.env.CODE_SHEET, 'CODE_SHEET=1 builds the review sheet')

const W = 1440
const H = 900
const OUT = path.join(__dirname, '../../review/pen-editor-states.png')

const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

async function write(page: Page, text: string): Promise<void> {
  await page.locator('#pen').click()
  await page.keyboard.type(text)
  await page.keyboard.press('Enter')
}

/** a PNG (data URL) of the Pen (and what is tucked under it), without Flutter's line above it */
async function crop(page: Page): Promise<string> {
  await settle(page)
  await page.waitForTimeout(450)
  const r = await page.evaluate(() => {
    const wrap = document.querySelector('.penwrap')!.getBoundingClientRect()
    const pen = document.querySelector('.penwrap .pen')!.getBoundingClientRect()
    return { x: wrap.left - 24, y: pen.top - 5, w: wrap.width + 48, b: wrap.bottom + 12 }
  })
  const buf = await page.screenshot({ clip: { x: r.x, y: r.y, width: r.w, height: r.b - r.y } })
  return 'data:image/png;base64,' + buf.toString('base64')
}

/** a PNG of one card on the board */
async function cardShot(page: Page, sel: string): Promise<string> {
  await settle(page)
  await page.waitForTimeout(900)
  const buf = await page.locator(sel).screenshot({ animations: 'disabled' })
  return 'data:image/png;base64,' + buf.toString('base64')
}

/** type code the way a person does: Enter keeps the indent; a leading `<` is one Backspace (one indent level) */
async function typeCode(page: Page, lines: string[]): Promise<void> {
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i]
    while (l.startsWith('<')) { await page.keyboard.press('Backspace'); l = l.slice(1) }
    await page.keyboard.type(l)
    if (i < lines.length - 1) await page.keyboard.press('Enter')
  }
}

test('the Pen and editor review sheet', async () => {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [W, H])
  await page.waitForSelector('#root *')
  const shots: Record<number, string> = {}
  await page.click('#bNewBoard')
  await write(page, 'Score a Wordle guess against the secret word')
  await write(page, 'How do I score a guess?')
  await page.keyboard.press('Escape')

  // 1. resting
  await page.locator('#pen').click()
  shots[1] = await crop(page)
  // 2. an example, 3. a question, 4. a counter, 5. a claim, 6. a drawing: the slim line says where each lands
  await page.keyboard.type("e.g. score('TRACE', 'CRANE') = '.GGYG'")
  shots[2] = await crop(page)
  await page.keyboard.press('Enter')
  await page.keyboard.type('What if the guess has the same letter twice?')
  shots[3] = await crop(page)
  await page.keyboard.press('Meta+a')
  await page.keyboard.press('Backspace')
  await page.keyboard.type("but score('SPEED', 'ABIDE') should be '..Y.Y'")
  shots[4] = await crop(page)
  await page.keyboard.press('Enter')
  await page.keyboard.type('claim: greens first, then each yellow takes one letter from what is left of the secret')
  shots[5] = await crop(page)
  await page.keyboard.press('Meta+a')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('draw the guess [S, P, E, E, D] under the secret')
  shots[6] = await crop(page)
  await page.keyboard.press('Meta+a')
  await page.keyboard.press('Backspace')

  // 7. code begins: the Pen grows into the editor; checks from your cards
  await page.keyboard.type('def score(guess, secret):')
  await expect(page.locator('.codebox')).toBeVisible()
  await typeCode(page, ['', 'out = []', 'for g, s in zip(guess, secret):', "if g == s: out.append('G')"])
  shots[7] = await crop(page)
  // 8. it runs: your checks, right or wrong
  await typeCode(page, ['', "elif g in secret: out.append('Y')", "else: out.append('.')", "<return ''.join(out)"])
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('#runp .chk.no')).toHaveCount(1, { timeout: 10000 })
  shots[8] = await crop(page)
  // 10. placed: the card with its output (Enter on an empty last line)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.card.code')).toHaveCount(1, { timeout: 10000 })
  const v1 = (await page.locator('.n.card.code').getAttribute('data-id'))!
  shots[10] = await cardShot(page, `.n[data-id="${v1}"]`)

  // 9. an error, while editing: the plain message on its line; the board keeps v1
  await page.locator(`.n[data-id="${v1}"] button.edit`).click()
  await expect(page.locator('.codebox')).toBeVisible()
  await page.locator('.codebox .cm-line').nth(1).click()
  await page.keyboard.press('End')
  await page.keyboard.press('Shift+Home')
  await page.keyboard.type("out = ['.'] * 5")
  await page.keyboard.press('Enter')
  await page.keyboard.type('left = Counter(s for g, s in zip(guess, secret) if g != s)')
  await page.keyboard.press('Meta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Backspace')
  await page.keyboard.type("print(score('SPEED', 'ABIDE'))")
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('#runerr')).toBeVisible({ timeout: 10000 })
  shots[9] = await crop(page)
  // 11. tucked away
  await page.keyboard.press('Escape')
  await expect(page.locator('#tucked')).toBeVisible()
  shots[11] = await crop(page)
  // 12. a new version: v1 folds behind it, one click away
  await page.locator('#tucked').click()
  await page.locator('.codebox .cm-line').nth(0).click()
  await page.keyboard.press('Home')
  await page.keyboard.type('from collections import Counter')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Meta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(page.locator('#choice')).toBeVisible({ timeout: 10000 })
  await page.keyboard.press('Enter')
  await expect(page.locator(`.n[data-id="${v1}"]`)).toHaveCount(0, { timeout: 10000 })
  await page.locator('.n.card.code button.vers').click()
  await expect(page.locator('.n.card.code .vlist .v')).toHaveCount(1)
  shots[12] = await cardShot(page, '.n.card.code')

  const rows: Array<[string, string, string]> = [
    ['Resting', 'An empty box. No kind chip, no "on …" label, no hint line. ⌘/ asks Flutter for a hint; ⌘E opens the editor.', shots[1]],
    ['An example', 'As you write, one slim line under the words says what it lands as and where. Enter (or the Enter ↵ tag) places exactly that.', shots[2]],
    ['A question', 'End with ? and the line says a new question opens from the one you are on, and your next lines go under it.', shots[3]],
    ['A counter', 'Start with "but" and it lands as a counter. Offline, the Pen names what it refutes; with Claude, the Scribe decides, so the line says only where.', shots[4]],
    ['Closing a question', 'Start with "claim:" and the line says which question it closes.', shots[5]],
    ['A drawing', '"draw …" is the one place words get a side panel: it sketches from your words (the built-in drawing for now). Anything unclear stays blank.', shots[6]],
    ['Code begins', 'A line that reads as code grows the Pen into the editor in one widening. The piece is named from its first line. Your own example and counter cards are offered as checks; nothing else is.', shots[7]],
    ['It runs: your checks', '⌘↵ runs it in place. Your checks show right or wrong; a failing check is not a reason to hold it back. Enter on an empty last line (or the button) places it.', shots[8]],
    ['An error', 'A run that fails shows the plain error on its line, and nothing more: no fix, no hint. It never reaches the board (⌘⇧↵ places it anyway, on purpose). Flutter sees the failed run as context.', shots[9]],
    ['On the board', 'A clean run placed the card, with its output. Keywords, numbers and comments take the gallery\'s quiet ink. "edit" opens it in the editor.', shots[10]],
    ['Tucked away', 'Esc folds the editor to one line under the Pen, keeping its code and its last run. Click it (or ⌘E) to open it again where you were.', shots[11]],
    ['A new version', 'Editing a card makes a new version only on a clean run; the older one folds behind it as "1 earlier version", one line each when opened.', shots[12]]
  ]
  await page.evaluate((rows) => {
    document.getElementById('root')!.style.display = 'none'
    for (const el of [document.documentElement, document.body]) { el.style.overflow = 'visible'; el.style.height = 'auto' }
    const s = document.createElement('div')
    s.id = '__sheet'
    s.innerHTML = `<style>
      #__sheet{background:var(--paper);color:var(--ink);font-family:var(--serif);padding:34px 40px 40px;width:1500px}
      #__sheet h1{font:500 29px var(--serif);margin:0 0 4px}#__sheet .lede{font:400 15px/1.5 var(--sans);color:var(--ink2);margin:0 0 20px;max-width:1100px}
      #__sheet .st{display:grid;grid-template-columns:300px 1120px;gap:30px;border-top:1px solid var(--rule);padding:16px 0 22px}
      #__sheet h2{font:400 20px var(--serif);margin:0 0 4px;display:flex;gap:10px;align-items:baseline}#__sheet h2 b{font:500 13px var(--sans);color:var(--ink3)}
      #__sheet p{margin:0;font:400 14px/1.45 var(--serif);color:var(--ink2)}#__sheet .im{display:flex;flex-direction:column;align-items:center}
      #__sheet img{display:block;width:auto;height:auto;max-width:1120px}
    </style><h1>The Pen and the code editor, through their states</h1>
    <p class="lede">The Pen is an empty box with one slim line saying where your words land. Code grows it into a quiet editor that runs before it places. Each row is the real app, at true size. Numbered so you can say which feel right.</p>
    ${rows.map(([t, d, img], i) => `<div class="st"><div><h2><b>${i + 1}</b>${t}</h2><p>${d}</p></div><div class="im"><img src="${img}"></div></div>`).join('')}`
    document.body.appendChild(s)
  }, rows)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  mkdirSync(path.dirname(OUT), { recursive: true })
  await page.locator('#__sheet').screenshot({ path: OUT })
  await close()
})
