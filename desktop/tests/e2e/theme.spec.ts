/**
 * Themes, per board (Plan 3 Task 6), in quiet test mode:
 *  - View › Theme › Light, Dark, Match System (radio items, the board's own choice checked) sets this board's theme;
 *    the choice is the board's own, kept with it (another board, the list and a new board follow the system), and
 *    survives a quit;
 *  - the window under the page has the page's paper in both themes (no white flash), from the first frame;
 *  - the figures' `hl` cells are filled in dark, the editor and the cards read their colours from the tokens;
 *  - both themes' screenshots are kept in tests/e2e/__screens__.
 * The e2e system is always light (FLUTTER_TEST_SYSTEM_THEME=dark makes it dark).
 */
import { test, expect, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { launchApp, menuClick, menuItem } from './support/launch'
import type { ElectronApplication } from '@playwright/test'

test.setTimeout(120000)

const SCREENS = path.join(__dirname, '__screens__')
const LIGHT_PAPER = '#f5f1e8'
const DARK_PAPER = '#171511'

const winBg = async (app: ElectronApplication): Promise<string> =>
  (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBackgroundColor())).toLowerCase()
const paper = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--paper').trim().toLowerCase())
const bodyBg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`
const theme = (page: Page) => page.evaluate(() => document.documentElement.getAttribute('data-theme'))
/** View › Theme: which item is checked ('light', 'dark' or 'system') */
const checkedTheme = async (app: ElectronApplication): Promise<string> => {
  for (const t of ['light', 'dark', 'system']) if ((await menuItem(app, 'theme-' + t)).checked) return t
  return 'none'
}
const setTheme = (app: ElectronApplication, t: 'light' | 'dark' | 'system') => menuClick(app, 'theme-' + t)

const fig = {
  w: 214, h: 70,
  els: [
    { t: 'rect', x: 6, y: 6, w: 32, h: 26, hl: false }, { t: 'rect', x: 39.6, y: 7.6, w: 28.8, h: 22.8, hl: true },
    { t: 'rect', x: 70, y: 6, w: 32, h: 26, hl: false }, { t: 'rect', x: 102, y: 6, w: 32, h: 26, hl: false },
    { t: 'text', x: 22, y: 23, s: '2', anchor: 'middle', mono: 1 }, { t: 'text', x: 54, y: 23, s: '7', anchor: 'middle', mono: 1 },
    { t: 'text', x: 86, y: 23, s: '11', anchor: 'middle', mono: 1 }, { t: 'text', x: 118, y: 23, s: '15', anchor: 'middle', mono: 1 }
  ],
  caption: 'the cell we are on'
}
const OPS = [
  { t: 1, op: 'problem', text: 'In how many ways can you climb n stairs, taking 1 or 2 at a time?' },
  { t: 2, op: 'question', id: 'u1', parent: 'P', text: 'What happens for small n?' },
  { t: 3, op: 'idea', id: 'u2', on: 'u1', kind: 'example', text: 'n = 3: 1+1+1, 1+2, 2+1, so three ways.' },
  { t: 4, op: 'idea', id: 'u3', on: 'u1', kind: 'attempt', text: 'the cells, one by one', fig },
  { t: 5, op: 'idea', id: 'u4', on: 'u1', kind: 'attempt', text: 'def ways(n):\n    if n <= 2:\n        return n\n    return ways(n - 1) + ways(n - 2) + 1' }
]

async function open(env: Record<string, string> = {}, profile?: string) {
  const l = await launchApp({ ...(profile ? { profile } : {}), env })
  const page = await l.app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForSelector('#root *')
  return { ...l, page, errors }
}

test('View › Theme switches this board between light, dark and the system\'s; the window takes the page\'s paper each way', async () => {
  const { app, page, errors, close } = await open()
  // the first frame: the window under the page is the system's paper, the page is too
  expect(await winBg(app)).toBe(LIGHT_PAPER)
  expect(await bodyBg(page)).toBe(rgb(LIGHT_PAPER))
  // the list is not a board: the theme items are off there
  await expect.poll(() => menuItem(app, 'theme-dark').then((i) => i.enabled)).toBe(false)
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await expect.poll(() => menuItem(app, 'theme-dark').then((i) => i.enabled)).toBe(true)
  await expect(page.locator('#bTheme')).toHaveCount(0) // no switch in the top bar
  expect(await checkedTheme(app)).toBe('system')
  expect(await theme(page)).toBeNull()
  await setTheme(app, 'dark')
  await expect.poll(() => theme(page)).toBe('dark')
  await expect.poll(() => checkedTheme(app)).toBe('dark')
  expect(await paper(page)).toBe(DARK_PAPER)
  expect(await bodyBg(page)).toBe(rgb(DARK_PAPER))
  await expect.poll(() => winBg(app)).toBe(DARK_PAPER)
  await setTheme(app, 'light')
  await expect.poll(() => theme(page)).toBe('light')
  await expect.poll(() => checkedTheme(app)).toBe('light')
  await expect.poll(() => winBg(app)).toBe(LIGHT_PAPER)
  // Match System: no theme of its own
  await setTheme(app, 'system')
  await expect.poll(() => theme(page)).toBeNull()
  await expect.poll(() => checkedTheme(app)).toBe('system')
  expect(errors).toEqual([])
  await close()
})

test('a board keeps its own theme: other boards, the list and new boards follow the system; it survives a quit', async () => {
  const first = await open()
  let { page } = first
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await page.keyboard.type('First problem')
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.problem')).toHaveCount(1)
  await setTheme(first.app, 'dark') // this board: dark
  await expect.poll(() => theme(page)).toBe('dark')
  // the list follows the system, and a second board starts there too
  await menuClick(first.app, 'boards')
  await expect(page.locator('#boards')).toBeVisible()
  expect(await theme(page)).toBeNull()
  await expect.poll(() => winBg(first.app)).toBe(LIGHT_PAPER)
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await page.keyboard.type('Second problem')
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.problem')).toHaveCount(1)
  await expect.poll(() => checkedTheme(first.app)).toBe('system')
  expect(await theme(page)).toBeNull()
  // back to the first: dark again, at once with its board
  await menuClick(first.app, 'boards')
  await page.locator('#boards .board', { hasText: 'First problem' }).click()
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await expect.poll(() => checkedTheme(first.app)).toBe('dark')
  expect(await theme(page)).toBe('dark')
  await expect.poll(() => winBg(first.app)).toBe(DARK_PAPER)
  // a quit, a relaunch on the same profile: the list is light, the first board dark, the second light
  const profile = first.profile
  await first.app.close()
  const second = await open({}, profile)
  page = second.page
  expect(await winBg(second.app)).toBe(LIGHT_PAPER)
  await expect(page.locator('#boards .board')).toHaveCount(2)
  await page.locator('#boards .board', { hasText: 'First problem' }).click()
  await page.waitForSelector('.penwrap[data-ready="1"]')
  expect(await theme(page)).toBe('dark')
  await expect.poll(() => checkedTheme(second.app)).toBe('dark')
  await menuClick(second.app, 'boards')
  await page.locator('#boards .board', { hasText: 'Second problem' }).click()
  await page.waitForSelector('.penwrap[data-ready="1"]')
  expect(await theme(page)).toBeNull()
  await expect.poll(() => checkedTheme(second.app)).toBe('system')
  expect(second.errors).toEqual([])
  await second.close()
})

test('a new board\'s theme is kept once it is stored; the demo takes one for its time only', async () => {
  const first = await open()
  const { page } = first
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await setTheme(first.app, 'dark') // before a word is written: the board does not exist yet
  await expect.poll(() => theme(page)).toBe('dark')
  await page.locator('#pen').click()
  await page.keyboard.type('Dark from the start')
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.problem')).toHaveCount(1)
  await page.waitForTimeout(300)
  const rows = await page.evaluate(async () => (await window.flutter.store.listBoards()).map((b) => b.theme))
  expect(rows).toEqual(['dark'])
  // the demo: a theme for its time, nothing stored, and My board is back as it was
  await menuClick(first.app, 'open-demo')
  await expect(page.locator('#bBack')).toBeVisible()
  await expect.poll(() => checkedTheme(first.app)).toBe('system') // the demo follows the system
  await setTheme(first.app, 'dark')
  await expect.poll(() => theme(page)).toBe('dark')
  await page.click('#bBack')
  await expect(page.locator('#bBack')).toHaveCount(0)
  await expect.poll(() => checkedTheme(first.app)).toBe('dark')
  expect(await theme(page)).toBe('dark')
  expect(await page.evaluate(async () => (await window.flutter.store.listBoards()).length)).toBe(1)
  await first.close()
})

test('a dark system starts the window dark, on the list too', async () => {
  const { app, page, close } = await open({ FLUTTER_TEST_SYSTEM_THEME: 'dark' })
  expect(await winBg(app)).toBe(DARK_PAPER)
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await menuClick(app, 'boards')
  await expect(page.locator('#boards')).toBeVisible()
  await expect.poll(() => winBg(app)).toBe(DARK_PAPER)
  await close()
})

test('both themes: the cards, the figure\'s hl cells, the code and the editor read right; screenshots kept', async () => {
  const { app, page, errors, close } = await open()
  await app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [1440, 900])
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await page.evaluate((ops) => window.__test!.loadOps(ops as never), OPS)
  await expect(page.locator('.n[data-id="u4"]')).toBeVisible()
  await page.waitForTimeout(1500)
  mkdirSync(SCREENS, { recursive: true })
  const hlFill = () => page.evaluate(() => {
    const r = document.querySelector('.n[data-id="u3"] svg.ink rect.hl') as SVGElement | null
    return r ? getComputedStyle(r).fill : null
  })
  const probe = () => page.evaluate(() => {
    const c = (sel: string, prop: 'color' | 'backgroundColor' = 'color') => {
      const e = document.querySelector(sel)
      return e ? getComputedStyle(e)[prop] : null
    }
    return { ink: c('body'), card: c('.n[data-id="u2"] .tx') ?? c('.n[data-id="u2"]'), code: c('.n[data-id="u4"] pre'), codeBg: c('.n[data-id="u4"] pre', 'backgroundColor') }
  })

  // light
  expect(await hlFill()).toBe('none')
  const light = await probe()
  writeFileSync(path.join(SCREENS, 'theme-light.png'), await page.screenshot())
  // dark
  await setTheme(app, 'dark')
  await expect.poll(() => theme(page)).toBe('dark')
  await page.waitForTimeout(600)
  const f = await hlFill()
  expect(f).not.toBe('none')
  expect(f).toMatch(/^rgba?\(/)
  const dark = await probe()
  expect(dark.ink).toBe('rgb(236, 230, 218)')
  expect(light.ink).toBe('rgb(27, 25, 22)')
  expect(dark.code).not.toBe(light.code)
  expect(dark.codeBg).not.toBe(light.codeBg)
  writeFileSync(path.join(SCREENS, 'theme-dark.png'), await page.screenshot())

  // the editor, in dark: its text, caret and selection come from the tokens
  await page.locator('#pen').click()
  await page.keyboard.type('def f(x):')
  await page.keyboard.press('Enter')
  await page.keyboard.type('return x + 1  # one more')
  await expect(page.locator('.codebox .cm-content')).toBeVisible()
  const ed = await page.evaluate(() => {
    const cm = document.querySelector('.codebox .cm-content') as HTMLElement
    const kw = [...cm.querySelectorAll('span')].find((s) => s.textContent === 'def' || s.textContent === 'return') as HTMLElement | undefined
    return { text: getComputedStyle(cm).color, kw: kw ? getComputedStyle(kw).color : null, bg: getComputedStyle(document.querySelector('.codebox .cm-editor')!).backgroundColor }
  })
  expect(ed.text).toBe('rgb(236, 230, 218)')
  expect(ed.kw).toBe('rgb(236, 230, 218)')
  expect(ed.bg).toMatch(/^(rgba\(0, 0, 0, 0\)|transparent)$/)
  expect(errors).toEqual([])
  await close()
})
