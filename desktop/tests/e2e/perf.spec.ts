/**
 * The 120 fps gate. Meant to run on Eric's Mac (ProMotion, 120 Hz); PERF_BUDGET_MS relaxes the frame budget
 * elsewhere (a slow CI box), PERF_SPEED the replay speed.
 *
 * The Fermat session (238 ops, ~40 cards) is played at speed 8 through the replay path, with four views of the main
 * thread:
 * - busy time per frame, from a Chromium trace (CDP Tracing, category `toplevel`): every task the renderer's main
 *   thread ran (timers, IPC replies, React's scheduler, microtasks and so `view.render`, GC, the frame itself), cut
 *   at the rAF probe's `performance.mark`s, so each sample is all the main-thread work between two consecutive rAFs;
 * - frame work from the app's FrameMeter: the stage's callback through the end of that frame's rendering;
 * - long tasks and long animation frames (PerformanceObserver `longtask`, `long-animation-frame`): anything over 50 ms;
 * - rAF intervals from a probe: the observed rate, and dropped frames (an interval over 1.5× the median).
 * Gate: p95 busy and p95 frame work ≤ 8.3 ms, no long task or long animation frame, at most 1% dropped frames, the
 * window shown (not minimized) with a visible document at the start and at the end (test mode keeps it off-screen and
 * unfocused, rendering at full rate: the app's quiet switches). A run that fails only on timing gets one retry; both
 * attempts are reported. Layout must never solve on the main thread: the transport is the Worker, every request
 * sent was answered, and the window's own solve counter stays 0.
 */
import { test, expect, type CDPSession, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import flt from '../fixtures/flt.json'
import type { Op } from '../../src/shared/types'
import { derive } from '../../src/shared/derive'

test.setTimeout(600000)

const FRAME_BUDGET_MS = Number(process.env.PERF_BUDGET_MS) || 8.3
const LONG_TASK_MS = 50
const DROPPED_MAX = 0.01
const SPEED = Number(process.env.PERF_SPEED) || 8
const MARK = 'flt-raf'

interface Probe { intervals: number[]; longtasks: Array<[number, number]>; loafs: Array<[number, number, number, string]>; loafSupported: boolean }

/** the window shown (off-screen and unfocused in test mode) and never throttled as a background page */
async function front(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    // a log of focus and visibility changes, for the failure message
    const g = globalThis as unknown as { __shownLog?: string[] }
    if (!g.__shownLog) {
      g.__shownLog = []
      const t0 = Date.now()
      for (const ev of ['blur', 'focus', 'minimize', 'restore', 'hide', 'show'] as const) {
        w.on(ev as 'blur', () => g.__shownLog!.push(`${ev}@${((Date.now() - t0) / 1000).toFixed(1)}s`))
      }
    }
    w.webContents.setBackgroundThrottling(false)
    w.showInactive()
  })
}

/**
 * shown: the OS window visible and not minimized, the document visible. Focus (`osFocused`, `hasFocus`) is reported
 * but not required: the test-mode window never takes focus (it runs off-screen while the person works), and the
 * quiet switches keep its renderer, timers and frames at full rate there (asserted through dropped frames and the
 * reported rAF rate).
 */
async function shownState(app: ElectronApplication, page: Page) {
  const win = await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    return { visible: w.isVisible(), osFocused: w.isFocused(), minimized: w.isMinimized(), log: ((globalThis as unknown as { __shownLog?: string[] }).__shownLog ?? []).join(' ') }
  })
  const doc = await page.evaluate(() => ({ visibility: document.visibilityState, hasFocus: document.hasFocus() }))
  return { ...win, ...doc, ok: win.visible && !win.minimized && doc.visibility === 'visible' }
}

async function launch(brain?: string) {
  const { app, close } = await launchApp(brain ? { env: { FLUTTER_TEST_BRAIN: brain } } : {})
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForLoadState('domcontentloaded')
  // the board list comes first: start a new problem
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await front(app)
  return { app, page, errors, close }
}

async function waitForRest(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 15000 })
}

