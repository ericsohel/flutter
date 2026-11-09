/**
 * Running code cards end to end (Plan 3 Task 1), on the fake Brain's `run` fixture (tests/fixtures/brain/run.json)
 * and this Mac's own python3:
 *  - a code attempt has its `▶ run` link and no output yet; a run shows `running…`, then the output, and the card
 *    grows; the coach's note speaks of the run (his prompt said what it printed);
 *  - a JavaScript card runs as JavaScript; a Python error shows its last traceback line, red;
 *  - the run and its output are one step: undo takes the output away, the code stays;
 *  - a run cut short by a board switch lands on neither board; no console errors throughout.
 */
import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { launchApp, menuClick } from './support/launch'

test.setTimeout(120000)

async function write(page: Page, text: string): Promise<void> {
  await page.locator('#pen').click()
  await page.keyboard.type(text, { delay: 4 })
  await page.keyboard.press('Enter')
}
/** a code attempt: the whole source into the Pen (it grows into the editor), then ⌘⇧↵ places it unrun; its card id */
async function code(page: Page, src: string): Promise<string> {
  const before = await page.locator('.n.card.code').count()
  await page.locator('#pen').click()
  await page.locator('#pen').fill(src)
  await page.keyboard.press('Meta+Shift+Enter') // the editor places it unrun (Plan 3 Task 4a)
  await expect(page.locator('.n.card.code')).toHaveCount(before + 1)
  return (await page.locator('.n.card.code').last().getAttribute('data-id'))!
}
const card = (page: Page, id: string) => page.locator(`.n[data-id="${id}"]`)
const height = (page: Page, id: string) => card(page, id).evaluate((e) => e.getBoundingClientRect().height)

test('code cards run on python3 and JavaScript: ▶ run, running…, the output, a red error; the coach hears the run', async () => {
  const { app, profile, close } = await launchApp({ env: { FLUTTER_TEST_BRAIN: 'run' } })
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.waitForSelector('#root *')

  await page.click('#bNewBoard')
  await write(page, 'Print the first few square numbers.')
  await expect(page.locator('#fnow .thought')).toContainText('Start small')

  // a code attempt: ▶ run, nothing run yet; Flutter asks what they expect (he never says what it prints)
  const a = await code(page, 'import time\ntime.sleep(0.8)\nfor k in range(3):\n    print(k * k)')
  await expect(card(page, a).locator('button.run')).toHaveText('▶ run')
  await expect(card(page, a).locator('.out')).toHaveText('')
  await expect(page.locator('#fnow .thought')).toContainText('what do you expect it to print?')
  const h0 = await height(page, a)

  // run it: running… (the link waits), then the output; the card grows
  await card(page, a).locator('button.run').click()
  await expect(card(page, a).locator('.out')).toHaveText('running…')
  await expect(card(page, a).locator('button.run')).toBeDisabled()
  await expect(card(page, a).locator('.out')).toHaveText('0\n1\n4', { timeout: 10000 })
  await expect(card(page, a).locator('.out')).not.toHaveClass(/err/)
  await expect(card(page, a).locator('button.run')).toBeEnabled()
  await expect.poll(() => height(page, a)).toBeGreaterThan(h0 + 20)
  // the coach heard the run: his note speaks of it, and his prompt said what it printed
  await expect(page.locator('#fnow .thought')).toContainText('It ran and printed 0, 1 and 4')
  await expect.poll(() => {
    const log = readFileSync(path.join(profile, 'logs', 'calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { role: string; prompt: string })
    return log.filter((c) => c.role === 'coach').some((c) => c.prompt.includes('The learner ran #' + a + '. Output: 0\n1\n4'))
  }).toBe(true)

  // the run and its output are one step: undo takes the output away (the code stays), redo brings it back
  await page.locator('#stage').click({ position: { x: 5, y: 300 } })
  await app.evaluate(({ Menu }) => { Menu.getApplicationMenu()!.getMenuItemById('undo')!.click() })
  await expect(card(page, a).locator('.out')).toHaveText('')
  await expect(card(page, a)).toHaveCount(1)
  await app.evaluate(({ Menu }) => { Menu.getApplicationMenu()!.getMenuItemById('redo')!.click() })
  await expect(card(page, a).locator('.out')).toHaveText('0\n1\n4')

  // JavaScript runs as JavaScript
  const j = await code(page, 'const xs = [3, 1, 2]\nconsole.log(xs.sort(), { n: xs.length })')
  await card(page, j).locator('button.run').click()
  await expect(card(page, j).locator('.out')).toHaveText('[1,2,3] {"n":3}', { timeout: 10000 })

  // a Python error: the output, then the last line of its traceback, red
  const e = await code(page, "print('start')\nnums = [1, 2]\nprint(nums[5])")
  await card(page, e).locator('button.run').click()
  await expect(card(page, e).locator('.out')).toHaveText('start\nIndexError: list index out of range', { timeout: 10000 })
  await expect(card(page, e).locator('.out')).toHaveClass(/err/)
  const red = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--red').trim())
  const color = await card(page, e).locator('.out').evaluate((el) => getComputedStyle(el).color)
  expect(color).toBe(await page.evaluate((c) => { const d = document.createElement('i'); d.style.color = c; document.body.appendChild(d); const v = getComputedStyle(d).color; d.remove(); return v }, red))

  // a run cut short by a board switch: nothing lands, on either board
  const s = await code(page, 'import time\ntime.sleep(3)\nprint("late")')
  await card(page, s).locator('button.run').click()
  await expect(card(page, s).locator('.out')).toHaveText('running…')
  await menuClick(app, 'new-problem')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await page.waitForTimeout(3500)
  await expect(page.locator('.n')).toHaveCount(0)
  await menuClick(app, 'boards')
  await page.locator('button.board').filter({ hasText: 'square numbers' }).click()
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await expect(card(page, s)).toHaveCount(1)
  await expect(card(page, s).locator('.out')).toHaveText('')
  await expect(card(page, a).locator('.out')).toHaveText('0\n1\n4') // stored outputs come back with the board

  expect(errors).toEqual([])
  await close()
})
