/**
 * Plan 3 Task 7 in quiet test mode: the overview key, recordings and the user-facing leftovers.
 *  - View › Overview (⌘\) glides out to the whole board and back; a pinch out after pinching in from the overview
 *    goes on out (P1 L81).
 */
import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import type { Op } from '../../src/shared/types'

test.setTimeout(120000)

async function open(env: Record<string, string> = {}, profile?: string) {
  const l = await launchApp({ ...(profile ? { profile } : {}), env })
  const page = await l.app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForSelector('#root *')
  await page.waitForFunction(() => typeof window.__test?.loadOps === 'function')
  return { ...l, page, errors }
}

/** click a menu item the way the menu does (a script's click names no window: main uses the only one) */
const menu = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, id) => { Menu.getApplicationMenu()!.getMenuItemById(id)!.click() }, id)

async function waitForRest(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 20000 })
}

/** a synthetic pinch on the stage (a ctrl+wheel) */
const pinch = (page: Page, dy: number) =>
  page.evaluate((dy) => {
    document.querySelector('#stage')!.dispatchEvent(
      new WheelEvent('wheel', { deltaY: dy, ctrlKey: true, clientX: 450, clientY: 300, bubbles: true, cancelable: true })
    )
  }, dy)

/** a big board: eight questions of eight ideas each */
function bigBoard(): Op[] {
  const ops: Op[] = [{ t: 1, op: 'problem', text: 'A board large enough that the whole of it is small on screen' } as Op]
  let t = 2
  for (let q = 1; q <= 8; q++) {
    ops.push({ t: t++, op: 'question', id: 'q' + q, parent: 'P', text: 'Question number ' + q + ', with a few words on it?' } as Op)
    for (let i = 1; i <= 8; i++)
      ops.push({ t: t++, op: 'idea', id: `i${q}_${i}`, on: 'q' + q, kind: 'observation', text: `An observation ${i} on question ${q}, long enough to wrap onto a second line` } as Op)
  }
  return ops
}

test('View › Overview (⌘\\) glides out to the whole board and back; a pinch out after the overview continues from the current scale', async () => {
  const { app, page, errors, close } = await open()
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setContentSize(900, 600) })
  await page.evaluate((o) => window.__test!.loadOps(o), bigBoard())
  await waitForRest(page)
  const before = await page.evaluate(() => window.__test!.camera())
  await menu(app, 'overview')
  await waitForRest(page)
  const ov = await page.evaluate(() => window.__test!.camera())
  expect(ov.overview).toBe(true)
  expect(ov.s, 'the whole board sits below the person\'s usual zoom range').toBeLessThan(0.25)
  // every card inside the visible area
  const out = await page.evaluate(() => {
    const a = window.__test!.camera().area
    return [...document.querySelectorAll<HTMLElement>('#world .n')].filter((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && (r.left < a.x - 1 || r.top < a.y - 1 || r.right > a.x + a.w + 1 || r.bottom > a.y + a.h + 1)
    }).map((el) => el.dataset.id)
  })
  expect(out).toEqual([])
  // pinch in, then back out: the zoom follows both ways, out to the whole board
  await pinch(page, -30)
  const pinchedIn = (await page.evaluate(() => window.__test!.camera())).s
  expect(pinchedIn).toBeGreaterThan(ov.s * 1.2)
  await pinch(page, 15)
  const back = (await page.evaluate(() => window.__test!.camera())).s
  expect(back, 'pinching out after pinching in from the overview moves').toBeLessThan(pinchedIn * 0.9)
  for (let i = 0; i < 6; i++) await pinch(page, 15)
  expect((await page.evaluate(() => window.__test!.camera())).s).toBeCloseTo(ov.s, 4)
  // ⌘\ again: back to where the person was
  await menu(app, 'overview')
  await waitForRest(page)
  const after = await page.evaluate(() => window.__test!.camera())
  expect(after.overview).toBe(false)
  expect(Math.abs(after.x - before.x) + Math.abs(after.y - before.y)).toBeLessThan(1)
  expect(after.s).toBeCloseTo(before.s, 3)
  // on the board list the key does nothing
  await page.click('#bBoards')
  await page.waitForSelector('#boards')
  await menu(app, 'overview')
  expect((await page.evaluate(() => window.__test!.camera())).overview).toBe(false)
  expect(errors).toEqual([])
  await close()
})
