import { test, expect, type Page } from '@playwright/test'
import { launchApp } from './support/launch'

async function waitForRest(page: Page): Promise<void> {
  // two frames first: a change made just now has not yet cleared a data-rest="1" left from before it
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 15000 })
}

async function launch() {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForLoadState('domcontentloaded')
  // the window opens under the person's real pointer: their trackpad must not pan the board mid-test (keys stay live)
  await page.evaluate(() => {
    for (const t of ['wheel', 'dblclick']) addEventListener(t, (e) => e.stopImmediatePropagation(), { capture: true })
  })
  // the Pen is ready once a board is open
  await page.waitForSelector('.penwrap[data-ready="1"]')
  return { app, page, errors, close }
}

const pen = (page: Page) => page.locator('#pen')
const penHeight = (page: Page) => pen(page).evaluate((e) => (e as HTMLElement).offsetHeight)

/** the card's screen box is inside the visible area: clear of the top bar, the Pen and Flutter's margin */
const inView = (page: Page, id: string) =>
  page.evaluate((id) => {
    const area = { x0: 0, y0: 64, x1: innerWidth - (innerWidth > 760 ? 310 : 0), y1: innerHeight - 140 }
    const r = document.querySelector(`.n[data-id="${id}"]`)!.getBoundingClientRect()
    return r.left >= area.x0 && r.top >= area.y0 && r.right <= area.x1 && r.bottom <= area.y1
      ? 'in'
      : `out ${r.left.toFixed(0)},${r.top.toFixed(0)},${r.right.toFixed(0)},${r.bottom.toFixed(0)}`
  }, id)

async function write(page: Page, text: string): Promise<void> {
  await pen(page).click()
  await page.keyboard.type(text)
  await page.keyboard.press('Enter')
}

test('the Pen places a problem, then a question that becomes the target; ⌘Z / ⇧⌘Z undo and redo the step', async () => {
  const { page, errors, close } = await launch()
  await expect(page.locator('#kind')).toHaveText('problem')

  await write(page, 'Two sum: find two numbers in an array that add up to a target')
  await expect(page.locator('.n.problem')).toHaveCount(1)
  await expect(page.locator('.n.problem .tx')).toHaveText('Two sum: find two numbers in an array that add up to a target')
  await expect(pen(page)).toHaveValue('')
  await expect(page.locator('#on')).toHaveText('on the problem')

  await write(page, 'what am i asked?')
  const q = page.locator('.n.q')
  await expect(q).toHaveCount(1)
  await expect(q.locator('.qt')).toHaveText('What am I asked?')
  await expect(q).toHaveClass(/\bsel\b/)
  await expect(page.locator('#on')).toHaveText('on “What am I asked?”')
  const qid = await q.getAttribute('data-id')

  // the camera shows the new card, outside the keep-out zones
  await waitForRest(page)
  expect(await inView(page, qid!)).toBe('in')
  expect(await inView(page, 'P')).toBe('in')

  // the Pen has focus and is empty: ⌘Z undoes the board's step, ⇧⌘Z redoes it
  await expect(pen(page)).toBeFocused()
  await page.keyboard.press('Meta+z')
  await expect(page.locator('.n.q')).toHaveCount(0)
  await expect(page.locator('#on')).toHaveText('on the problem')
  await expect(page.locator('#hint')).toContainText('Undone.')
  await page.keyboard.press('Meta+Shift+z')
  await expect(page.locator('.n.q')).toHaveCount(1)
  await expect(page.locator('#hint')).toHaveText('Redone.')

  // the Pen does not have focus: the board's undo too
  await pen(page).evaluate((e) => (e as HTMLElement).blur())
  await page.keyboard.press('Meta+z')
  await expect(page.locator('.n.q')).toHaveCount(0)
  await page.keyboard.press('Meta+Shift+z')
  await expect(page.locator('.n.q')).toHaveCount(1)

  expect(errors).toEqual([])
  await close()
})

