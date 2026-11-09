/**
 * The top bar on the person's own board, and Esc (Eric: "when I'm in my own board I don't want to see all these
 * options at the top … maybe if I press escape I can go back to the home screen with all the problems"):
 *  - an own board's bar is its title only (quiet), plus the offline status when it applies; no buttons;
 *  - what the bar held is in the app menu: File › New Problem, Open Two Sum Demo, Boards…; View › Theme; Help › hint;
 *  - Esc goes to the board list once nothing is open: it first closes the editor, the sketch, the earlier notes and
 *    the overview, and takes the caret out of the Pen while words are typed there; the Pen's words and tucked code
 *    are kept with the board (also across a quit) and come back when it opens; a quiet discard throws a draft away.
 * With TOPBAR_SHEET=1 a picture of the bar before and after is written to review/topbar.png.
 */
import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { launchApp, menuClick, menuItem } from './support/launch'
import { ESC_BLUR } from '../../src/renderer/ui/esc'

test.setTimeout(60000)

const OPS = [
  { t: 1, op: 'problem', text: 'In how many ways can you climb n stairs, taking 1 or 2 at a time?' },
  { t: 2, op: 'question', id: 'u1', parent: 'P', text: 'What happens for small n?' },
  { t: 3, op: 'idea', id: 'u2', on: 'u1', kind: 'example', text: 'n = 3: 1+1+1, 1+2, 2+1, so three ways' }
]

async function open() {
  const l = await launchApp()
  const page = await l.app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForSelector('#root *')
  await page.waitForFunction(() => typeof window.__test?.loadOps === 'function')
  return { ...l, page, errors }
}
const board = async (page: Page) => {
  await page.evaluate((ops) => window.__test!.loadOps(ops as never), OPS)
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await expect(page.locator('#boards')).toHaveCount(0)
}
const pen = (page: Page) => page.locator('#pen')
const onBoard = (page: Page) => expect(page.locator('.penwrap[data-ready="1"]')).toHaveCount(1)
const onList = (page: Page) => expect(page.locator('#boards')).toBeVisible()

test("an own board's top bar is its title only, quiet; the demo keeps Replay and My board", async () => {
  const { app, page, errors, close } = await open()
  await board(page)
  await expect(page.locator('.topbar #title')).toHaveText('In how many ways can you climb n stairs, taking 1 or 2 at a time?')
  await expect(page.locator('.topbar button')).toHaveCount(0)
  const c = await page.evaluate(() => {
    const ink3 = getComputedStyle(document.documentElement).getPropertyValue('--ink3').trim()
    const d = document.createElement('i')
    d.style.color = ink3
    document.body.appendChild(d)
    const want = getComputedStyle(d).color
    d.remove()
    return { title: getComputedStyle(document.getElementById('title')!).color, want }
  })
  expect(c.title).toBe(c.want)
  // the demo is not the person's board: its own few controls
  await page.evaluate(() => { window.__test!.demoSpeed = 20; window.__test!.demoOps = 4 })
  await menuClick(app, 'open-demo')
  await expect(page.locator('#bBack')).toHaveText('My board')
  await expect(page.locator('#bRe')).toHaveText('Replay')
  await expect(page.locator('#bBoards')).toHaveCount(0)
  await expect(page.locator('#bTheme')).toHaveCount(0)
  await page.click('#bBack')
  await expect(page.locator('.topbar button')).toHaveCount(0)
  expect(errors).toEqual([])
  await close()
})

test('the menu: New Problem, Open Two Sum Demo and Boards…; the board items are off on the list; the hint asks Flutter', async () => {
  const { app, page, profile, errors, close } = await open()
  // on the list: Boards…, Theme and the hint are off; New Problem opens a board
  await expect.poll(() => menuItem(app, 'boards').then((i) => i.enabled)).toBe(false)
  expect((await menuItem(app, 'hint')).enabled).toBe(false)
  expect((await menuItem(app, 'new-problem')).enabled).toBe(true)
  await menuClick(app, 'new-problem')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await expect(pen(page)).toHaveAttribute('placeholder', 'Write what you want to understand or solve…')
  await expect.poll(() => menuItem(app, 'boards').then((i) => i.enabled)).toBe(true)
  expect((await menuItem(app, 'hint')).enabled).toBe(true)
  // Boards…: the list
  await menuClick(app, 'boards')
  await onList(page)
  // the demo, from the list
  await page.evaluate(() => { window.__test!.demoSpeed = 20; window.__test!.demoOps = 4 })
  await menuClick(app, 'open-demo')
  await expect(page.locator('#bBack')).toBeVisible()
  await expect.poll(() => menuItem(app, 'hint').then((i) => i.enabled)).toBe(false)
  await page.click('#bBack')
  await onList(page)
  // Help › Ask Flutter for a Hint, on an own board: the coach is asked
  await board(page)
  await menuClick(app, 'hint')
  await expect.poll(() => {
    try {
      return readFileSync(path.join(profile, 'logs', 'calls.jsonl'), 'utf8').includes('asked for ONE hint')
    } catch { return false }
  }, { timeout: 10000 }).toBe(true)
  expect(errors).toEqual([])
  await close()
})