/** start the probes: rAF intervals (each rAF also leaves a trace mark), long tasks, long animation frames */
async function startProbe(page: Page): Promise<void> {
  await page.evaluate((mark) => {
    const loafSupported = PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')
    const p: Probe & { stop: boolean } = { intervals: [], longtasks: [], loafs: [], loafSupported, stop: false }
    ;(window as unknown as { __probe: typeof p }).__probe = p
    let last = -1
    const frame = (now: number) => {
      if (p.stop) return
      performance.mark(mark)
      performance.clearMarks(mark)
      if (last >= 0) p.intervals.push(now - last)
      last = now
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (!p.stop) p.longtasks.push([e.startTime, e.duration])
    }).observe({ type: 'longtask' })
    if (loafSupported) {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as Array<PerformanceEntry & { blockingDuration?: number; scripts?: Array<{ sourceFunctionName?: string; invoker?: string; duration: number }> }>) {
          if (p.stop) continue
          const top = (e.scripts ?? []).slice().sort((a, b) => b.duration - a.duration)[0]
          p.loafs.push([e.startTime, e.duration, e.blockingDuration ?? 0, top ? `${top.invoker ?? ''} ${top.sourceFunctionName ?? ''} ${top.duration.toFixed(0)}ms` : ''])
        }
      }).observe({ type: 'long-animation-frame' })
    }
  }, MARK)
}

async function stopProbe(page: Page): Promise<Probe> {
  return page.evaluate(() => {
    const p = (window as unknown as { __probe: Probe & { stop: boolean } }).__probe
    p.stop = true
    return { intervals: p.intervals, longtasks: p.longtasks, loafs: p.loafs, loafSupported: p.loafSupported }
  })
}

// --- the trace: every task on the renderer's main thread ---------------------------------------------------------

async function startTrace(app: ElectronApplication, page: Page): Promise<CDPSession> {
  const cdp = await app.context().newCDPSession(page)
  await cdp.send('Tracing.start', {
    traceConfig: { includedCategories: ['toplevel', 'blink.user_timing'], recordMode: 'recordContinuously' },
    transferMode: 'ReturnAsStream'
  } as never)
  return cdp
}

interface TraceEvent { name: string; ph: string; cat: string; ts: number; dur?: number; pid: number; tid: number }

async function endTrace(cdp: CDPSession): Promise<TraceEvent[]> {
  const done = new Promise<{ stream: string }>((r) => cdp.once('Tracing.tracingComplete', (e) => r(e as { stream: string })))
  await cdp.send('Tracing.end')
  const { stream } = await done
  const parts: string[] = []
  for (;;) {
    const c = (await cdp.send('IO.read', { handle: stream, size: 4 << 20 })) as { data: string; eof: boolean; base64Encoded?: boolean }
    parts.push(c.base64Encoded ? Buffer.from(c.data, 'base64').toString() : c.data)
    if (c.eof) break
  }
  await cdp.send('IO.close', { handle: stream })
  const j = JSON.parse(parts.join(''))
  return (Array.isArray(j) ? j : j.traceEvents) as TraceEvent[]
}

/** main-thread busy ms between consecutive rAF marks: the union of the thread's top-level tasks, cut at the marks */
function busyPerFrame(ev: TraceEvent[]): { marks: number; busy: number[] } {
  const marks = ev.filter((e) => e.name === MARK && e.ph !== 'M')
  if (marks.length < 2) return { marks: marks.length, busy: [] }
  const { pid, tid } = marks[0]
  const ms = marks.map((e) => e.ts).sort((a, b) => a - b)
  const spans = ev
    .filter((e) => e.pid === pid && e.tid === tid && e.ph === 'X' && e.dur !== undefined && e.cat.split(',').includes('toplevel'))
    .map((e) => [e.ts, e.ts + e.dur!] as [number, number])
    .sort((a, b) => a[0] - b[0])
  // merge nested and overlapping spans
  const merged: Array<[number, number]> = []
  for (const s of spans) {
    const last = merged[merged.length - 1]
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1])
    else merged.push([s[0], s[1]])
  }
  const busy: number[] = []
  let j = 0
  for (let i = 0; i + 1 < ms.length; i++) {
    const a = ms[i]
    const b = ms[i + 1]
    while (j < merged.length && merged[j][1] <= a) j++
    let sum = 0
    for (let k = j; k < merged.length && merged[k][0] < b; k++) sum += Math.min(b, merged[k][1]) - Math.max(a, merged[k][0])
    busy.push(sum / 1000)
  }
  return { marks: ms.length, busy }
}

