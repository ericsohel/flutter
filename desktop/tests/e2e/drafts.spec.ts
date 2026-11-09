/**
 * The final-review fix wave (Plan 3), in quiet test mode:
 *  - a recording whose code becomes a program replays to the end with no editor left open in the column and nothing
 *    left to place twice;
 *  - unplaced code is never thrown away: ⌘E while writing in the column tucks it there; code typed in the Pen while the
 *    column is writing keeps the first draft; a card's `edit` while the Pen's editor holds a draft keeps that draft;
 *  - words stay words ("if n is odd:"), and Esc on one line of new code gives it back to the Pen as words;
 *  - a run that floods its output is a failed run;
 *  - an export over the limits says so, quietly.
 */
import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { launchApp } from './support/launch'
import type { Op } from '../../src/shared/types'

test.setTimeout(120000)

const W = 1440
const H = 900
const pen = (page: Page) => page.locator('#pen')

async function launch() {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [W, H])
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForSelector('#root *')
  await page.waitForFunction(() => typeof window.__test?.loadOps === 'function')
  return { app, page, errors, close }
}
async function newBoard(page: Page): Promise<void> {
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
}
async function write(page: Page, text: string): Promise<void> {
  await pen(page).click()
  await page.keyboard.type(text)
  await page.keyboard.press('Enter')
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
/** a piece written in the Pen and placed unrun (⌘⇧↵) */
async function piece(page: Page, lines: string[]): Promise<void> {
  await pen(page).click()
  await page.keyboard.type(lines[0])
  await expect(page.locator('.codebox')).toBeVisible()
  await typeCode(page, ['', ...lines.slice(1)])
  await page.keyboard.press('Meta+Shift+Enter')
  await expect(page.locator('.codebox')).toHaveCount(0)
}
const colText = (page: Page) => page.evaluate(() => (document.querySelector('#column .cm-content') as HTMLElement & { cmView?: unknown })
  ? [...document.querySelectorAll('#column .cm-line')].map((l) => l.textContent).join('\n') : null)
const penEdText = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.penwrap .cm-line')].map((l) => l.textContent).join('\n'))
const colWidth = (page: Page) => page.evaluate(() => Math.round(document.getElementById('column')?.getBoundingClientRect().width ?? 0))
const widthIs = (page: Page, w: number) => expect.poll(() => colWidth(page), { timeout: 4000 }).toBe(w)
const menu = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, id) => { Menu.getApplicationMenu()!.getMenuItemById(id)!.click() }, id)
const setEnv = (app: ElectronApplication, k: string, v: string) =>
  app.evaluate((_e, [k, v]) => { process.env[k] = v }, [k, v] as const)

const SCORE = ['def score(guess, secret):', "return ''.join('G' if g == s else '.' for g, s in zip(guess, secret))"]
const VALID = ['def valid(word):', 'return len(word) == 5']
const PLAY = ['def play(secret, guesses):', 'for g in guesses:', 'if valid(g) and score(g, secret) == "GGGGG":', 'return True']

/** a Wordle board whose code is a program (score, valid, and play calling both) */
async function program(page: Page): Promise<void> {
  await write(page, 'Build Wordle')
  await write(page, 'How do I score a guess?')
  await piece(page, SCORE)
  await piece(page, VALID)
  await piece(page, PLAY)
  await expect(page.locator('#column')).toBeVisible()
  await widthIs(page, 320)
}

