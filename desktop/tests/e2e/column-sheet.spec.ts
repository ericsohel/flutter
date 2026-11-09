/**
 * The review sheet for Eric (Plan 3 Task 4b): the program column through its states, rendered from the real app's DOM
 * in the quiet test mode, in the style of the pen-states sheet (app/living/pen/build.js). Each row is the real window
 * (or a crop of it) at true size, with a number, a short title and a plain description.
 *
 * Only with COLUMN_SHEET=1 (it is a picture, not a test): writes review/column-states.png.
 */
import { test, expect, type Page } from '@playwright/test'
import { launchApp, menuClick } from './support/launch'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

test.setTimeout(240000)
test.skip(!process.env.COLUMN_SHEET, 'COLUMN_SHEET=1 builds the review sheet')

const W = 1440
const H = 900
const OUT = path.join(__dirname, '../../review/column-states.png')

const rest = async (page: Page) => {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 20000 })
  await page.waitForTimeout(700)
}

async function write(page: Page, text: string): Promise<void> {
  await page.locator('#pen').click()
  await page.keyboard.type(text)
  await page.keyboard.press('Enter')
}

async function typeCode(page: Page, lines: string[]): Promise<void> {
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i]
    while (l.startsWith('<')) { await page.keyboard.press('Backspace'); l = l.slice(1) }
    await page.keyboard.type(l)
    if (i < lines.length - 1) await page.keyboard.press('Enter')
  }
}

async function piece(page: Page, lines: string[]): Promise<void> {
  await page.locator('#pen').click()
  await page.keyboard.type(lines[0])
  await expect(page.locator('.codebox')).toBeVisible()
  await typeCode(page, ['', ...lines.slice(1)])
}

const png = (b: Buffer) => 'data:image/png;base64,' + b.toString('base64')
/** the whole window */
const full = async (page: Page) => { await rest(page); return png(await page.screenshot()) }
/** the bottom of the window, around the Pen and its editor */
async function bottom(page: Page): Promise<string> {
  await rest(page)
  const r = await page.evaluate(() => {
    const wrap = document.querySelector('.penwrap')!.getBoundingClientRect()
    return { y: Math.max(0, wrap.top - 230), b: wrap.bottom + 14 }
  })
  return png(await page.screenshot({ clip: { x: 0, y: r.y, width: W, height: r.b - r.y } }))
}