// --- numbers ------------------------------------------------------------------------------------------------------

const q = (xs: number[], k: number) => {
  if (!xs.length) return 0
  const s = xs.slice().sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(k * s.length) - 1))]
}
const maxOf = (xs: number[]) => xs.reduce((m, x) => (x > m ? x : m), 0)
const r2 = (x: number) => Math.round(x * 100) / 100
const dist = (xs: number[]) => ({ p50: r2(q(xs, 0.5)), p95: r2(q(xs, 0.95)), p99: r2(q(xs, 0.99)), max: r2(maxOf(xs)), over: xs.filter((x) => x > FRAME_BUDGET_MS).length })

/** a run to measure: the fake Brain fixture it uses, what it does (resolves when its last op is applied), the cards
 *  it must leave at least, and checks of its own once it rests */
interface Run {
  brain?: string
  drive(page: Page): Promise<void>
  minCards: number
  check?(page: Page): Promise<string[]>
  label: Record<string, unknown>
}

const fermatRun: Run = {
  drive: (page) => page.evaluate(({ ops, speed }) => window.__test!.play(ops, speed), { ops: flt.ops as unknown as Op[], speed: SPEED }),
  minCards: 16,
  label: { speed: SPEED }
}

async function measureFermat(run: Run = fermatRun) {
  const { app, page, errors, close } = await launch(run.brain)
  const timing: string[] = []
  const other: string[] = []
  try {
    const start = await shownState(app, page)
    if (!start.ok) other.push(`the window must be shown when the run starts (the browser throttles a hidden one): ${JSON.stringify(start)}`)
    const env = await page.evaluate(() => {
      const c = document.getElementById('links') as HTMLCanvasElement
      return { dpr: devicePixelRatio, w: innerWidth, h: innerHeight, canvas: [c.width, c.height] }
    })
    const cdp = await startTrace(app, page)
    await startProbe(page)
    await page.evaluate(() => window.__test!.perf.start())
    const t0 = Date.now()
    await run.drive(page)
    await waitForRest(page)
    const wall = Date.now() - t0
    const probe = await stopProbe(page)
    const end = await shownState(app, page)
    const { samples, stats, layout, cards } = await page.evaluate(() => {
      const t = window.__test!
      const out = { samples: t.perf.samples(), stats: t.perf.stats(), layout: t.layout(), cards: document.querySelectorAll('.n').length }
      t.perf.stop()
      return out
    })
    const trace = busyPerFrame(await endTrace(cdp))
    if (!end.ok) other.push(`the window must still be shown when the run ends (hidden or minimized?): ${JSON.stringify(end)}`)

    const f = samples.frame
    const iv = probe.intervals
    const med = q(iv, 0.5)
    const dropped = iv.filter((x) => x > 1.5 * med).length
    const report = {
      ...run.label,
      budgetMs: FRAME_BUDGET_MS,
      wallMs: wall,
      window: { ...env, start, end },
      cards,
      busy: { frames: trace.busy.length, ...dist(trace.busy) },
      frameWork: { frames: f.length, ticks: stats.ticks, ...dist(f) },
      tick: dist(samples.tick),
      raf: { hz: r2(1000 / med), meanHz: r2(1000 / (iv.reduce((a, b) => a + b, 0) / iv.length)), p95IntervalMs: r2(q(iv, 0.95)), intervals: iv.length, dropped, droppedPct: r2((100 * dropped) / iv.length) },
      longtasks: { count: probe.longtasks.length, max: r2(maxOf(probe.longtasks.map((x) => x[1]))), all: probe.longtasks.map((x) => r2(x[1])) },
      loafs: { supported: probe.loafSupported, count: probe.loafs.length, all: probe.loafs.map((x) => ({ ms: r2(x[1]), blocking: r2(x[2]), top: x[3] })) },
      layout
    }

    // what must hold whatever the machine
    if (!(cards >= run.minCards)) other.push(`only ${cards} cards on the board (want ${run.minCards})`)
    if (run.check) other.push(...(await run.check(page)))
    if (!(f.length > 1000)) other.push(`only ${f.length} frames metered`)
    if (Math.abs(f.length - stats.ticks) > 2) other.push(`frame samples ${f.length} ≠ ticks ${stats.ticks}: the meter lost samples`)
    if (Math.abs(trace.marks - (iv.length + 1)) > 2) other.push(`trace marks ${trace.marks} ≠ probe frames ${iv.length + 1}`)
    if (!probe.loafSupported) other.push('long-animation-frame is not supported here')
    if (JSON.stringify(env.canvas) !== JSON.stringify([Math.round(env.w * env.dpr), Math.round(env.h * env.dpr)])) other.push(`links canvas ${env.canvas} is not w·dpr × h·dpr`)
    if (layout.transport !== 'worker') other.push(`layout transport is ${layout.transport}, not the worker`)
    if (!(layout.sent > 20)) other.push(`only ${layout.sent} layout requests`)
    if (layout.answered !== layout.sent) other.push(`the worker answered ${layout.answered} of ${layout.sent} requests`)
    if (layout.mainSolves !== 0) other.push(`${layout.mainSolves} solves ran on the main thread`)
    if (errors.length) other.push(`console errors: ${errors.join(' | ')}`)
    // timing
    if (report.busy.p95 > FRAME_BUDGET_MS) timing.push(`p95 main-thread busy per frame ${report.busy.p95} ms > ${FRAME_BUDGET_MS}`)
    if (report.frameWork.p95 > FRAME_BUDGET_MS) timing.push(`p95 frame work ${report.frameWork.p95} ms > ${FRAME_BUDGET_MS}`)
    if (report.longtasks.max > LONG_TASK_MS) timing.push(`a long task of ${report.longtasks.max} ms`)
    if (report.loafs.count) timing.push(`${report.loafs.count} long animation frame(s): ${JSON.stringify(report.loafs.all)}`)
    if (dropped / iv.length > DROPPED_MAX) timing.push(`${report.raf.droppedPct}% dropped frames > ${DROPPED_MAX * 100}%`)
    return { report, timing, other }
  } finally {
    await close()
  }
}

