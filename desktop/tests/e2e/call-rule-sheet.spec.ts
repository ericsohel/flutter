/**
 * The review sheet for Eric: the call rule (app/living/trigger/trigger-rule.png) in the real app, through the mock's
 * six rows, rendered from the app's DOM in the quiet test mode, in the style of the pen-states sheet. Each row is the
 * real window (or a crop of it), with a number, a short title and a plain description; rows 3 to 5 show before and
 * after.
 *
 * Only with CALL_SHEET=1 (it is a picture, not a test): writes review/call-rule.png.
 */
import { test, expect, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import type { Op } from '../../src/shared/types'

test.setTimeout(240000)
test.skip(!process.env.CALL_SHEET, 'CALL_SHEET=1 builds the review sheet')

const W = 1440
const H = 900
const OUT = path.join(__dirname, '../../review/call-rule.png')

const rest = async (page: Page) => {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 20000 })
  await page.waitForTimeout(700)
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
const board = async (page: Page, ops: Op[]) => {
  await page.evaluate((o) => window.__test!.loadOps(o as never), ops)
  await page.waitForSelector('.penwrap[data-ready="1"]')
}

const png = (b: Buffer) => 'data:image/png;base64,' + b.toString('base64')
const full = async (page: Page) => { await rest(page); return png(await page.screenshot()) }
/** the bottom of the window, around the Pen and its editor */
async function bottom(page: Page): Promise<string> {
  await rest(page)
  const r = await page.evaluate(() => {
    const wrap = document.querySelector('.penwrap')!.getBoundingClientRect()
    return { y: Math.max(0, wrap.top - 60), b: wrap.bottom + 14 }
  })
  return png(await page.screenshot({ clip: { x: 0, y: r.y, width: W, height: r.b - r.y } }))
}
/** a card and what is around it */
async function around(page: Page, id: string, pad = 60): Promise<string> {
  const r = (await page.locator(`.n[data-id="${id}"]`).boundingBox())!
  const x = Math.max(0, r.x - pad), y = Math.max(0, r.y - pad)
  return png(await page.screenshot({ clip: { x, y, width: Math.min(W - x, r.width + 2 * pad + 40), height: Math.min(H - y, r.height + 2 * pad) } }))
}

const q = (id: string, text: string, t: number): Op => ({ t, op: 'question', id, parent: 'P', text })
const code = (id: string, on: string, text: string, t: number): Op => ({ t, op: 'idea', id, on, kind: 'attempt', text, fig: null })
const TWO_SUM: Op[] = [
  { t: 0, op: 'problem', text: 'Which two numbers add to the target?' },
  q('u1', 'Which pair adds up?', 1),
  code('u2', 'u1', 'def two_sum(nums, target):\n    for i in range(len(nums)):\n        for j in range(len(nums)):\n            if nums[i] + nums[j] == target:\n                return [i, j]', 2),
  code('u3', 'u1', 'def two_sum(nums, target):\n    for i in range(len(nums)):\n        for j in range(i + 1, len(nums)):\n            if nums[i] + nums[j] == target:\n                return [i, j]', 3),
  code('u4', 'u1', 'def two_sum(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n        if target - x in seen:\n            return [seen[target - x], i]\n        seen[x] = i', 4)
]
const WORDLE: Op[] = [
  { t: 0, op: 'problem', text: 'How do I score a guess?' },
  q('u1', 'What does a guess tell me?', 1),
  { t: 2, op: 'idea', id: 'u2', on: 'u1', kind: 'example', text: 'secret CRANE, guess TRACE: R, A, E are in place', fig: null },
  code('u3', 'u1', "def score(guess, secret):\n    return ''.join('G' if g == s else '.' for g, s in zip(guess, secret))", 3),
  code('u4', 'u1', 'def valid(word):\n    return len(word) == 5', 4)
]
const PLAY = ['def play(secret, guesses):', 'for turn, g in enumerate(guesses, 1):', 'if not valid(g):', 'continue', '<if score(g, secret) == "GGGGG":', 'return turn']
const WORDS: Op[] = [
  { t: 0, op: 'problem', text: 'Clean up a messy word list' },
  q('u1', 'What is messy about it?', 1),
  code('u2', 'u1', 'def strip(w):\n    return w.strip().lower()', 2),
  code('u3', 'u1', 'def dedupe(ws):\n    return list(dict.fromkeys(ws))', 3)
]
const MATHS: Op[] = [
  { t: 0, op: 'problem', text: 'Why is the sum of two odd numbers even?' },
  q('u1', 'What if one is even?', 1),
  { t: 2, op: 'idea', id: 'u2', on: 'u1', kind: 'example', text: '3 + 5 = 8, 7 + 9 = 16', fig: null },
  { t: 3, op: 'idea', id: 'u3', on: 'u1', kind: 'observation', text: 'Write them as 2a+1 and 2b+1. Their sum is 2(a+b+1), which is 2 times something.', fig: null }
]