test('Esc on an own board with nothing open goes to the board list, the board kept as it was', async () => {
  const { page, errors, close } = await open()
  await board(page)
  await page.keyboard.press('Escape')
  await onList(page)
  await expect(page.locator('#boards button.board')).toHaveCount(1)
  await page.locator('#boards button.board').click()
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await expect(page.locator('.n')).toHaveCount(3)
  // Esc on the list does nothing
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await onList(page)
  expect(errors).toEqual([])
  await close()
})

test('Esc with words being typed first takes the caret out of the Pen (words kept); the next Esc leaves, and the words come back with the board', async () => {
  const { page, errors, close } = await open()
  await board(page)
  await pen(page).click()
  await page.keyboard.type('half a thought')
  await page.keyboard.press('Escape')
  await onBoard(page)
  await expect(pen(page)).toHaveValue('half a thought')
  await expect(pen(page)).not.toBeFocused()
  await expect(page.locator('#lands')).toContainText(ESC_BLUR)
  // not typing now: Esc goes to the list, and the board keeps the words
  await page.keyboard.press('Escape')
  await onList(page)
  await page.locator('#boards button.board').click()
  await onBoard(page)
  await expect(pen(page)).toHaveValue('half a thought')
  // ⇧⌘B (File › Boards…) keeps them too
  await pen(page).click()
  await page.keyboard.type(', more')
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Escape')
  await onList(page)
  await page.locator('#boards button.board').click()
  await expect(pen(page)).toHaveValue('half a thought, more')
  // emptied, nothing is kept
  await pen(page).click()
  await page.keyboard.press('Meta+a')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Escape')
  await onList(page)
  await page.locator('#boards button.board').click()
  await expect(pen(page)).toHaveValue('')
  expect(errors).toEqual([])
  await close()
})

test("a new board's words store it: Esc twice goes to the list and the words come back with the board", async () => {
  const { page, errors, close } = await open()
  await page.click('#bNewBoard')
  await onBoard(page)
  await page.keyboard.type('why do')
  await page.keyboard.press('Escape')
  await expect(page.locator('#lands')).toContainText(ESC_BLUR)
  await page.keyboard.press('Escape')
  await onList(page)
  await expect(page.locator('#boards button.board .bt')).toHaveText('why do')
  await page.locator('#boards button.board').click()
  await onBoard(page)
  await expect(pen(page)).toHaveValue('why do')
  expect(errors).toEqual([])
  await close()
})

