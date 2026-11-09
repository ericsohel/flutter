/**
 * The agents end to end (Task 10), on the fake Brain's `agents` fixture (tests/fixtures/brain/agents.json): what the
 * other specs leave out. margin.spec already walks the problem's note, the earlier fold, the red pen and a coach
 * that goes offline; camera.spec the camera around a Scribe move. Here:
 *  - a line: `tidying…`, and the coach's note about it streams in sentence by sentence while the Scribe still reads it
 *    (they start together); the Scribe's tidied text and kind land and the card moves to its question;
 *  - undo while the Scribe reads a line: the card goes, nothing lands, the coach (asked alongside) says nothing;
 *  - undo while the coach's note streams: the sentences shown are taken back and no note lands;
 *  - a new problem while the Scribe reads a line: nothing lands on either board;
 *  - the Scribe finds Claude unavailable: the mark clears (none stuck), the offline status shows once, the habits answer;
 *  - no console errors throughout.
 */
import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { launchApp, menuClick } from './support/launch'

test.setTimeout(120000)

const menu = (app: ElectronApplication, id: 'undo' | 'redo') =>
  app.evaluate(({ Menu }, id) => { Menu.getApplicationMenu()!.getMenuItemById(id)!.click() }, id)

async function write(page: Page, text: string): Promise<void> {
  await page.locator('#pen').click()
  await page.keyboard.type(text, { delay: 6 })
  await page.keyboard.press('Enter')
}

const card = (page: Page, id: string) => page.evaluate((id) => window.__test!.card(id), id)
const notes = (page: Page) => page.evaluate(() => window.__test!.notes())
/** the id of the one card marked tidying… */
const tidyingId = async (page: Page) => {
  await expect(page.locator('.n.tidying')).toHaveCount(1)
  return (await page.locator('.n.tidying').getAttribute('data-id'))!
}

