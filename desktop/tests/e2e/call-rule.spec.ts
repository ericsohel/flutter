/**
 * The call rule end to end (app/living/trigger/trigger-rule.png, approved by Eric), in quiet test mode, one test per
 * row of the mock:
 *  1. three tries at two_sum: one piece, three versions: no flag, no column, the code stays on the board;
 *  2. two independent pieces (score, valid): no call, no column;
 *  3. play calls score and valid: the editor's flag says so before placing ("play uses score and valid: …"); placing
 *     it slides the column in with all three pieces, one line each on the board;
 *  4. "move code to the left" on a code card (shown on hover) opens the column anyway, and it stays across a quit;
 *  5. "back to the board" in the column's header returns the code to cards; the rule stays off for that board (a new
 *     call is not flagged, across a quit too) until "make this a program" in the editor;
 *  6. a maths board with no code: nothing on the left, nothing offered.
 */
import { test, expect, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import type { Op } from '../../src/shared/types'

test.setTimeout(120000)

const W = 1440
const H = 900
const pen = (page: Page) => page.locator('#pen')
const areaX = (page: Page) => page.evaluate(() => window.__test!.camera().area.x)
const colWidth = (page: Page) => page.evaluate(() => Math.round(document.getElementById('column')?.getBoundingClientRect().width ?? 0))
const widthIs = (page: Page, w: number) => expect.poll(() => colWidth(page), { timeout: 4000 }).toBe(w)
const onBoard = (page: Page) => page.waitForSelector('.penwrap[data-ready="1"]')

async function open(profile?: string) {
  const l = await launchApp(profile ? { profile } : {})
  const page = await l.app.firstWindow()
  await l.app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [W, H])
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForSelector('#root *')
  await page.waitForFunction(() => typeof window.__test?.loadOps === 'function')
  return { ...l, page, errors }
}

/** a stored board made of these ops, open */
async function board(page: Page, ops: Op[]): Promise<void> {
  await page.evaluate((o) => window.__test!.loadOps(o as never), ops)
  await onBoard(page)
}

/** the board named `title` from the list (after a relaunch) */
async function openBoard(page: Page, title: string): Promise<void> {
  await page.waitForSelector('#boards')
  await page.locator('#boards button.board').filter({ hasText: title }).click()
  await onBoard(page)
}

/** code typed into the open editor line by line (Enter keeps the indent; `<` is one Backspace: one level out) */
async function typeCode(page: Page, lines: string[]): Promise<void> {
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i]
    while (l.startsWith('<')) { await page.keyboard.press('Backspace'); l = l.slice(1) }
    await page.keyboard.type(l)
    if (i < lines.length - 1) await page.keyboard.press('Enter')
  }
}
/** a piece written in the Pen's editor (not placed) */
async function piece(page: Page, lines: string[]): Promise<void> {
  await pen(page).click()
  await page.keyboard.type(lines[0])
  await expect(page.locator('.codebox')).toBeVisible()
  await typeCode(page, ['', ...lines.slice(1)])
}

const q = (id: string, text: string, t: number): Op => ({ t, op: 'question', id, parent: 'P', text })
const code = (id: string, on: string, text: string, t: number): Op => ({ t, op: 'idea', id, on, kind: 'attempt', text, fig: null })