test('Esc closes the editor first (one line goes back as words); tucked code never blocks Esc: it comes back with the board, and a quiet discard can throw it away', async () => {
  const { page, errors, close, profile, app } = await open()
  await board(page)
  await pen(page).click()
  // one line of new code: Esc gives it back to the Pen as words, and the Pen keeps the caret
  await page.keyboard.type('def ways(n):')
  await expect(page.locator('.codebox')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.codebox')).toHaveCount(0)
  await onBoard(page)
  await expect(pen(page)).toHaveValue('def ways(n):')
  await page.keyboard.press('Meta+a')
  await page.keyboard.press('Backspace')
  // more than one line: Esc tucks it under the Pen; the next Esc goes to the list, the draft kept with the board
  await page.keyboard.press('Meta+e')
  await expect(page.locator('.codebox')).toBeVisible()
  await page.keyboard.type('def ways(n):')
  await page.keyboard.press('Enter')
  await page.keyboard.type('return n')
  await page.keyboard.press('Escape')
  await expect(page.locator('.codebox')).toHaveCount(0)
  await expect(page.locator('#tucked')).toBeVisible()
  await page.keyboard.press('Escape')
  await onList(page)
  await page.locator('#boards button.board').click()
  await onBoard(page)
  await expect(page.locator('#tucked')).toContainText('ways · 2 lines · not run')
  await expect(page.locator('.codebox')).toHaveCount(0)
  // the editor open without focus: Esc tucks it (kept), never leaves
  await page.locator('#tucked').click()
  await expect(page.locator('.codebox')).toBeVisible()
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Escape')
  await expect(page.locator('.codebox')).toHaveCount(0)
  await expect(page.locator('#tucked')).toBeVisible()
  await onBoard(page)
  // a quit keeps it too (stored with the board)
  await app.close()
  const again = await launchApp({ profile })
  const p2 = await again.app.firstWindow()
  p2.on('pageerror', (e) => errors.push(String(e)))
  await p2.waitForSelector('#boards')
  await p2.locator('#boards button.board').click()
  await onBoard(p2)
  await expect(p2.locator('#tucked')).toContainText('ways · 2 lines')
  // discard: quiet, and the slim line can bring it back until the next thing
  await expect(p2.locator('#tuckedDiscard')).toHaveText('discard')
  await p2.locator('#tuckedDiscard').click()
  await expect(p2.locator('#tucked')).toHaveCount(0)
  await expect(p2.locator('#lands')).toContainText('Discarded ways.')
  await p2.locator('#lands button.back').click()
  await expect(p2.locator('#tucked')).toContainText('ways · 2 lines')
  await p2.locator('#tuckedDiscard').click()
  await p2.keyboard.press('Escape')
  await onList(p2)
  await p2.locator('#boards button.board').click()
  await onBoard(p2)
  await expect(p2.locator('#tucked')).toHaveCount(0)
  expect(errors).toEqual([])
  await again.close()
  await close().catch(() => {})
})

test('Esc closes the sketch, then the earlier notes, then the overview, before it leaves', async () => {
  const { app, page, errors, close } = await open()
  await board(page)
  const fig = { w: 160, h: 50, els: [{ t: 'rect', x: 4, y: 10, w: 30, h: 30 }, { t: 'rect', x: 44, y: 10, w: 30, h: 30 }], caption: 'two cells' }
  await page.evaluate((fig) => window.__test!.apply([
    { t: Date.now(), op: 'think', at: 'u1', text: 'What is the first move?', tone: 'plain' },
    { t: Date.now(), op: 'think', at: 'u2', text: 'Which move ends each way?', tone: 'plain', fig }
  ] as never), fig)
  await expect(page.locator('#thumb')).toBeVisible()
  await expect(page.locator('#earlier')).toBeVisible()
  await menuClick(app, 'overview')
  await expect.poll(() => page.evaluate(() => window.__test!.camera().overview)).toBe(true)
  await page.locator('#earlier').click()
  await expect(page.locator('#dock.showold')).toHaveCount(1)
  await page.locator('#thumb').click()
  await expect(page.locator('#sketch')).toBeVisible()
  // the sketch (opened last) first
  await page.keyboard.press('Escape')
  await expect(page.locator('#sketch')).toHaveCount(0)
  await expect(page.locator('#dock.showold')).toHaveCount(1)
  // then the earlier notes
  await page.keyboard.press('Escape')
  await expect(page.locator('#dock.showold')).toHaveCount(0)
  expect(await page.evaluate(() => window.__test!.camera().overview)).toBe(true)
  // then the overview
  await page.keyboard.press('Escape')
  await expect.poll(() => page.evaluate(() => window.__test!.camera().overview)).toBe(false)
  await onBoard(page)
  // nothing open: the list
  await page.keyboard.press('Escape')
  await onList(page)
  expect(errors).toEqual([])
  await close()
})

test('the top bar before and after (TOPBAR_SHEET=1: review/topbar.png)', async () => {
  test.skip(!process.env.TOPBAR_SHEET, 'TOPBAR_SHEET=1 builds the review picture')
  const { app, page, close } = await open()
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setContentSize(1200, 700) })
  await board(page)
  await page.waitForTimeout(1200)
  const clip = { x: 0, y: 0, width: 1200, height: 56 }
  const png = (b: Buffer) => 'data:image/png;base64,' + b.toString('base64')
  const after = png(await page.screenshot({ clip }))
  // before: the bar as it was (the markup of the last commit's TopBar, under the same styles)
  await page.evaluate(() => {
    const bar = document.querySelector('.topbar')!
    bar.setAttribute('data-was', bar.innerHTML)
    bar.innerHTML = '<button type="button">Boards</button><span id="title" style="color:var(--ink2)">' +
      document.getElementById('title')!.textContent + '</span><span class="grow"></span><button type="button">?</button>' +
      '<button type="button">Dark</button><button type="button">Replay demo</button><button type="button">Your own problem</button>'
  })
  const before = png(await page.screenshot({ clip }))
  await page.evaluate(([before, after]) => {
    document.getElementById('root')!.style.display = 'none'
    const s = document.createElement('div')
    s.id = '__sheet'
    s.innerHTML = `<style>
      #__sheet{background:var(--paper);color:var(--ink);padding:24px 28px 26px;width:1200px;box-sizing:border-box}
      #__sheet h1{font:500 22px var(--serif);margin:0 0 4px}#__sheet p{font:400 14px/1.5 var(--sans);color:var(--ink2);margin:0 0 16px;max-width:900px}
      #__sheet figure{margin:0 0 14px}#__sheet img{display:block;width:100%;box-sizing:border-box;border:1px solid var(--rule);border-radius:4px}
      #__sheet figcaption{font:500 12px var(--sans);color:var(--ink3);margin-top:6px;text-transform:uppercase;letter-spacing:.08em}
    </style><h1>The top bar on your own board</h1>
    <p>Only the board's title, quiet. New Problem (⌘N), Open Two Sum Demo and Boards… (⇧⌘B) are in File; Theme (Light, Dark, Match System) in View; the hint (⌘/) in Help. Esc goes back to your boards once nothing is open and the Pen is empty.</p>
    <figure><img src="${before}"><figcaption>before</figcaption></figure><figure><img src="${after}"><figcaption>after</figcaption></figure>`
    document.body.appendChild(s)
  }, [before, after] as const)
  await page.evaluate(() => document.fonts.ready)
  const out = path.join(__dirname, '../../review/topbar.png')
  mkdirSync(path.dirname(out), { recursive: true })
  await page.locator('#__sheet').screenshot({ path: out })
  await close()
})