test('a recording whose code becomes a program replays to the end with no editor left open in the column', async () => {
  const { app, page, errors, close } = await launch()
  const dir = mkdtempSync(path.join(tmpdir(), 'flutter-rec-'))
  const code = (l: string[]) => l[0] + '\n    ' + l[1]
  const ops: Op[] = [
    { t: 0, op: 'problem', text: 'Build Wordle' },
    { t: 100, op: 'question', id: 'u1', parent: 'P', text: 'How do I score a guess?' },
    { t: 200, op: 'idea', id: 'u2', on: 'u1', kind: 'attempt', text: code(SCORE), fig: null },
    { t: 300, op: 'idea', id: 'u3', on: 'u1', kind: 'attempt', text: code(VALID), fig: null },
    { t: 400, op: 'idea', id: 'u4', on: 'u1', kind: 'attempt', text: 'def play(secret, guesses):\n    for g in guesses:\n        if valid(g) and score(g, secret) == "GGGGG":\n            return True', fig: null },
    // typed once the code is a program: into the column's editor
    { t: 500, op: 'idea', id: 'u5', on: 'u1', kind: 'attempt', text: 'def hint(word):\n    return word[0]', fig: null },
    { t: 600, op: 'idea', id: 'u6', on: 'u1', kind: 'observation', text: 'The hint is only the first letter', fig: null }
  ] as Op[]
  const file = path.join(dir, 'wordle.json')
  writeFileSync(file, JSON.stringify({ title: 'Build Wordle', ops }))
  await page.evaluate(() => {
    window.__test!.demoSpeed = 20
    // whether the column's editor ever opened while it played (the scenario this test is about)
    const w = window as unknown as { colEd?: boolean }
    new MutationObserver(() => { if (document.querySelector('#column .codebox')) w.colEd = true }).observe(document.body, { subtree: true, childList: true })
  })
  await setEnv(app, 'FLUTTER_TEST_RECORDING_IN', file)
  await menu(app, 'open-recording')
  await expect(page.locator('#bPlay')).toBeVisible()
  await expect(page.locator('#bPlay')).toHaveCount(0, { timeout: 60000 })
  // while it played, the code typed after the program existed went to the column
  expect(await page.evaluate(() => (window as unknown as { colEd?: boolean }).colEd)).toBe(true)
  await page.waitForTimeout(400)
  // the end: no editor anywhere, the column at 320 px, one section per piece, nothing tucked to place twice
  await expect(page.locator('#column.writing')).toHaveCount(0)
  await expect(page.locator('.codebox')).toHaveCount(0)
  await widthIs(page, 320)
  await expect(page.locator('#column .pc')).toHaveCount(4)
  expect(await page.locator('#column .pc').evaluateAll((s) => s.map((e) => (e as HTMLElement).dataset.piece))).toEqual(['score', 'valid', 'play', 'hint'])
  await expect(page.locator('#column .tucked')).toHaveCount(0)
  await expect(page.locator('#tucked')).toHaveCount(0)
  await expect(page.locator('.n.card.code')).toHaveCount(4)
  // Enter in the Pen places nothing of the recording again
  await pen(page).click()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(300)
  await expect(page.locator('.n.card.code')).toHaveCount(4)
  expect(errors).toEqual([])
  await close()
  rmSync(dir, { recursive: true, force: true })
})

test('code written in the column is never thrown away: ⌘E tucks it, a new hand-off keeps it', async () => {
  const { page, errors, close } = await launch()
  await newBoard(page)
  await program(page)
  // write in the column, then ⌘E: tucked there, never emptied
  await pen(page).click()
  await page.keyboard.type('def best(words):')
  await expect(page.locator('#column .codebox')).toBeVisible()
  await typeCode(page, ['', 'return words[0]'])
  await page.keyboard.press('Meta+e')
  await widthIs(page, 320)
  await expect(page.locator('.codebox')).toHaveCount(0)
  await expect(page.locator('#ctucked')).toContainText('best · 2 lines · not placed')
  // ⌘E again: the tucked draft opens intact
  await page.keyboard.press('Meta+e')
  await expect(page.locator('#column .codebox')).toBeVisible()
  expect(await colText(page)).toBe('def best(words):\n    return words[0]')
  // code typed in the Pen while the column is writing: the first draft is kept, tucked
  await pen(page).click()
  await page.keyboard.type('def worst(words):')
  await expect(page.locator('#column .pc.new .nm')).toHaveText('worst')
  await typeCode(page, ['', 'return words[-1]'])
  await page.keyboard.press('Escape')
  await widthIs(page, 320)
  await expect(page.locator('#column .tucked')).toHaveCount(2)
  await expect(page.locator('#ctucked')).toContainText('worst')
  await expect(page.locator('#column .tucked').nth(1)).toContainText('best')
  // the older one opens intact
  await page.locator('#column .tucked').nth(1).click()
  await expect(page.locator('#column .codebox')).toBeVisible()
  expect(await colText(page)).toBe('def best(words):\n    return words[0]')
  expect(errors).toEqual([])
  await close()
})

