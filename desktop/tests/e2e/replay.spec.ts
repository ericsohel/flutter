import { test, expect, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import { derive } from '../../src/shared/derive'
import { replayOps } from '../../src/renderer/replay/player'
import twoSum from '../../resources/demos/two-sum.json'
import type { Op } from '../../src/shared/types'

test.setTimeout(120000)

async function launch(speed: number) {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForLoadState('domcontentloaded')
  await page.evaluate(() => {
    for (const t of ['wheel', 'dblclick']) addEventListener(t, (e) => e.stopImmediatePropagation(), { capture: true })
  })
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await page.evaluate((s) => { window.__test!.demoSpeed = s }, speed)
  return { app, page, errors, close }
}

async function waitForRest(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 15000 })
}

const rec = twoSum.ops as unknown as Op[]
const visible = (ops: Op[]) => [...derive(ops).nodes.values()].filter((n) => n.vis).length

test('Replay demo at speed 20 finishes with no console errors, on the same board as the recording derives to, unsaved', async () => {
  const { page, errors, close } = await launch(20)
  const before = await page.evaluate(() => window.flutter.store.listBoards().then((b) => b.length))
  await page.click('#bRe')
  await expect(page.locator('#bPlay')).toHaveText('Pause')
  await page.waitForSelector('#bPlay', { state: 'detached', timeout: 90000 })
  await waitForRest(page)
  await page.waitForFunction((n) => document.querySelectorAll('.n').length === n, visible(replayOps(rec)), { timeout: 5000 })
  expect(await page.locator('.n').count()).toBe(visible(replayOps(rec)))
  // a demo board is not saved: no new board in the store
  expect(await page.evaluate(() => window.flutter.store.listBoards().then((b) => b.length))).toBe(before)
  expect(errors).toEqual([])
  await close()
})

test('Undo works on a replayed board once it has finished (a step at a time)', async () => {
  const { app, page, close } = await launch(40)
  await page.click('#bRe')
  await page.waitForSelector('#bPlay', { state: 'detached', timeout: 90000 })
  await waitForRest(page)
  const n0 = await page.locator('.n').count()
  await app.evaluate(({ Menu }) => { Menu.getApplicationMenu()!.getMenuItemById('undo')!.click() })
  await waitForRest(page)
  await page.waitForFunction((n) => document.querySelectorAll('.n').length < n, n0, { timeout: 5000 })
  await close()
})

test('during playback each glide of a card has a single speed peak', async () => {
  const { page, errors, close } = await launch(20)
  await page.evaluate(() => {
    const w = window as unknown as { __samples: Record<string, Array<[number, number, number]>>; __stop: boolean }
    w.__samples = {}
    w.__stop = false
    const frame = (now: number) => {
      for (const el of document.querySelectorAll<HTMLElement>('.n')) {
        const m = /translate3d\(([-\d.e]+)px,\s*([-\d.e]+)px/.exec(el.style.transform)
        if (!m) continue
        const id = el.dataset.id!
        ;(w.__samples[id] ??= []).push([now, +m[1], +m[2]])
      }
      if (!w.__stop) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  await page.click('#bRe')
  await page.waitForSelector('#bPlay', { state: 'detached', timeout: 90000 })
  await waitForRest(page)
  const samples = await page.evaluate(() => {
    const w = window as unknown as { __samples: Record<string, Array<[number, number, number]>>; __stop: boolean }
    w.__stop = true
    return w.__samples
  })
  const report: string[] = []
  let glides = 0
  for (const [id, s] of Object.entries(samples)) {
    // speed per frame, px/ms
    const v: number[] = []
    for (let i = 1; i < s.length; i++) {
      const dt = s[i][0] - s[i - 1][0]
      v.push(dt > 0 ? Math.hypot(s[i][1] - s[i - 1][1], s[i][2] - s[i - 1][2]) / dt : 0)
    }
    // A glide is one bell of speed. A card is often sent somewhere new while the last bell's tail is still running; that
    // restart rises out of a deep valley (under half the last peak) and starts a new glide. Within a glide the speed
    // must rise to one peak and fall away: a rise out of a shallow valley is a second peak (a bump), which is a wobble.
    let top = 0, valley = 0, rising = true, len = 0
    const end = () => { if (len >= 5) glides++ }
    for (const x of v) {
      if (x <= 0.005) { end(); top = 0; rising = true; len = 0; continue }
      len++
      if (rising) {
        if (x >= top) top = x
        else if (x < top - 0.1 * top) { rising = false; valley = x }
      } else {
        if (x < valley) valley = x
        else if (x > valley + 0.1 * top) {
          if (valley < 0.5 * top) { end(); top = x; len = 1; rising = true }
          else { report.push(`${id}: second peak at ${x.toFixed(2)} out of a valley of ${valley.toFixed(2)} (peak ${top.toFixed(2)})`); rising = true; top = x }
        }
      }
    }
    end()
  }
  expect(glides).toBeGreaterThan(10)
  expect(report).toEqual([])
  expect(errors).toEqual([])
  await close()
})

test('Pause stops new ops within 200 ms, Play goes on', async () => {
  const { page, close } = await launch(4)
  await page.click('#bRe')
  await page.waitForFunction(() => document.querySelectorAll('.n').length >= 2, null, { timeout: 30000 })
  await page.click('#bPlay')
  await expect(page.locator('#bPlay')).toHaveText('Play')
  await page.waitForTimeout(200)
  const frozen = await page.evaluate(() => document.querySelectorAll('.n').length + ':' + ((document.getElementById('pen') as HTMLTextAreaElement).value))
  await page.waitForTimeout(1500)
  expect(await page.evaluate(() => document.querySelectorAll('.n').length + ':' + ((document.getElementById('pen') as HTMLTextAreaElement).value))).toBe(frozen)
  await page.click('#bPlay')
  await expect(page.locator('#bPlay')).toHaveText('Pause')
  await page.waitForFunction((f) => document.querySelectorAll('.n').length + ':' + ((document.getElementById('pen') as HTMLTextAreaElement).value) !== f, frozen, { timeout: 10000 })
  await close()
})