test('the program column review sheet', async () => {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [W, H])
  await page.waitForSelector('#root *')
  const shots: Record<number, string> = {}
  await page.click('#bNewBoard')
  await write(page, 'Build Wordle: guess a hidden five-letter word in six tries')
  await write(page, 'How do I score a guess?')
  await write(page, "e.g. score('TRACE', 'CRANE') = '.GG.G'")

  // 1. code at the bottom: the first pieces are written in the Pen's editor and stay on the board
  await piece(page, ['def score(guess, secret):', "return ''.join('G' if g == s else '.' for g, s in zip(guess, secret))"])
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('#runp .chk')).toHaveCount(1, { timeout: 10000 })
  shots[1] = await full(page)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.card.code')).toHaveCount(1, { timeout: 10000 })
  await piece(page, ['def valid(word):', 'return len(word) == 5 and word.isalpha()'])
  await page.keyboard.press('Meta+Shift+Enter')
  await expect(page.locator('.n.card.code')).toHaveCount(2)

  // 2. the flag: the piece that makes a program (play calls score and valid)
  await piece(page, [
    'def play(secret, guesses):', 'for g in guesses:', 'if not valid(g):', 'continue', '<s = score(g, secret)', 'print(g, s)',
    "if s == 'GGGGG':", 'return True', '<<return False', "<print(play('CRANE', ['SLATE', 'TRACE', 'CRANE']))"
  ])
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('#flag')).toBeVisible()
  await expect(page.locator('#runp pre.out')).toBeVisible({ timeout: 10000 })
  shots[2] = await bottom(page)

  // 3. placed: the column slides in with every piece, the last run drawn; the board keeps one line per piece
  await page.keyboard.press('Meta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(page.locator('#column')).toBeVisible({ timeout: 10000 })
  await expect(page.locator('#lastrun svg.grid')).toBeVisible()
  shots[3] = await full(page)

  // 6. a board card on one line (a click opens its piece in the column)
  const sc = page.locator('.n.card.code.line').filter({ hasText: 'score' })
  await rest(page)
  shots[6] = png(await sc.screenshot({ animations: 'disabled' }))

  // 4. writing at half the screen: a line of code in the Pen hands off to the column
  await page.locator('#pen').click()
  await page.keyboard.type('def best_guess(words, history):')
  await expect(page.locator('#column .codebox')).toBeVisible()
  await typeCode(page, ['', 'return words[0]'])
  await page.waitForTimeout(500)
  shots[4] = await full(page)
  await page.keyboard.press('Escape')

  // 7. small fix or new version: an edit of a piece already on the board runs clean, and placing asks once
  await page.locator('#column .pc[data-piece="valid"] button.ed').click()
  await page.keyboard.press('Meta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Backspace')
  await page.keyboard.type("print(valid('CRANE'), valid('CRAN3'))")
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(page.locator('#choice')).toBeVisible({ timeout: 10000 })
  await page.waitForTimeout(500)
  shots[7] = await full(page)
  await page.locator('#fix').click()

  // 5. the rail: closed, the column is a 48 px rail of piece names
  await page.locator('#column .hd .close').click()
  await expect(page.locator('#rail')).toBeVisible()
  shots[5] = await full(page)

  // 8. a math board: nothing on the left
  await menuClick(app, 'new-problem')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await write(page, 'Why is 1 + 2 + … + n equal to n(n+1)/2?')
  await write(page, 'What happens if I write the sum twice, once backwards?')
  await write(page, 'e.g. 1+2+3+4 and 4+3+2+1: each column adds to 5')
  shots[8] = await full(page)

  const rows: Array<[string, string, string]> = [
    ['Code at the bottom', 'Small problems keep code on the board. The first pieces are written in the Pen, which grows into the editor and runs before it places. No column: there is nothing to hold yet.', shots[1]],
    ['The flag', 'play calls score and valid, so placing it makes a program. The editor says so before you place it: its code will move to its own column on the left.', shots[2]],
    ['The column with its pieces', 'One glide: the column slides in carrying every piece, 320 px wide. The newest piece is open, read-only, with its colours; the others fold to their first line; versions are one click away. The last run is drawn as the thing being built; ▶ play it runs the program again. On the board each piece is one line.', shots[3]],
    ['Writing at half the screen', 'From now on a line of code typed in the Pen jumps to the column, which widens to half the screen while you write. The board glides once so what you were looking at sits in the right half, readable. The Pen stays one line and says where it went. Never an editor in both places. Place it or press Esc and the column returns to 320 px, and the board glides back.', shots[4]],
    ['The rail', 'Close the column (‹) and it folds to a 48 px rail of piece names; the board gets the room back. Click a name to open the column at that piece. Open or closed is kept per board, in memory.', shots[5]],
    ['A board card on one line', 'Once there is a program, a piece\'s card on the board is one line: its name, its version and how its last run went. Click it and the column opens that piece.', shots[6]],
    ['Small fix or new version?', 'Editing a piece already on the board asks one thing when the edit runs clean: a small fix (that version updates in place) or a new idea (a new version, and the older one folds). Enter takes the new idea.', shots[7]],
    ['A math board', 'No code, no column and no rail: a math board has nothing on the left.', shots[8]]
  ]
  await page.evaluate((rows) => {
    document.getElementById('root')!.style.display = 'none'
    for (const el of [document.documentElement, document.body]) { el.style.overflow = 'visible'; el.style.height = 'auto' }
    document.getElementById('stage')?.remove()
    const s = document.createElement('div')
    s.id = '__sheet'
    s.innerHTML = `<style>
      #__sheet{background:var(--paper);color:var(--ink);font-family:var(--serif);padding:34px 40px 40px;width:1500px}
      #__sheet h1{font:500 29px var(--serif);margin:0 0 4px}#__sheet .lede{font:400 15px/1.5 var(--sans);color:var(--ink2);margin:0 0 20px;max-width:1100px}
      #__sheet .st{display:grid;grid-template-columns:300px 1120px;gap:30px;border-top:1px solid var(--rule);padding:16px 0 22px}
      #__sheet h2{font:400 20px var(--serif);margin:0 0 4px;display:flex;gap:10px;align-items:baseline}#__sheet h2 b{font:500 13px var(--sans);color:var(--ink3)}
      #__sheet p{margin:0;font:400 14px/1.45 var(--serif);color:var(--ink2)}#__sheet .im{display:flex;flex-direction:column;align-items:flex-start}
      #__sheet img{display:block;max-width:1120px;height:auto;border:1px solid #e4ddcf;border-radius:4px}
    </style><h1>The program column, through its states</h1>
    <p class="lede">Code is written at the bottom until the pieces make a program; then every piece lives in a column on the left, and the board keeps one line per piece. Each row is the real app (1440 × 900, shown at 1120 px where it is the whole window). Numbered so you can say which feel right.</p>
    ${rows.map(([t, d, img], i) => `<div class="st"><div><h2><b>${i + 1}</b>${t}</h2><p>${d}</p></div><div class="im"><img src="${img}"></div></div>`).join('')}`
    document.body.appendChild(s)
    // the whole window rows at 1120 px; crops at true size (screenshots are taken at the device's pixel ratio)
    for (const img of s.querySelectorAll('img')) {
      const im = img as HTMLImageElement
      const fit = () => { im.style.width = Math.min(1120, im.naturalWidth / devicePixelRatio) + 'px' }
      if (im.complete) fit()
      else im.onload = fit
    }
  }, rows)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(500)
  mkdirSync(path.dirname(OUT), { recursive: true })
  await page.locator('#__sheet').screenshot({ path: OUT })
  await close()
})