test('drafts tucked in the column and on the Pen\'s shelf stay with their board: Esc, another board and back, a discard', async () => {
  const { app, page, errors, close } = await launch()
  await newBoard(page)
  await program(page)
  // two drafts tucked in the column
  await pen(page).click()
  await page.keyboard.type('def best(words):')
  await typeCode(page, ['', 'return words[0]'])
  await page.keyboard.press('Meta+e')
  await pen(page).click()
  await page.keyboard.type('def worst(words):')
  await typeCode(page, ['', 'return words[-1]'])
  await page.keyboard.press('Escape')
  await expect(page.locator('#column .tucked')).toHaveCount(2)
  // Esc leaves (nothing open, the Pen empty); the column's drafts come back with the board
  await pen(page).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#boards')).toBeVisible()
  await page.locator('#boards button.board').first().click()
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await expect(page.locator('#column .tucked')).toHaveCount(2)
  await expect(page.locator('#ctucked')).toContainText('worst')
  // another board (File › New Problem) has none; back again, they are there
  await menu(app, 'new-problem')
  await expect(page.locator('#column')).toHaveCount(0)
  await expect(page.locator('#tucked')).toHaveCount(0)
  await menu(app, 'boards')
  await page.locator('#boards button.board').first().click()
  await expect(page.locator('#column .tucked')).toHaveCount(2)
  // one opens intact
  await page.locator('#column .tucked').nth(1).click()
  expect(await colText(page)).toBe('def best(words):\n    return words[0]')
  await page.keyboard.press('Meta+e')
  // discard (quiet), bring it back, discard again
  await page.locator('#ctuckedDiscard').click()
  await expect(page.locator('#column .tucked')).toHaveCount(1)
  await expect(page.locator('#cdiscarded')).toContainText('Discarded best.')
  await page.locator('#cdiscarded button.back').click()
  await expect(page.locator('#column .tucked')).toHaveCount(2)
  await page.locator('#ctuckedDiscard').click()
  await expect(page.locator('#column .tucked')).toHaveCount(1)
  await menu(app, 'boards')
  await page.locator('#boards button.board').first().click()
  await expect(page.locator('#column .tucked')).toHaveCount(1)
  await expect(page.locator('#ctucked')).toContainText('worst')
  expect(errors).toEqual([])
  await close()
})

test('the Pen\'s shelf comes back with its board, in order', async () => {
  const { page, errors, close } = await launch()
  await newBoard(page)
  await write(page, 'Square numbers')
  await piece(page, ['def sq(x):', 'return x * x'])
  await pen(page).click()
  await page.keyboard.type('def cube(x):')
  await typeCode(page, ['', 'return x * x * x'])
  await page.locator('.n.card.code button.edit').first().click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#tucked')).toContainText('sq')
  await expect(page.locator('.tucked.kept')).toContainText('cube')
  await pen(page).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#boards')).toBeVisible()
  await page.locator('#boards button.board').first().click()
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await expect(page.locator('#tucked')).toContainText('sq')
  await expect(page.locator('.tucked.kept')).toContainText('cube · 2 lines · not run')
  // the kept one is the card's edit still: placing it makes a new version of that card
  await page.locator('#tucked').click()
  expect(await penEdText(page)).toBe('def sq(x):\n    return x * x')
  expect(errors).toEqual([])
  await close()
})