/** measure `run`; a run that failed only on timing gets one retry; both attempts are reported */
async function gated(run: Run, name: string): Promise<void> {
  const attempts: Array<Awaited<ReturnType<typeof measureFermat>>> = []
  for (let i = 0; i < 2; i++) {
    const a = await measureFermat(run)
    attempts.push(a)
    console.log(`${name} attempt ${i + 1}`, JSON.stringify(a.report, null, 1))
    if (a.timing.length || a.other.length) console.log(`${name} attempt ${i + 1} failed:`, [...a.other, ...a.timing].join('\n  '))
    // only a run that failed on timing alone is retried (once)
    if (a.other.length || !a.timing.length) break
  }
  test.info().annotations.push({ type: `${name} attempts`, description: JSON.stringify(attempts.map((a) => ({ busy: a.report.busy, frameWork: a.report.frameWork, raf: a.report.raf, failed: [...a.other, ...a.timing] }))) })
  const last = attempts[attempts.length - 1]
  expect(last.other, 'checks that hold whatever the machine').toEqual([])
  expect(last.timing, `timing (attempt ${attempts.length} of at most 2)`).toEqual([])
}

test(`the Fermat session at speed ${SPEED}: p95 main-thread busy and frame work ≤ ${FRAME_BUDGET_MS} ms, no long task or long frame, ≤ 1% dropped, layout only in the worker`, async () => {
  await gated(fermatRun, 'perf')
})

// --- 60 cards written while Flutter's replies stream --------------------------------------------------------------

/** a person's steps for 60 cards: the Fermat session's cards and claims in order (the agents' own ops left out:
 *  here the agents answer), then ideas on the problem up to 60 cards */
function sixtyCardSteps(): Op[][] {
  const steps: Op[][] = []
  let cards = 0
  for (const o of flt.ops as unknown as Op[]) {
    if (o.op === 'problem' || o.op === 'question' || o.op === 'idea') { steps.push([o]); cards++ }
    else if (o.op === 'close') steps.push([o])
  }
  for (let k = 1; cards < 60; k++, cards++) {
    steps.push([{ t: 400000 + k * 1000, op: 'idea', id: 'u' + (900 + k), on: 'P', kind: 'observation', text: `Another look at the sums of powers, from a different side (${k}).` } as Op])
  }
  return steps
}

const STREAM_STEP_MS = 600

