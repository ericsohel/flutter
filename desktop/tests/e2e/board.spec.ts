import { test, expect, _electron as electron, type Page } from '@playwright/test'
import { readFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { derive } from '../../src/shared/derive'
import type { Op } from '../../src/shared/types'

const fixture = (n: string): Op[] =>
  JSON.parse(readFileSync(path.join(__dirname, '../fixtures', `${n}.json`), 'utf8')).ops

const LONG = Array.from({ length: 400 }, (_, i) => `word${i % 10}`).join(' ').slice(0, 2000)

async function waitForRest(page: Page): Promise<void> {
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 15000 })
}

async function launch() {
  const app = await electron.launch({ args: [path.join(__dirname, '../../out/main/index.js')], colorScheme: 'light' })
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForLoadState('domcontentloaded')
  await page.waitForFunction(() => typeof (window as any).__test?.loadOps === 'function')
  // the window opens under the person's real pointer: their trackpad must not pan the board mid-test
  await page.evaluate(() => {
    for (const t of ['wheel', 'dblclick', 'keydown']) addEventListener(t, (e) => e.stopImmediatePropagation(), { capture: true })
  })
  return { app, page, errors }
}

/** pairs of shown cards overlapping by more than 20 px (in layout px), from their DOM boxes */
async function overlaps(page: Page): Promise<string[]> {
  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.n')].map((e) => {
      const r = e.getBoundingClientRect()
      return { id: e.dataset.id!, x: r.x, y: r.y, w: r.width, h: r.height }
    })
  )
  const scale = await page.evaluate(() => Number(document.querySelector('#stage')?.getAttribute('data-scale') ?? 1))
  const bad: string[] = []
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j]
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
      if (Math.min(ox, oy) / scale > 20) bad.push(`${a.id}/${b.id} ${ox.toFixed(0)}x${oy.toFixed(0)}`)
    }
  return bad
}

const transforms = (page: Page) =>
  page.evaluate(() => [
    (document.querySelector('#world') as HTMLElement).style.transform,
    ...[...document.querySelectorAll<HTMLElement>('.n')].map((e) => e.style.transform)
  ].join('|'))

test('run-8 renders one card per visible node, without overlaps, and is still at rest', async () => {
  const { app, page, errors } = await launch()
  const ops = fixture('run-8')
  await page.evaluate((o) => (window as any).__test.loadOps(o), ops)
  await waitForRest(page)

  const visible = [...derive(ops).nodes.values()].filter((n) => n.vis).length
  expect(await page.locator('.n').count()).toBe(visible)
  expect(await overlaps(page)).toEqual([])

  // idle: nothing moves (no card, no camera) over 2 s
  const t0 = await transforms(page)
  await page.waitForTimeout(2000)
  expect(await transforms(page)).toBe(t0)

  mkdirSync(path.join(__dirname, '__screens__'), { recursive: true })
  await page.screenshot({ path: path.join(__dirname, '__screens__', 'board-run8.png') })

  expect(errors).toEqual([])
  await app.close()
})

test('a 2,000-character card stays a card: at most 262 px wide, without overlaps', async () => {
  const { app, page, errors } = await launch()
  const ops: Op[] = [...fixture('run-8'), { t: 999999, op: 'idea', id: 'long', on: 'P', kind: 'observation', text: LONG }]
  expect(LONG.length).toBe(2000)
  await page.evaluate((o) => (window as any).__test.loadOps(o), ops)
  await waitForRest(page)
  const longW = await page.evaluate(() => (document.querySelector('.n[data-id="long"]') as HTMLElement).offsetWidth)
  expect(longW).toBeLessThanOrEqual(262)
  expect(longW).toBeGreaterThan(200)
  expect(await page.locator('.n').count()).toBe([...derive(ops).nodes.values()].filter((n) => n.vis).length)
  expect(await overlaps(page)).toEqual([])
  expect(errors).toEqual([])
  await app.close()
})