test('the call-rule sheet (real app, quiet test mode)', async () => {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [W, H])
  await page.waitForSelector('#root *')
  await page.waitForFunction(() => typeof window.__test?.loadOps === 'function')
  const shots: string[][] = []

  // 1. three tries at two_sum
  await board(page, TWO_SUM)
  await expect(page.locator('#column')).toHaveCount(0)
  shots[1] = [await full(page)]

  // 2. two independent pieces
  await board(page, WORDLE)
  await expect(page.locator('#column')).toHaveCount(0)
  shots[2] = [await full(page)]

  // 3. play calls score and valid: the flag, then the column
  await piece(page, PLAY)
  await expect(page.locator('#flag')).toBeVisible()
  const flagged = await bottom(page)
  await page.keyboard.press('Meta+Shift+Enter')
  await expect(page.locator('#column')).toBeVisible()
  shots[3] = [flagged, await full(page)]

  // 5. back to the board (the column's header), then a new call is not flagged: "make this a program" instead
  await page.locator('#toboard').hover()
  const withColumn = await full(page)
  await page.locator('#toboard').click()
  await expect(page.locator('#column')).toHaveCount(0)
  await piece(page, ['def best(guesses):', 'return max(guesses, key=lambda g: score(g, "CRANE"))'])
  await expect(page.locator('#mkprog')).toBeVisible()
  shots[5] = [withColumn, await full(page)]
  await page.keyboard.press('Escape')

  // 4. move code to the left (on hover), then the column opens anyway
  await board(page, WORDS)
  await rest(page)
  await page.locator('.n[data-id="u3"]').hover()
  await page.waitForTimeout(300)
  const hovered = await around(page, 'u3')
  await page.locator('.n[data-id="u3"] button.toleft').click()
  await expect(page.locator('#column')).toBeVisible()
  await page.mouse.move(W - 5, 60)
  shots[4] = [hovered, await full(page)]

  // 6. a maths board
  await board(page, MATHS)
  shots[6] = [await full(page)]

  const rows: Array<[string, string, string[]]> = [
    ['Three tries at two_sum', 'A nested-loop try, a fixed try, then a dict try: three versions of one piece. Nothing calls anything else, so no program. The editor flags nothing and the board keeps the code.', shots[1]],
    ['Two independent pieces', 'score and valid stand alone and neither calls the other. Two pieces side by side are not a program: the left stays empty and there is no flag.', shots[2]],
    ['play calls score and valid', 'The call is the signal. Before placing, the editor says so quietly: "play uses score and valid: placing it makes a program; its code moves to the left". On placing, the column slides in with all three pieces and the board keeps one line each.', shots[3]],
    ['Override: move code to the left', 'Two independent helpers the person wants side by side. Hovering a code card shows a quiet "move code to the left" under it. Clicking it opens the column anyway, at that piece. The choice is kept with the board, across a quit too.', shots[4]],
    ['Override the other way: back to the board', 'A quiet "back to the board" in the column\'s header returns the code to cards. The rule stays off for this board: writing best, which calls score, is not flagged; a small "make this a program" sits in the editor if they want it back.', shots[5]],
    ['A maths board with no code', 'No code anywhere, so nothing to decide. The left stays empty, no card offers anything, and the rule never shows itself.', shots[6]]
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
      #__sheet .rule{font:italic 16px var(--serif);border-left:3px solid var(--ink);padding-left:12px;margin:0 0 22px}
      #__sheet .st{display:grid;grid-template-columns:300px 1120px;gap:30px;border-top:1px solid var(--rule);padding:16px 0 22px}
      #__sheet h2{font:400 20px var(--serif);margin:0 0 4px;display:flex;gap:10px;align-items:baseline}#__sheet h2 b{font:500 13px var(--sans);color:var(--ink3)}
      #__sheet p{margin:0;font:400 14px/1.45 var(--serif);color:var(--ink2)}
      #__sheet .im{display:flex;flex-direction:column;gap:6px;align-items:flex-start}#__sheet .im .ar{font:400 13px var(--sans);color:var(--ink3);padding-left:4px}
      #__sheet img{display:block;height:auto;border:1px solid #e4ddcf;border-radius:4px}
    </style><h1>When the code moves to the left, in the app</h1>
    <p class="lede">The six scenarios of the approved mock (trigger-rule.png), each from the real app (1440 × 900) in the quiet test mode. Numbered so you can say which feel right.</p>
    <p class="rule">The rule: a program is pieces working together. A call is the signal.</p>
    ${rows.map(([t, d, imgs], i) => `<div class="st"><div><h2><b>${i + 1}</b>${t}</h2><p>${d}</p></div><div class="im">${imgs.map((src) => `<img src="${src}" data-n="${imgs.length}">`).join('<span class="ar">↓ then</span>')}</div></div>`).join('')}`
    document.body.appendChild(s)
    // the window at 1120 px; a crop at true size; before above after
    for (const img of s.querySelectorAll('img')) {
      const im = img as HTMLImageElement
      const fit = () => {
        const max = 1120
        im.style.width = Math.min(max, im.naturalWidth / devicePixelRatio) + 'px'
      }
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