test('a new board is stored with its first words: every way out keeps them (the demo and My board, Boards…, New Problem, a quit)', async () => {
  const { app, page, errors, close, profile } = await open()
  const fresh = async () => {
    await menuClick(app, 'new-problem')
    await onBoard(page)
    await pen(page).click()
  }
  // New problem → words, no Enter → Open Two Sum Demo → My board: the words are there
  await fresh()
  await page.keyboard.type('Why do bubbles pop')
  await page.evaluate(() => { window.__test!.demoSpeed = 20; window.__test!.demoOps = 4 })
  await menuClick(app, 'open-demo')
  await expect(page.locator('#bBack')).toHaveText('My board')
  await page.locator('#bBack').click()
  await onBoard(page)
  await expect(pen(page)).toHaveValue('Why do bubbles pop')
  // Boards… (⇧⌘B): the list shows it by its first words; it opens with them
  await menuClick(app, 'boards')
  await onList(page)
  await expect(page.locator('#boards button.board')).toHaveCount(1)
  await expect(page.locator('#boards button.board .bt')).toHaveText('Why do bubbles pop')
  await page.locator('#boards button.board').click()
  await onBoard(page)
  await expect(pen(page)).toHaveValue('Why do bubbles pop')
  // New Problem over another new board's words: both kept, each with its board
  await fresh()
  await page.keyboard.type('How far can a frog jump')
  await fresh()
  await expect(pen(page)).toHaveValue('')
  await menuClick(app, 'boards')
  await onList(page)
  await expect(page.locator('#boards button.board .bt')).toHaveText(['How far can a frog jump', 'Why do bubbles pop'])
  // a board nothing was typed on stays unsaved (the last New Problem left none)
  // a quit, words typed on a new board just before it: kept too
  await fresh()
  await page.keyboard.type('What makes ice slippery')
  await app.close()
  const again = await launchApp({ profile })
  const p2 = await again.app.firstWindow()
  p2.on('pageerror', (e) => errors.push(String(e)))
  await p2.waitForSelector('#boards')
  await expect(p2.locator('#boards button.board .bt')).toHaveText(['What makes ice slippery', 'How far can a frog jump', 'Why do bubbles pop'])
  await p2.locator('#boards button.board').first().click()
  await expect(p2.locator('.penwrap[data-ready="1"]')).toHaveCount(1)
  await expect(p2.locator('#pen')).toHaveValue('What makes ice slippery')
  // once its problem is placed, the board is titled by it
  await p2.locator('#pen').click()
  await p2.keyboard.press('End')
  await p2.keyboard.type('?')
  await p2.keyboard.press('Enter')
  await expect(p2.locator('.n[data-id="P"]')).toContainText('What makes ice slippery?')
  await again.app.evaluate(({ Menu }) => { Menu.getApplicationMenu()!.getMenuItemById('boards')!.click() })
  await expect(p2.locator('#boards button.board .bt').first()).toHaveText('What makes ice slippery?')
  expect(errors).toEqual([])
  await again.close()
  await close().catch(() => {})
})