test('the Pen keeps a draft when a card\'s edit opens another; Esc on one line of new code gives it back as words', async () => {
  const { page, errors, close } = await launch()
  await newBoard(page)
  await write(page, 'Square numbers')
  await piece(page, ['def sq(x):', 'return x * x'])
  // a draft in the Pen's editor, then a card's edit: the draft is kept, one click away
  await pen(page).click()
  await page.keyboard.type('def cube(x):')
  await expect(page.locator('.penwrap .codebox')).toBeVisible()
  await typeCode(page, ['', 'return x * x * x'])
  await page.locator('.n.card.code button.edit').first().click()
  await expect(page.locator('.penwrap .codebox')).toBeVisible()
  expect(await penEdText(page)).toBe('def sq(x):\n    return x * x')
  await page.keyboard.press('Escape')
  await expect(page.locator('.penwrap .codebox')).toHaveCount(0)
  await expect(page.locator('.tucked.kept')).toContainText('cube · 2 lines · not run')
  // the slot holds the edit's draft; the earlier one is on the shelf
  await expect(page.locator('#tucked')).toContainText('sq')
  await page.locator('.tucked.kept').click()
  expect(await penEdText(page)).toBe('def cube(x):\n    return x * x * x')
  // and the edit's draft moved to the shelf in its place: nothing lost
  await page.keyboard.press('Escape')
  await expect(page.locator('#tucked')).toContainText('cube')
  await expect(page.locator('.tucked.kept')).toContainText('sq')

  // words stay words: "if n is odd:" never opens the editor
  await pen(page).click()
  await page.keyboard.type('if n is odd: it triples')
  await expect(page.locator('.penwrap')).toHaveAttribute('data-mode', 'words')
  await page.keyboard.press('Meta+a')
  await page.keyboard.press('Backspace')
  // one line of code, then Esc: back in the Pen as words, and it stays words as typing goes on
  await page.keyboard.type('def half(n):')
  await expect(page.locator('.penwrap')).toHaveAttribute('data-mode', 'code')
  await page.keyboard.press('Escape')
  await expect(page.locator('.penwrap')).toHaveAttribute('data-mode', 'words')
  await expect(pen(page)).toBeFocused()
  expect(await pen(page).inputValue()).toBe('def half(n):')
  await page.keyboard.type(' is what I would call it')
  await expect(page.locator('.penwrap')).toHaveAttribute('data-mode', 'words')
  const before = await page.locator('.n.card').count()
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.card')).toHaveCount(before + 1)
  await expect(page.locator('.n.card').last()).toContainText('def half(n): is what I would call it')
  // the kept drafts are still there, one click away each
  expect((await page.locator('.penwrap .tucked').allTextContents()).map((t) => t.split(' ·')[0]).sort()).toEqual(['cube', 'sq'])
  expect(errors).toEqual([])
  await close()
})

test('a run that floods its output is a failed run, never a clean one', async () => {
  const { page, errors, close } = await launch()
  await newBoard(page)
  await write(page, 'Count forever')
  await pen(page).click()
  await page.keyboard.type('for i in range(10**7):')
  await expect(page.locator('.codebox')).toBeVisible()
  await typeCode(page, ['', 'print(i)'])
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('#runerr')).toHaveText('…output cut', { timeout: 15000 })
  // not placeable by Enter: only ⌘⇧↵ places it anyway, and its card is a failed run
  await expect(page.locator('.codebox button.put')).toHaveCount(0)
  await page.keyboard.press('Meta+Shift+Enter')
  await expect(page.locator('.n.card.code')).toHaveCount(1)
  await expect(page.locator('.n.card.code .out')).toContainText('…output cut')
  await expect(page.locator('.n.card.code .out.err')).toHaveCount(1)
  expect(errors).toEqual([])
  await close()
})

test('an export over the limits says so, quietly, and writes nothing', async () => {
  const { app, page, errors, close } = await launch()
  const dir = mkdtempSync(path.join(tmpdir(), 'flutter-rec-'))
  const out = path.join(dir, 'board.json')
  await setEnv(app, 'FLUTTER_TEST_RECORDING_OUT', out)
  const ops = [{ t: 0, op: 'problem', text: 'A very long board' }, ...Array.from({ length: 20001 }, (_, i) => ({ t: i + 1, op: 'phase', p: 'gathering' }))]
  await page.evaluate((o) => window.__test!.loadOps(o as Op[]), ops)
  await menu(app, 'export-recording')
  await expect(page.locator('#notice')).toContainText('too long to export as a recording')
  await page.waitForTimeout(300)
  expect(existsSync(out)).toBe(false)
  expect(errors).toEqual([])
  await close()
  rmSync(dir, { recursive: true, force: true })
})
