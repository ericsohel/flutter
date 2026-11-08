import { test, expect, type Page } from '@playwright/test'
import Database from 'better-sqlite3'
import { rmSync } from 'node:fs'
import path from 'node:path'
import { launchApp } from './support/launch'

test.setTimeout(90000)

const PROBLEM = 'Two sum: find two numbers in an array that add up to a target'
const LINES = ['try every pair of numbers', 'sort them and walk two pointers in', 'keep a map from each value to where it is']

async function waitForRest(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 15000 })
}

async function open(profile?: string) {
  const { app, close, profile: p } = await launchApp(profile ? { profile } : {})
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForLoadState('domcontentloaded')
  // the window opens under the person's real pointer: their trackpad must not pan the board mid-test
  await page.evaluate(() => {
    for (const t of ['wheel', 'dblclick']) addEventListener(t, (e) => e.stopImmediatePropagation(), { capture: true })
  })
  return { app, page, errors, close, profile: p }
}

/** the card's screen box is inside the visible area: clear of the top bar, the Pen and Flutter's margin */
const inView = (page: Page, id: string) =>
  page.evaluate((id) => {
    const area = { x0: 0, y0: 64, x1: innerWidth - (innerWidth > 760 ? 310 : 0), y1: innerHeight - 140 }
    const r = document.querySelector(`.n[data-id="${id}"]`)!.getBoundingClientRect()
    return r.left >= area.x0 && r.top >= area.y0 && r.right <= area.x1 && r.bottom <= area.y1 ? 'in' : 'out'
  }, id)

test('a board survives a quit mid-glide: the list shows it, opening it restores it, and the undone op is kept', async () => {
  // first run: the board list, a new problem, three lines, undo the last, quit within 100 ms of the third Enter
  const first = await open()
  const { app, page } = first
  await expect(page.locator('#boards')).toBeVisible()
  await expect(page.locator('#boards .board')).toHaveCount(0)
  await expect(page.locator('#bNewBoard')).toHaveText('New problem')
  await expect(page.locator('#bDemoBoard')).toHaveText('Two Sum demo')
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await expect(page.locator('#boards')).toHaveCount(0)
  const pen = page.locator('#pen')
  await expect(pen).toBeFocused()
  await page.keyboard.type(PROBLEM)
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.problem')).toHaveCount(1)
  for (const [i, line] of LINES.entries()) {
    await page.keyboard.type(line)
    if (i < LINES.length - 1) {
      await page.keyboard.press('Enter')
      await expect(page.locator('.n.card')).toHaveCount(i + 1)
      continue
    }
    await page.keyboard.press('Enter')
    const t0 = Date.now()
    // the third card is on its way: the stage is moving
    await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '0', null, { timeout: 80, polling: 'raf' })
    // Edit › Undo (⌘Z) undoes the third line's step; then quit at once, while its card is still gliding (a glide
    // takes most of a second). Both in one call, so the quit is not held up by a round trip; main sends the undo to
    // the page before the quit's flush request, and the page handles them in that order.
    const closed = app.waitForEvent('close')
    const quitAt = await app.evaluate(({ app, Menu }) => {
      Menu.getApplicationMenu()!.getMenuItemById('undo')!.click()
      app.quit()
      return Date.now()
    })
    expect(quitAt - t0).toBeLessThan(100)
    await closed
  }
  expect(first.errors).toEqual([])

  // the database holds all four ops; the third line's is undone (undone = 1), not deleted
  const db = new Database(path.join(first.profile, 'flutter.db'), { readonly: true })
  const rows = db.prepare('SELECT seq, undone, json FROM ops ORDER BY seq').all() as { seq: number; undone: number; json: string }[]
  const boards = db.prepare('SELECT title FROM boards').all() as { title: string }[]
  db.close()
  expect(rows.map((r) => [JSON.parse(r.json).op, r.undone])).toEqual([['problem', 0], ['idea', 0], ['idea', 0], ['idea', 1]])
  expect(JSON.parse(rows[3].json).text).toMatch(/keep a map from each value/i)
  // the board's title is its problem
  expect(boards).toEqual([{ title: PROBLEM }])

  // relaunch: the board is in the list, titled by its problem, with when it was last changed
  const second = await open(first.profile)
  const p2 = second.page
  const item = p2.locator('#boards .board')
  await expect(item).toHaveCount(1)
  await expect(item.locator('.bt')).toHaveText(PROBLEM)
  await expect(item.locator('.bu')).not.toHaveText('')
  await item.click()
  await p2.waitForSelector('.penwrap[data-ready="1"]')
  // exactly the problem and two lines: the undone one stays undone
  await expect(p2.locator('.n.problem')).toHaveCount(1)
  await expect(p2.locator('.n.card')).toHaveCount(2)
  await expect(p2.locator('.n.card .tx')).toHaveText([/try every pair/i, /two pointers/i])
  // positions re-solved, and the camera frames the last card
  await waitForRest(p2)
  const ids = await p2.locator('.n').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.id!))
  for (const id of ids) expect(await inView(p2, id)).toBe('in')
  // still on the same board: nothing new was stored by opening it
  const stored = await p2.evaluate(async () => {
    const [b] = await window.flutter.store.listBoards()
    return (await window.flutter.store.loadBoard(b.id)).map((s) => s.undone)
  })
  expect(stored).toEqual([false, false, false, true])
  expect(second.errors).toEqual([])
  await second.close()
  rmSync(first.profile, { recursive: true, force: true })
})