const streamingRun: Run = {
  // tests/fixtures/brain/perf.json: every agent answers after 300 ms; Flutter's notes stream one sentence every 300 ms
  brain: 'perf',
  // a claim folds its question's cards: 60 written, fewer shown (all 60 checked on the board below)
  minCards: 30,
  label: { run: '60 cards, a step every ' + STREAM_STEP_MS + ' ms, replies streaming every 300 ms' },
  async drive(page) {
    await page.evaluate(() => window.__test!.loadOps([]))
    // every sentence that appears in the dock, while the run lasts
    await page.evaluate(() => {
      const w = window as unknown as { __sentences: number }
      w.__sentences = 0
      new MutationObserver((ms) => {
        for (const m of ms) for (const n of m.addedNodes) if (n instanceof HTMLElement) w.__sentences += (n.matches('.s') ? 1 : 0) + n.querySelectorAll('.s').length
      }).observe(document.getElementById('dock')!, { childList: true, subtree: true })
    })
    await page.evaluate(async ({ steps, gap }) => {
      for (const s of steps) {
        window.__test!.apply(s)
        await new Promise((r) => setTimeout(r, gap))
      }
    }, { steps: sixtyCardSteps(), gap: STREAM_STEP_MS })
    // the last replies: until Flutter is done thinking
    await page.waitForFunction(() => document.getElementById('fstate')?.textContent !== 'thinking…', null, { timeout: 30000 })
  },
  async check(page) {
    const out: string[] = []
    const ids = sixtyCardSteps().flat().flatMap((o) => (o.op === 'question' || o.op === 'idea' ? [o.id] : o.op === 'problem' ? ['P'] : []))
    const { notes, sentences, onBoard } = await page.evaluate((ids) => ({
      notes: window.__test!.notes().length,
      sentences: (window as unknown as { __sentences: number }).__sentences,
      onBoard: ids.filter((id) => window.__test!.card(id)).length
    }), ids)
    console.log('streaming run:', JSON.stringify({ written: ids.length, onBoard, notes, sentences }))
    if (ids.length !== 60 || onBoard !== 60) out.push(`${onBoard} of ${ids.length} cards written are on the board (want 60)`)
    if (notes < 10) out.push(`only ${notes} of Flutter's notes landed`)
    if (sentences < 30) out.push(`only ${sentences} streamed sentences appeared in the dock`)
    return out
  }
}

test(`60 cards written while Flutter's replies stream every 300 ms: p95 main-thread busy and frame work ≤ ${FRAME_BUDGET_MS} ms, no long task or long frame, ≤ 1% dropped`, async () => {
  await gated(streamingRun, 'streaming perf')
})

