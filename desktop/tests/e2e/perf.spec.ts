/**
 * The 120 fps gate. The Fermat session (238 ops, ~40 cards) is played at speed 8 through the replay path while the
 * app's frame meter records each frame's main-thread work (the stage's callback through the end of rendering), a rAF
 * probe records frame intervals, and PerformanceObservers record long tasks and long animation frames.
 * The gate is on main-thread work, which does not depend on the display: p95 frame work ≤ 8.3 ms (one 120 Hz frame)
 * and no long task over 50 ms. The observed rAF rate is reported (it is the display's, or less when frames drop).
 * The layout must never solve on the main thread: the transport is the Worker, every request sent was answered by
 * it, and the window's own solve counter stays 0.
 */
import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import flt from '../fixtures/flt.json'
import type { Op } from '../../src/shared/types'

test.setTimeout(300000)

const FRAME_BUDGET_MS = 8.3
const LONG_TASK_MS = 50
const SPEED = Number(process.env.PERF_SPEED) || 8

interface Probe { intervals: number[]; longtasks: Array<[number, number]>; loafs: Array<[number, number, number, string]> }

/** the window shown, in front and never throttled as a background page */
async function front(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow, app: a }) => {
    const w = BrowserWindow.getAllWindows()[0]
    w.webContents.setBackgroundThrottling(false)
    w.show()
    w.moveTop()
    a.focus({ steal: true })
    w.focus()
  })
}

async function launch() {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForLoadState('domcontentloaded')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await front(app)
  return { app, page, errors, close }
}

async function waitForRest(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 15000 })
}

/** start the probes: rAF intervals, long tasks, long animation frames */
async function startProbe(page: Page): Promise<void> {
  await page.evaluate(() => {
    const p: Probe & { stop: boolean } = { intervals: [], longtasks: [], loafs: [], stop: false }
    ;(window as unknown as { __probe: typeof p }).__probe = p
    let last = -1
    const frame = (now: number) => {
      if (last >= 0) p.intervals.push(now - last)
      last = now
      if (!p.stop) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (!p.stop) p.longtasks.push([e.startTime, e.duration])
    }).observe({ type: 'longtask' })
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as Array<PerformanceEntry & { blockingDuration?: number; scripts?: Array<{ sourceFunctionName?: string; invoker?: string; duration: number }> }>) {
          if (p.stop) continue
          const top = (e.scripts ?? []).slice().sort((a, b) => b.duration - a.duration)[0]
          p.loafs.push([e.startTime, e.duration, e.blockingDuration ?? 0, top ? `${top.invoker ?? ''} ${top.sourceFunctionName ?? ''} ${top.duration.toFixed(0)}ms` : ''])
        }
      }).observe({ type: 'long-animation-frame' })
    } catch { /* not supported: reported as none */ }
  })
}

async function stopProbe(page: Page): Promise<Probe> {
  return page.evaluate(() => {
    const p = (window as unknown as { __probe: Probe & { stop: boolean } }).__probe
    p.stop = true
    return { intervals: p.intervals, longtasks: p.longtasks, loafs: p.loafs }
  })
}

const q = (xs: number[], k: number) => {
  if (!xs.length) return 0
  const s = xs.slice().sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(k * s.length) - 1))]
}
const r2 = (x: number) => Math.round(x * 100) / 100

test(`the Fermat session at speed ${SPEED}: p95 main-thread frame work ≤ ${FRAME_BUDGET_MS} ms, no long task over ${LONG_TASK_MS} ms, layout only in the worker`, async () => {
  const { page, errors, close } = await launch()
  const shown = await page.evaluate(() => {
    const c = document.getElementById('links') as HTMLCanvasElement
    return { visibility: document.visibilityState, focus: document.hasFocus(), dpr: devicePixelRatio, w: innerWidth, h: innerHeight, canvas: [c.width, c.height] }
  })
  // the links canvas has one backing pixel per device pixel (sharp lines on a Retina display)
  expect(shown.canvas).toEqual([Math.round(shown.w * shown.dpr), Math.round(shown.h * shown.dpr)])
  await startProbe(page)
  await page.evaluate(() => window.__test!.perf.start())
  const t0 = Date.now()
  await page.evaluate(({ ops, speed }) => window.__test!.play(ops, speed), { ops: flt.ops as unknown as Op[], speed: SPEED })
  await waitForRest(page)
  const wall = Date.now() - t0
  const probe = await stopProbe(page)
  const { samples, stats, layout, cards, after } = await page.evaluate(() => {
    const t = window.__test!
    const out = { samples: t.perf.samples(), stats: t.perf.stats(), layout: t.layout(), cards: document.querySelectorAll('.n').length, after: document.visibilityState }
    t.perf.stop()
    return out
  })
  await close()

  const f = samples.frame
  const report = {
    speed: SPEED,
    wallMs: wall,
    window: { ...shown, visibilityAfter: after },
    cards,
    frames: f.length,
    frameWork: { p50: r2(q(f, 0.5)), p95: r2(q(f, 0.95)), p99: r2(q(f, 0.99)), max: r2(Math.max(...f)), over8_3: f.filter((x) => x > FRAME_BUDGET_MS).length },
    tick: { p50: r2(stats.tick.p50), p95: r2(stats.tick.p95), p99: r2(stats.tick.p99), max: r2(stats.tick.max) },
    raf: {
      hz: r2(1000 / q(probe.intervals, 0.5)),
      meanHz: r2(1000 / (probe.intervals.reduce((a, b) => a + b, 0) / probe.intervals.length)),
      p95IntervalMs: r2(q(probe.intervals, 0.95)),
      // a frame that took more than 1.5 display intervals: at least one was dropped
      dropped: probe.intervals.filter((x) => x > 1.5 * q(probe.intervals, 0.5)).length
    },
    longtasks: { count: probe.longtasks.length, max: r2(Math.max(0, ...probe.longtasks.map((x) => x[1]))), all: probe.longtasks.map((x) => r2(x[1])) },
    loafs: probe.loafs.map((x) => ({ at: r2(x[0]), ms: r2(x[1]), blocking: r2(x[2]), top: x[3] })),
    layout
  }
  console.log('perf', JSON.stringify(report, null, 1))

  expect(shown.visibility).toBe('visible')
  expect(cards).toBeGreaterThan(15)
  expect(f.length).toBeGreaterThan(1000)
  expect(report.frameWork.p95).toBeLessThanOrEqual(FRAME_BUDGET_MS)
  expect(report.longtasks.max).toBeLessThanOrEqual(LONG_TASK_MS)
  // the layout ran in the worker, every request it was sent came back, and no solve ran in the window
  expect(layout.transport).toBe('worker')
  expect(layout.sent).toBeGreaterThan(20)
  expect(layout.answered).toBe(layout.sent)
  expect(layout.mainSolves).toBe(0)
  expect(errors).toEqual([])
})

