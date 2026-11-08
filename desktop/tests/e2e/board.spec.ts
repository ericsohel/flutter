import { test, expect, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import { readFileSync, mkdirSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { derive } from '../../src/shared/derive'
import type { Op } from '../../src/shared/types'

const fixture = (n: string): Op[] =>
  JSON.parse(readFileSync(path.join(__dirname, '../fixtures', `${n}.json`), 'utf8')).ops

const LONG = Array.from({ length: 400 }, (_, i) => `word${i % 10}`).join(' ').slice(0, 2000)

async function waitForRest(page: Page): Promise<void> {
  // two frames first: a change made just now has not yet cleared a data-rest="1" left from before it
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 15000 })
}

async function launch() {
  const { app, close, profile } = await launchApp()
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
  return { app, page, errors, close, profile }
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
  const { page, errors, close } = await launch()
  const ops = fixture('run-8')
  await page.evaluate((o) => (window as any).__test.loadOps(o), ops)
  await waitForRest(page)

  const visible = [...derive(ops).nodes.values()].filter((n) => n.vis).length
  expect(await page.locator('.n').count()).toBe(visible)
  expect(await overlaps(page)).toEqual([])

  // the camera frames the work: the problem and the latest card (u17, the answer, an idea on P) are fully in view,
  // clear of the top bar, the Pen and Flutter's margin
  const inView = await page.evaluate(() => {
    const area = { x0: 0, y0: 64, x1: innerWidth - (innerWidth > 760 ? 310 : 0), y1: innerHeight - 140 }
    return ['P', 'u17'].map((id) => {
      const r = document.querySelector(`.n[data-id="${id}"]`)!.getBoundingClientRect()
      const ok = r.left >= area.x0 && r.top >= area.y0 && r.right <= area.x1 && r.bottom <= area.y1
      return `${id}:${ok ? 'in' : `out ${r.left.toFixed(0)},${r.top.toFixed(0)},${r.right.toFixed(0)},${r.bottom.toFixed(0)}`}`
    })
  })
  expect(inView).toEqual(['P:in', 'u17:in'])

  // idle: nothing moves (no card, no camera) over 2 s
  const t0 = await transforms(page)
  await page.waitForTimeout(2000)
  expect(await transforms(page)).toBe(t0)

  mkdirSync(path.join(__dirname, '__screens__'), { recursive: true })
  await page.screenshot({ path: path.join(__dirname, '__screens__', 'board-run8.png') })

  expect(errors).toEqual([])
  await close()
})

test('a 2,000-character card stays a card: at most 262 px wide, without overlaps', async () => {
  const { page, errors, close } = await launch()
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
  await close()
})

test('a write the store refuses goes to a recovery file, is marked, and the writes after it are stored', async () => {
  const { page, errors, close, profile } = await launch()
  const ops = [
    { t: 0, op: 'problem', text: 'p' },
    { t: 1 } as unknown as Op, // malformed: main's validation refuses it
    { t: 2, op: 'question', id: 'q', parent: 'P', text: 'q' }
  ] as Op[]
  await page.evaluate((o) => (window as any).__test.loadOps(o), ops)
  await expect(page.locator('.savemark')).toHaveText("Couldn't save some changes · kept in a recovery file")
  const files = readdirSync(path.join(profile, 'recovery'))
  expect(files.length).toBe(1)
  const rec = JSON.parse(readFileSync(path.join(profile, 'recovery', files[0]), 'utf8'))
  expect(rec.error).toMatch(/invalid argument/)
  expect(rec.writes[0].ops.map((o: { seq: number }) => o.seq)).toEqual([2])
  // the good ops were stored
  const stored = await page.evaluate(async () => {
    const [b] = await window.flutter.store.listBoards()
    return (await window.flutter.store.loadBoard(b.id)).map((s) => s.seq)
  })
  expect(stored).toEqual([1, 3])
  // expected warnings only; no errors
  expect(errors).toEqual([])
  await close()
})