test('the probes see what they should: a 70 ms task is a long task, a long animation frame and a 70 ms busy frame in the trace; a 12 ms rAF callback is a 12 ms frame', async () => {
  const { app, page, close } = await launch()
  const cdp = await startTrace(app, page)
  await startProbe(page)
  await page.evaluate(() => window.__test!.perf.start())
  await page.evaluate(() => new Promise<void>((r) => {
    setTimeout(() => {
      const t = performance.now()
      while (performance.now() - t < 70) { /* block the main thread */ }
      // the probe's busy loop runs after the stage's callback in the same frame (the stage's loop re-arms every
      // frame and was registered first), so the meter's frame sample covers it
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
  const trace = busyPerFrame(await endTrace(cdp))
  await close()
  console.log('calibration', JSON.stringify({ longtasks: probe.longtasks.map((x) => r2(x[1])), loafs: probe.loafs.map((x) => r2(x[1])), traceMaxBusy: r2(maxOf(trace.busy)), meterMax: r2(maxOf(frame)) }))
  expect(maxOf(probe.longtasks.map((x) => x[1]))).toBeGreaterThanOrEqual(70)
  expect(probe.loafSupported).toBe(true)
  expect(maxOf(probe.loafs.map((x) => x[1]))).toBeGreaterThanOrEqual(70)
  expect(maxOf(trace.busy)).toBeGreaterThanOrEqual(69.5) // the trace clock rounds: 69.98 ms seen for the 70 ms loop
  expect(frame.filter((x) => x >= 12).length).toBeGreaterThanOrEqual(1)
})

test('opening the whole Fermat board at once (one burst of 238 ops): every card placed in under 1 s, no long task or long animation frame while it settles', async () => {
  const { page, errors, close } = await launch()
  await startProbe(page)
  await page.evaluate(() => window.__test!.perf.start())
  const visible = [...derive(flt.ops as unknown as Op[]).nodes.values()].filter((n) => n.vis).length
  // from the call to every card drawn and placed (stored first, then derived, measured, solved in the worker)
  const loadMs = await page.evaluate(async ({ ops, visible }) => {
    const t0 = performance.now()
    await window.__test!.loadOps(ops)
    await new Promise<void>((r) => {
      const f = () => {
        const els = [...document.querySelectorAll<HTMLElement>('.n')]
        const t = window.__test!.targets()
        if (els.length === visible && els.every((e) => t[e.dataset.id!])) r()
        else requestAnimationFrame(f)
      }
      f()
    })
    return performance.now() - t0
  }, { ops: flt.ops as unknown as Op[], visible })
  console.log('Fermat loaded and placed in', loadMs.toFixed(0), 'ms')
  expect(loadMs).toBeLessThan(1000)
  await waitForRest(page)
  const probe = await stopProbe(page)
  const f = await page.evaluate(() => { const s = window.__test!.perf.samples().frame; window.__test!.perf.stop(); return s })
  await close()
  console.log('open', JSON.stringify({ frameWork: dist(f), longtasks: probe.longtasks.map((x) => r2(x[1])), loafs: probe.loafs.map((x) => ({ ms: r2(x[1]), top: x[3] })) }))
  expect(maxOf(probe.longtasks.map((x) => x[1]))).toBeLessThanOrEqual(LONG_TASK_MS)
  expect(probe.loafs).toEqual([])
  expect(errors).toEqual([])
})

test('a change of device pixel ratio with no resize re-sizes the links canvas to the new ratio and redraws the links', async () => {
  const { app, page, close } = await launch()
  await page.evaluate(({ ops }) => window.__test!.loadOps(ops), { ops: (flt.ops as unknown as Op[]).slice(0, 60) })
  await waitForRest(page)
  const read = () => page.evaluate(() => {
    const c = document.getElementById('links') as HTMLCanvasElement
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    let inked = 0
    for (let i = 3; i < d.length; i += 4 * 7) if (d[i]) inked++
    return { dpr: devicePixelRatio, w: innerWidth, h: innerHeight, canvas: [c.width, c.height], inked, resizes: (window as unknown as { __resizes?: number }).__resizes ?? 0 }
  })
  await page.evaluate(() => addEventListener('resize', () => { const w = window as unknown as { __resizes?: number }; w.__resizes = (w.__resizes ?? 0) + 1 }))
  const before = await read()
  expect(before.canvas).toEqual([Math.round(before.w * before.dpr), Math.round(before.h * before.dpr)])
  expect(before.inked).toBeGreaterThan(0)
  const cdp = await app.context().newCDPSession(page)
  const to = before.dpr === 3 ? 2 : 3
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 0, height: 0, deviceScaleFactor: to, mobile: false })
  await page.waitForFunction((d) => devicePixelRatio === d, to)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const after = await read()
  console.log('dpr', JSON.stringify({ before, after }))
  expect(after.dpr).toBe(to)
  expect(after.w).toBe(before.w) // no resize of the CSS viewport
  expect(after.canvas).toEqual([Math.round(after.w * to), Math.round(after.h * to)])
  expect(after.inked).toBeGreaterThan(0) // redrawn, not left blank by the re-size
  await cdp.send('Emulation.clearDeviceMetricsOverride')
  await close()
})

test('⌥⌘P (View › Performance Overlay) shows fps, p95 frame time and the last solve; hidden by default', async () => {
  const { app, page, close } = await launch()
  const toggle = () => app.evaluate(({ Menu }) => { Menu.getApplicationMenu()!.getMenuItemById('perf')!.click() })
  const item = await app.evaluate(({ Menu }) => {
    const i = Menu.getApplicationMenu()!.getMenuItemById('perf')
    return i ? { label: i.label, accel: i.accelerator } : null
  })
  // the item and its accelerator are checked; the OS key chord itself cannot be sent from here (the menu takes it
  // before the page), so the item is clicked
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

/** no frame of opening the editor or widening the column drops a frame at 60 Hz (fix round 1 of Task 4b) */
const WORST_FRAME_MS = 16.7

test(`opening the editor, then the program column widening to half the screen and back: p95 frame work ≤ ${FRAME_BUDGET_MS} ms, every frame ≤ ${WORST_FRAME_MS} ms, no long task or long animation frame`, async () => {
  const { app, page, errors, close } = await launch()
  // a 60-op Fermat board (about a dozen cards)
  const base = (flt.ops as unknown as Op[]).slice(0, 60)
  await page.evaluate(({ ops }) => window.__test!.loadOps(ops), { ops: base })
  await waitForRest(page)
  await front(app)
  const measure = async (label: string, act: () => Promise<void>) => {
    await startProbe(page)
    await page.evaluate(() => window.__test!.perf.start())
    await act()
    await waitForRest(page)
    const probe = await stopProbe(page)
    const f = await page.evaluate(() => { const s = window.__test!.perf.samples().frame; window.__test!.perf.stop(); return s })
    const d = dist(f)
    console.log(label, JSON.stringify({ frameWork: d, frames: f.length, longtasks: probe.longtasks.map((x) => r2(x[1])), loafs: probe.loafs.map((x) => ({ ms: r2(x[1]), top: x[3] })) }))
    return { d, probe }
  }
  const results: Array<{ label: string; d: ReturnType<typeof dist>; probe: Probe }> = []
  // the Pen's editor (Task 4a): ⌘E grows the Pen into it (0.35 s), Esc tucks it away; three times
  results.push({ label: 'editor', ...(await measure('the Pen editor opening and closing', async () => {
    for (let i = 0; i < 3; i++) {
      await page.locator('#pen').click()
      await page.keyboard.press('Meta+e')
      await expect(page.locator('.penwrap .codebox')).toBeVisible()
      await page.waitForTimeout(600)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(600)
    }
  })) })
  // a program on this board: three pieces (the column at 320 px, their cards one line each)
  const t = Date.now()
  const pieces: Op[] = [
    { t, op: 'idea', id: 'u900', on: 'P', kind: 'attempt', text: 'def a(n):\n    return n + 1', fig: null },
    { t, op: 'idea', id: 'u901', on: 'P', kind: 'attempt', text: 'def b(n):\n    return a(n) * 2', fig: null },
    { t, op: 'idea', id: 'u902', on: 'P', kind: 'attempt', text: 'def c(n):\n    return b(a(n))', fig: null }
  ]
  await page.evaluate((ops) => window.__test!.apply(ops), pieces)
  await expect(page.locator('#column')).toBeVisible()
  await waitForRest(page)
  await page.waitForTimeout(500)
  // code typed in the Pen hands off: the column widens to half the screen (0.35 s), Esc narrows it back; three times
  results.push({ label: 'column', ...(await measure('the program column widening and narrowing', async () => {
    for (let i = 0; i < 3; i++) {
      await page.locator('#pen').click()
      // typed at a person's pace (one key per 60 ms): a burst of synthetic keys would pile several into one frame
      await page.keyboard.type('def d(n):', { delay: 60 })
      await expect(page.locator('#column .codebox')).toBeVisible()
      // a body: Esc on one line of new code would give it back to the Pen as words
      await page.keyboard.press('Enter')
      await page.keyboard.type('return n', { delay: 60 })
      await page.waitForTimeout(600)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(600)
      await expect(page.locator('#ctucked')).toBeVisible() // the draft is kept in the column
      await page.locator('#column .hd .close').click()
      await page.waitForTimeout(500)
      await page.locator('#rail .rn').first().click()
      await page.waitForTimeout(500)
    }
  })) })
  await close()
  for (const r of results) {
    expect.soft(r.d.p95, `${r.label}: p95 frame work`).toBeLessThanOrEqual(FRAME_BUDGET_MS)
    expect.soft(r.d.max, `${r.label}: the worst frame (no dropped frame at 60 Hz)`).toBeLessThanOrEqual(WORST_FRAME_MS)
    expect.soft(maxOf(r.probe.longtasks.map((x) => x[1])), `${r.label}: no long task`).toBeLessThanOrEqual(LONG_TASK_MS)
    expect.soft(r.probe.loafs.map((x) => x[1]), `${r.label}: no long animation frame`).toEqual([])
  }
  expect(errors).toEqual([])
})