const TWO_SUM: Op[] = [
  { t: 0, op: 'problem', text: 'Which two numbers add to the target?' },
  q('u1', 'Which pair?', 1),
  code('u2', 'u1', 'def two_sum(nums, target):\n    for i in range(len(nums)):\n        for j in range(len(nums)):\n            if nums[i] + nums[j] == target:\n                return [i, j]', 2),
  code('u3', 'u1', 'def two_sum(nums, target):\n    for i in range(len(nums)):\n        for j in range(i + 1, len(nums)):\n            if nums[i] + nums[j] == target:\n                return [i, j]', 3),
  code('u4', 'u1', 'def two_sum(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n        if target - x in seen:\n            return [seen[target - x], i]\n        seen[x] = i', 4)
]
const SCORE = "def score(guess, secret):\n    return ''.join('G' if g == s else '.' for g, s in zip(guess, secret))"
const VALID = 'def valid(word):\n    return len(word) == 5'
const WORDLE: Op[] = [
  { t: 0, op: 'problem', text: 'How do I score a guess?' },
  q('u1', 'What does a guess tell me?', 1),
  code('u2', 'u1', SCORE, 2),
  code('u3', 'u1', VALID, 3)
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

/** the board at rest */
const rest = async (page: Page) => {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 15000 })
}
/** every card clear of the column */
const clearOfColumn = (page: Page) => page.evaluate(() => {
  const col = document.getElementById('column')?.getBoundingClientRect().right ?? 0
  return Math.min(...[...document.querySelectorAll('.n')].map((e) => e.getBoundingClientRect().left)) >= col - 1
})
const toLeftOpacity = (page: Page, id: string) =>
  page.locator(`.n[data-id="${id}"] button.toleft`).evaluate((e) => +getComputedStyle(e).opacity)

test('row 1: three tries at two_sum are one piece: no flag, no column; the code stays on the board', async () => {
  const { page, errors, close } = await open()
  await board(page, TWO_SUM)
  await expect(page.locator('.n.card.code pre')).toHaveCount(3)
  await expect(page.locator('#column')).toHaveCount(0)
  expect(await areaX(page)).toBe(0)
  // a fourth try is not flagged either
  await piece(page, ['def two_sum(nums, target):', 'return sorted(nums)[:2]'])
  await expect(page.locator('#flag')).toHaveCount(0)
  await page.keyboard.press('Meta+Shift+Enter')
  await expect(page.locator('.n.card.code pre')).toHaveCount(4)
  await expect(page.locator('#column')).toHaveCount(0)
  expect(errors).toEqual([])
  await close()
})

test('rows 2 and 3: two independent pieces make no program; play calling score and valid is flagged, then the column slides in', async () => {
  const { page, errors, close } = await open()
  await board(page, WORDLE)
  // row 2: score and valid, no call between them: nothing on the left
  await expect(page.locator('.n.card.code pre')).toHaveCount(2)
  await expect(page.locator('#column')).toHaveCount(0)
  expect(await areaX(page)).toBe(0)
  // row 3: the call is the signal, said quietly before placing
  await piece(page, PLAY)
  await expect(page.locator('#flag')).toHaveText('play uses score and valid: placing it makes a program; its code moves to the left')
  await expect(page.locator('#flag code')).toHaveText(['play', 'score', 'valid'])
  await expect(page.locator('#column')).toHaveCount(0)
  await page.keyboard.press('Meta+Shift+Enter')
  await expect(page.locator('#column')).toBeVisible()
  await expect(page.locator('#column .pc')).toHaveCount(3)
  expect(await page.locator('#column .pc').evaluateAll((es) => es.map((e) => (e as HTMLElement).dataset.piece))).toEqual(['score', 'valid', 'play'])
  await expect(page.locator('.n.card.code.line')).toHaveCount(3)
  await expect(page.locator('#toboard')).toHaveText('back to the board')
  await widthIs(page, 320)
  await rest(page)
  expect(await clearOfColumn(page)).toBe(true)
  expect(errors).toEqual([])
  await close()
})