test('⌘Z while the Pen has text undoes the text, not the board (keyboard and the Edit menu)', async () => {
  const { app, page, errors, close } = await launch()
  await write(page, 'a problem')
  await write(page, 'why?')
  await expect(page.locator('.n.q')).toHaveCount(1)

  await pen(page).click()
  await page.keyboard.type('abc')
  await expect(pen(page)).toHaveValue('abc')
  await page.keyboard.press('Meta+z')
  await expect(pen(page)).not.toHaveValue('abc')
  await page.waitForTimeout(300)
  await expect(page.locator('.n.q')).toHaveCount(1)
  await expect(page.locator('.n.problem')).toHaveCount(1)

  // the Edit menu keeps its Undo role, whose action is the page's native undo (webContents.undo(); on macOS through
  // the responder chain, which a test cannot drive): it undoes text, never the board
  await pen(page).fill('')
  await page.keyboard.type('xyz')
  await expect(pen(page)).toHaveValue('xyz')
  const hasRole = await app.evaluate(({ Menu, BrowserWindow }) => {
    const roles = (items: Electron.MenuItem[]): string[] =>
      items.flatMap((i) => [String(i.role ?? '').toLowerCase(), ...(i.submenu ? roles(i.submenu.items) : [])])
    BrowserWindow.getAllWindows()[0].webContents.undo()
    return roles(Menu.getApplicationMenu()!.items).includes('undo')
  })
  expect(hasRole).toBe(true)
  await expect(pen(page)).not.toHaveValue('xyz')
  await page.waitForTimeout(300)
  await expect(page.locator('.n.q')).toHaveCount(1)

  expect(errors).toEqual([])
  await close()
})

test('the Pen: the chip cycles, Shift+Enter breaks a line, code takes Enter and ⌘Enter places, Tab indents, height stays calm', async () => {
  const { page, errors, close } = await launch()
  await write(page, 'a problem')
  const h0 = await penHeight(page)
  expect(h0).toBeLessThanOrEqual(30)

  // the kind chip follows the line and cycles on click
  await pen(page).click()
  await page.keyboard.type('the sum grows')
  await expect(page.locator('#kind')).toHaveText('observation')
  await page.locator('#kind').click()
  await expect(page.locator('#kind')).toHaveText('conjecture')
  await pen(page).click()
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.card.conjecture')).toHaveCount(1)
  await expect(page.locator('.n.card.conjecture .tx')).toHaveText('The sum grows')

  // Shift+Enter makes a new line (more than one line reads as code, as in the prototype); the Pen grows, at most
  // 180 px; after placing it is one line again
  await pen(page).click()
  for (let i = 0; i < 12; i++) {
    await page.keyboard.type('line ' + i)
    await page.keyboard.press('Shift+Enter')
  }
  await page.keyboard.type('end')
  expect(await penHeight(page)).toBeGreaterThan(h0)
  expect(await penHeight(page)).toBeLessThanOrEqual(180)
  await expect(page.locator('#kind')).toHaveText('attempt')
  await page.keyboard.press('Meta+Enter')
  await expect(pen(page)).toHaveValue('')
  expect(await penHeight(page)).toBe(h0)

  // emptied by hand: one line again, never tall
  await page.keyboard.type('abc')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('def')
  expect(await penHeight(page)).toBeGreaterThan(h0)
  await page.keyboard.press('Meta+a')
  await page.keyboard.press('Backspace')
  expect(await penHeight(page)).toBe(h0)

  // code: Enter makes a new line (indented after a colon), Tab inserts 4 spaces, ⌘Enter places it
  await page.keyboard.type('def f(a):')
  await expect(page.locator('#kind')).toHaveText('attempt')
  await expect(pen(page)).toHaveClass(/\bcode\b/)
  await page.keyboard.press('Enter')
  await page.keyboard.type('return a')
  await expect(pen(page)).toHaveValue('def f(a):\n    return a')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.type('# x')
  await expect(pen(page)).toHaveValue('def f(a):\n    return a\n        # x')
  await expect(page.locator('.n.card.attempt')).toHaveCount(1) // only the lines placed above
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('.n.card.attempt.code')).toHaveCount(2)
  await expect(page.locator('.n.card.attempt.code pre').last()).toHaveText(/def f\(a\):\s*return a\s*# x/)
  await expect(pen(page)).toHaveValue('')
  expect(await penHeight(page)).toBe(h0)

  expect(errors).toEqual([])
  await close()
})

test('typeInto types into the Pen (the replay hook) and can be cancelled', async () => {
  const { page, errors, close } = await launch()
  await write(page, 'a problem')
  const t0 = Date.now()
  await page.evaluate(() => (window as any).__test.typeInto('what is x?', 'question'))
  expect(Date.now() - t0).toBeGreaterThan(10 * 22 + 450 - 50)
  await expect(pen(page)).toHaveValue('what is x?')
  await expect(page.locator('#kind')).toHaveText('question')
  const cancelled = await page.evaluate(async () => {
    const ac = new AbortController()
    const p = (window as any).__test.typeInto('a long line that will be cancelled part way through', 'observation', ac.signal)
    setTimeout(() => ac.abort(), 60)
    try { await p; return 'finished' } catch (e) { return (e as Error).name }
  })
  expect(cancelled).toBe('AbortError')
  expect(errors).toEqual([])
  await close()
})