test('the probes see what they should: a 70 ms task is a long task, a 12 ms frame callback is a 12 ms frame', async () => {
  const { page, close } = await launch()
  await startProbe(page)
  await page.evaluate(() => window.__test!.perf.start())
  await page.evaluate(() => new Promise<void>((r) => {
    setTimeout(() => {
      const t = performance.now()
      while (performance.now() - t < 70) { /* block the main thread */ }
      requestAnimationFrame(() => {
        const u = performance.now()
        while (performance.now() - u < 12) { /* a heavy frame */ }
        setTimeout(r, 200)
      })
    }, 50)
  }))
  await page.waitForTimeout(200)
  const probe = await stopProbe(page)
  const frame = await page.evaluate(() => { const f = window.__test!.perf.samples().frame; window.__test!.perf.stop(); return f })
  await close()
  expect(Math.max(...probe.longtasks.map((x) => x[1]))).toBeGreaterThanOrEqual(70)
  expect(frame.filter((x) => x >= 12).length).toBeGreaterThanOrEqual(1)
})

test('opening the whole Fermat board at once (one burst of 238 ops): no long task over 50 ms while it settles', async () => {
  const { page, errors, close } = await launch()
  await startProbe(page)
  await page.evaluate(() => window.__test!.perf.start())
  const t0 = await page.evaluate(() => performance.now())
  await page.evaluate(({ ops }) => window.__test!.loadOps(ops), { ops: flt.ops as unknown as Op[] })
  await waitForRest(page)
  const probe = await stopProbe(page)
  const f = await page.evaluate(() => { const s = window.__test!.perf.samples().frame; window.__test!.perf.stop(); return s })
  await close()
  const report = {
    frames: f.length,
    frameWork: { p50: r2(q(f, 0.5)), p95: r2(q(f, 0.95)), p99: r2(q(f, 0.99)), max: r2(Math.max(...f)) },
    longtasks: probe.longtasks.map((x) => ({ at: r2(x[0] - t0), ms: r2(x[1]) })),
    loafs: probe.loafs.map((x) => ({ at: r2(x[0] - t0), ms: r2(x[1]), blocking: r2(x[2]), top: x[3] }))
  }
  console.log('open', JSON.stringify(report))
  expect(Math.max(0, ...probe.longtasks.map((x) => x[1]))).toBeLessThanOrEqual(LONG_TASK_MS)
  expect(errors).toEqual([])
})

test('⌥⌘P (View › Performance Overlay) shows fps, p95 frame time and the last solve; hidden by default', async () => {
  const { app, page, close } = await launch()
  const toggle = () => app.evaluate(({ Menu }) => { Menu.getApplicationMenu()!.getMenuItemById('perf')!.click() })
  const item = await app.evaluate(({ Menu }) => {
    const i = Menu.getApplicationMenu()!.getMenuItemById('perf')
    return i ? { label: i.label, accel: i.accelerator } : null
  })
  expect(item).toEqual({ label: 'Performance Overlay', accel: 'Alt+CmdOrCtrl+P' })
  await expect(page.locator('#perf')).toHaveCount(0)
  await toggle()
  await expect(page.locator('#perf')).toBeVisible()
  await page.evaluate(({ ops }) => window.__test!.loadOps(ops), { ops: (flt.ops as unknown as Op[]).slice(0, 40) })
  await waitForRest(page)
  await page.waitForTimeout(600)
  const text = await page.locator('#perf').innerText()
  expect(text).toMatch(/\d+ fps/)
  expect(text).toMatch(/p95 \d+\.\d ms/)
  expect(text).toMatch(/solve \d+\.\d ms/)
  // the solve shown is the worker's last one
  const layout = await page.evaluate(() => window.__test!.layout())
  expect(layout.answered).toBeGreaterThan(0)
  expect(text).toContain('solve ' + layout.lastMs.toFixed(1) + ' ms')
  await toggle()
  await expect(page.locator('#perf')).toHaveCount(0)
  await close()
})