test('the agents with a fake Brain: tidy, move and a streamed note; undo and a board switch mid-reply drop the reply; the Scribe offline leaves no stuck mark', async () => {
  const { app, profile, close } = await launchApp({ env: { FLUTTER_TEST_BRAIN: 'agents' } })
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.waitForSelector('#root *')

  // the problem: Flutter's note lands in the margin
  await page.click('#bNewBoard')
  await write(page, 'monty hall: 3 doors, car behind one. i pick a door, host opens another one with a goat. should i switch?')
  await expect(page.locator('#fnow .thought')).toContainText('What is the unknown here? Try it with the doors in front of you.')
  await expect.poll(async () => (await notes(page)).length).toBe(1)

  // a question (the Scribe leaves it), its note; then back to the problem to write on it
  await write(page, 'are the 4 outcomes equally likely?')
  await expect(page.locator('#fnow .thought')).toContainText('Good question. How would you check it?')
  expect((await card(page, 'u1'))?.parent).toBe('P')
  await page.locator('.n[data-id="P"]').click()

  // a line: tidying… while the Scribe reads it, and meanwhile the coach's note about it streams in sentence by
  // sentence (the coach does not wait for the Scribe); then his tidied text and kind land and the card moves to the
  // question (the note's leader follows the card)
  await write(page, 'car behind 2: host opens 3, switch wins. car behind 3: host opens 2, switch wins')
  const idea = await tidyingId(page)
  expect(idea).toBe('u2')
  // the Pen's own local tidy until the Scribe answers
  expect(await card(page, idea)).toMatchObject({ parent: 'P', text: 'Car behind 2: host opens 3, switch wins. car behind 3: host opens 2, switch wins' })
  await expect(page.locator(`.n[data-id="${idea}"]`)).toHaveClass(/tidying/)
  await expect(page.locator('#fnow .thought .s').first()).toHaveText('Warmer.', { timeout: 10000 })
  expect(await page.locator(`.n[data-id="${idea}"]`).getAttribute('class')).toMatch(/tidying/) // the Scribe still reads it
  const seen: number[] = []
  for (let i = 0; i < 80 && seen[seen.length - 1] !== 3; i++) {
    const k = await page.locator('#fnow .thought .s').count()
    if (seen[seen.length - 1] !== k) seen.push(k)
    await page.waitForTimeout(100)
  }
  expect(seen).toEqual([1, 2, 3])
  await expect(page.locator('.n.tidying')).toHaveCount(0, { timeout: 10000 })
  expect(await card(page, idea)).toMatchObject({ parent: 'u1', kind: 'example', text: 'Car behind 2: host opens 3, switch wins. Car behind 3: host opens 2, switch wins.' })
  await expect(page.locator(`.n[data-id="${idea}"]`)).toContainText('Car behind 2: host opens 3, switch wins.')
  await expect(page.locator('#fnow .thought')).toContainText('Warmer. Count each case once. Which case splits in two?')
  await expect(page.locator('#fnow .tone')).toHaveText('warmer')
  await expect.poll(async () => (await notes(page)).at(-1)).toEqual({ at: idea, text: 'Warmer. Count each case once. Which case splits in two?', tone: 'warmer' })
  await expect(page.locator('#fstate')).toHaveText('now')
  const settled = (await notes(page)).length

  // undo while the Scribe reads a line: the card goes, the mark with it; his reply never lands, and the coach asked
  // alongside him is cancelled before he says anything
  await write(page, 'so its still 50/50')
  const undone = await tidyingId(page)
  await menu(app, 'undo')
  await expect(page.locator(`.n[data-id="${undone}"]`)).toHaveCount(0)
  await expect(page.locator('.n.tidying')).toHaveCount(0)
  await page.waitForTimeout(5500) // past the Scribe's 5 s reply
  expect(await card(page, undone)).toBeNull()
  expect(await page.locator('.n').filter({ hasText: '50/50' }).count()).toBe(0)
  expect((await notes(page)).length).toBe(settled)
  await expect(page.locator('#dock')).not.toContainText('Count the cases again.')
  await expect(page.locator('#fstate')).not.toHaveText('thinking…')

  // undo while the coach's note streams: the sentence shown is taken back, and no note lands
  await write(page, 'host always shows a goat, so nothing new')
  // a new id after the undone one (the fixture's note is about it)
  const streamed = (await page.locator('.n').filter({ hasText: 'nothing new' }).getAttribute('data-id'))!
  expect(streamed).toBe('u4')
  await expect(page.locator('#fnow .thought .s').first()).toHaveText('Is that so?', { timeout: 10000 })
  await expect(page.locator('#fstate')).toHaveText('thinking…')
  await menu(app, 'undo')
  await expect(page.locator(`.n[data-id="${streamed}"]`)).toHaveCount(0)
  await expect(page.locator('#dock')).not.toContainText('Is that so?')
  await page.waitForTimeout(6000) // past the rest of the stream
  await expect(page.locator('#dock')).not.toContainText('Is that so?')
  await expect(page.locator('#dock')).not.toContainText('Does your pick limit him?')
  expect((await notes(page)).length).toBe(settled)
  await expect(page.locator('#fstate')).not.toHaveText('thinking…')

  // a new problem while the Scribe reads a line: nothing lands, on the new board or the old one
  await write(page, 'switching wins two times out of three')
  const left = await tidyingId(page)
  await menuClick(app, 'new-problem')
  await expect(page.locator('#fnow')).toContainText('He speaks when there is something worth saying.')
  await expect(page.locator('.n.tidying')).toHaveCount(0)
  await page.waitForTimeout(4500) // past the Scribe's 4 s reply
  await expect(page.locator('.n')).toHaveCount(0)
  expect(await notes(page)).toEqual([])
  await menuClick(app, 'boards')
  await page.locator('button.board').filter({ hasText: 'monty hall' }).click()
  await page.waitForSelector('.penwrap[data-ready="1"]')
  const kept = await card(page, left)
  expect(kept?.parent).toBe('P')
  expect(kept?.text).toMatch(/^switching wins two times out of three$/i) // the Pen's text, not the Scribe's
  expect(kept?.text).not.toBe('Switching wins two times out of three.')
  expect((await notes(page)).length).toBe(settled)
  await expect(page.locator('#dock')).not.toContainText('Why two out of three?')

  // the Scribe finds Claude unavailable: no tidying… left behind, the offline status once, the habits answer
  await write(page, 'e.g. car behind 1: host opens 2 or 3')
  await expect(page.locator('#offline')).toHaveText('Flutter is offline · local rules', { timeout: 10000 })
  await expect(page.locator('#offline')).toHaveCount(1)
  await expect(page.locator('.n.tidying')).toHaveCount(0)
  await expect(page.locator('#fnow .thought')).toContainText('A concrete case. What do you notice in it?')

  expect(errors).toEqual([])
  // the log: the undone and the switched lines' Scribe and coach calls were cancelled, and so were the streamed note's
  // (its line was undone as soon as the first sentence showed, before the Scribe's slow reply)
  const rows = readFileSync(path.join(profile, 'logs', 'calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { role: string; ok: boolean; code?: string })
  expect(rows.filter((r) => r.role === 'scribe').map((r) => r.ok || r.code)).toEqual([true, true, 'cancelled', 'cancelled', 'cancelled', 'unavailable'])
  expect(rows.filter((r) => r.role === 'coach').map((r) => r.ok || r.code)).toEqual([true, true, true, 'cancelled', 'cancelled', 'cancelled', 'unavailable'])
  await close()
})