test('row 4: "move code to the left" on a code card (on hover) opens the column anyway, and it stays across a quit', async () => {
  const { app, page, profile, errors, close } = await open()
  await board(page, WORDS)
  await expect(page.locator('#column')).toHaveCount(0)
  await expect(page.locator('.n.card.code button.toleft')).toHaveCount(2)
  // quiet: not shown until the card is hovered
  await page.mouse.move(5, H - 5)
  expect(await toLeftOpacity(page, 'u3')).toBe(0)
  await page.locator('.n[data-id="u3"]').hover()
  await expect.poll(() => toLeftOpacity(page, 'u3')).toBe(1)
  await page.locator('.n[data-id="u3"] button.toleft').click()
  await expect(page.locator('#column')).toBeVisible()
  await expect(page.locator('#column .pc')).toHaveCount(2)
  await expect(page.locator('#column .pc.open')).toHaveAttribute('data-piece', 'dedupe')
  // nothing calls anything: nothing to play
  await expect(page.locator('#play')).toHaveCount(0)
  await expect(page.locator('#column .hd i')).toHaveText('dedupe')
  await expect(page.locator('.n.card.code.line')).toHaveCount(2)
  await expect(page.locator('button.toleft')).toHaveCount(0)
  await widthIs(page, 320)
  expect(await areaX(page)).toBe(320)
  await rest(page)
  expect(await clearOfColumn(page)).toBe(true)
  // the choice is the board's: a quit keeps it
  await app.close()
  const again = await open(profile)
  await openBoard(again.page, 'messy word list')
  await expect(again.page.locator('#column')).toBeVisible()
  await expect(again.page.locator('#column .pc')).toHaveCount(2)
  expect(errors).toEqual([])
  expect(again.errors).toEqual([])
  await again.close()
  await close().catch(() => {})
})

test('row 5: "back to the board" returns the code to cards; the rule stays off (across a quit) until "make this a program"', async () => {
  const { app, page, profile, errors, close } = await open()
  await board(page, WORDLE)
  await piece(page, PLAY)
  await page.keyboard.press('Meta+Shift+Enter')
  await expect(page.locator('#column')).toBeVisible()
  await widthIs(page, 320)
  await page.locator('#toboard').click()
  await expect(page.locator('#column')).toHaveCount(0)
  await expect(page.locator('.n.card.code pre')).toHaveCount(3)
  await expect(page.locator('.n.card.code.line')).toHaveCount(0)
  expect(await areaX(page)).toBe(0)
  // play still calls score; the board stays quiet: a new call is not flagged, the code stays in the Pen's editor
  await piece(page, ['def best(guesses):', 'return max(guesses, key=lambda g: score(g, "CRANE"))'])
  await expect(page.locator('.penwrap .codebox')).toBeVisible()
  await expect(page.locator('#flag')).toHaveCount(0)
  await expect(page.locator('#mkprog')).toHaveText('make this a program')
  await page.keyboard.press('Escape')
  await expect(page.locator('#tucked')).toContainText('best')
  // across a quit: still cards, still quiet
  await app.close()
  const again = await open(profile)
  const p2 = again.page
  await openBoard(p2, 'score a guess')
  await expect(p2.locator('#column')).toHaveCount(0)
  await expect(p2.locator('.n.card.code pre')).toHaveCount(3)
  await p2.locator('#tucked').click()
  await expect(p2.locator('.penwrap .codebox')).toBeVisible()
  await expect(p2.locator('#flag')).toHaveCount(0)
  // the person chooses: the column comes back with every piece, the draft handed to it
  await p2.locator('#mkprog').click()
  await expect(p2.locator('#column')).toBeVisible()
  await expect(p2.locator('#column .codebox')).toBeVisible()
  await expect(p2.locator('.penwrap .codebox')).toHaveCount(0)
  await expect(p2.locator('#column .pc[data-piece]')).toHaveCount(4) // score, valid, play, and best being written
  await expect(p2.locator('.n.card.code.line')).toHaveCount(3)
  expect(errors).toEqual([])
  expect(again.errors).toEqual([])
  await again.close()
  await close().catch(() => {})
})

test('row 6: a maths board with no code: nothing on the left, nothing offered', async () => {
  const { page, errors, close } = await open()
  await board(page, MATHS)
  await expect(page.locator('.n')).toHaveCount(4)
  await expect(page.locator('#column')).toHaveCount(0)
  await expect(page.locator('#rail')).toHaveCount(0)
  await expect(page.locator('button.toleft')).toHaveCount(0)
  expect(await areaX(page)).toBe(0)
  await pen(page).click()
  await page.keyboard.type('Add them: odd plus odd is even.')
  await page.keyboard.press('Enter')
  await expect(page.locator('.n')).toHaveCount(5)
  await expect(page.locator('#column')).toHaveCount(0)
  expect(await areaX(page)).toBe(0)
  expect(errors).toEqual([])
  await close()
})
