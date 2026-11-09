/**
 * The camera after every change (Task 0): one scripted session walks every row of the transition table in the real
 * app. For each row it checks that the subject's card lies inside the visible area, that the camera made at most one
 * glide (one speed peak), and that it did not move at all on the rows that must not move. Then three replays of
 * Eric's frames: Climbing stairs mid-replay and after the code attempt (everything in view, centred), and the end of
 * Fermat (close up at a readable scale, the view full). Flutter's dock (Plan 3 Task 0: his note line just above the
 * Pen) is shown throughout: the visible area is the full width above it, and every row checks the subject is never
 * under the note line or the Pen.
 *
 * The walk is recorded (1440 × 900) with a caption naming each row; CAMERA_CLIP=1 also converts it to
 * test-results/camera-walk.mp4 and writes test-results/camera-walk.txt (each row's time in the clip).
 */
import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp, menuClick } from './support/launch'
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import type { Op } from '../../src/shared/types'
import { opSubject } from '../../src/renderer/model/subject'
import { replayOps } from '../../src/renderer/replay/player'

/** a replay's changes with a subject: at most one glide each */
const subjects = (ops: Op[]) => replayOps(ops).filter((o) => opSubject(o)).length

test.setTimeout(420000)

const fixture = (n: string): { title: string; ops: Op[] } =>
  JSON.parse(readFileSync(path.join(__dirname, '../fixtures', `${n}.json`), 'utf8'))

const W = 1440
const H = 900
const OUT = path.join(__dirname, '../../test-results')
const VIDEO_DIR = path.join(OUT, 'camera-walk-video')
const FFMPEG = path.join(__dirname, '../../../app/ad/node_modules/ffmpeg-static/ffmpeg')

type Sample = [number, number, number, number, number, number] // time (ms), x, y, s, window width, height

async function waitForRest(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 20000 })
}

/** sample the camera every frame until `stop` */
const watch = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __cam: Sample[]; __camOn: boolean }
    w.__cam = []
    w.__camOn = true
    const f = (now: number) => {
      const c = window.__test!.camera()
      w.__cam.push([now, c.x, c.y, c.s, innerWidth, innerHeight])
      if (w.__camOn) requestAnimationFrame(f)
    }
    // resolves with the first sample taken: what the row does next is measured from before it
    return new Promise<void>((r) => requestAnimationFrame((now) => { f(now); r() }))
  })
const stop = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __cam: Sample[]; __camOn: boolean }
    w.__camOn = false
    return w.__cam
  })

/** glides in a speed curve (smoothed over 3 frames for frame-time jitter): a start from rest, or a fresh rise to
 *  ≥ 80 % of the peak after the speed had fallen below half of it; a "glide" whose peak stays under `minPeak` is the
 *  sub-pixel snap that ends every glide (≤ 0.3 px, or 2e-4 in ln s, in one frame), not counted */
function glidesOf(v0: number[], rest: number, minPeak: number): number {
  // a cut is not a glide: a board switch replaces the camera (it jumps home in one frame, still before and after)
  const v = v0.map((x, i) => (x >= rest && (v0[i - 1] ?? 0) < rest && (v0[i + 1] ?? 0) < rest ? 0 : x))
  const sv = v.map((_, i) => (v[Math.max(0, i - 1)] + v[i] + v[Math.min(v.length - 1, i + 1)]) / 3)
  let glides = 0
  let peak = 0
  let dipped = false
  const end = () => { if (peak >= minPeak) glides++ }
  for (const x of sv) {
    if (x < rest) { end(); peak = 0; dipped = false; continue }
    if (peak === 0) { peak = x; continue }
    if (x < 0.5 * peak) dipped = true
    else if (dipped && x > 0.8 * peak) { end(); dipped = false; peak = x; continue }
    peak = Math.max(peak, x)
  }
  end()
  return glides
}

/**
 * How far the camera went (screen px, a zoom counted at the window's half-diagonal), and its glides: the camera's
 * two springs (the world point at the window centre, and the zoom) are each one glide per move, so the pan speed
 * (screen px/s) and the zoom speed (ln s per s) are counted apart, and the move's glides are the larger count.
 */
function analyse(s: Sample[]) {
  const R = Math.hypot(W, H) / 2
  let moved = 0
  const pan: number[] = []
  const zoom: number[] = []
  // the world point at the window centre (a resize keeps it there: the window's own change is not a glide)
  const cx = (k: Sample) => [(k[4] / 2 - k[1]) / k[3], (k[5] / 2 - k[2]) / k[3]]
  for (let i = 1; i < s.length; i++) {
    const dt = Math.max(1, s[i][0] - s[i - 1][0]) / 1000
    const [ax, ay] = cx(s[i - 1])
    const [bx, by] = cx(s[i])
    pan.push((Math.hypot(bx - ax, by - ay) * s[i][3]) / dt)
    zoom.push(Math.abs(Math.log(s[i][3] / s[i - 1][3])) / dt)
    moved = Math.max(moved, Math.hypot(s[i][1] - s[0][1], s[i][2] - s[0][2]) + Math.abs(Math.log(s[i][3] / s[0][3])) * R)
  }
  return { moved, glides: Math.max(glidesOf(pan, 15, 60), glidesOf(zoom, 0.01, 0.05)) }
}

/** the subject's card on screen, against the visible area */
async function subjectInView(page: Page): Promise<{ id: string | null; ok: boolean; box: string }> {
  return page.evaluate(() => {
    const c = window.__test!.camera()
    const a = c.area
    const el = c.subject ? document.querySelector(`.n[data-id="${c.subject}"]`) : null
    if (!el) return { id: c.subject, ok: false, box: 'none' }
    const r = el.getBoundingClientRect()
    // never under Flutter's note line or the Pen
    const line = document.getElementById('fline')?.getBoundingClientRect()
    const pen = document.querySelector('.pen')?.getBoundingClientRect()
    const clear = (!line || r.bottom <= line.top + 1) && (!pen || r.bottom <= pen.top + 1)
    const ok = clear && r.left >= a.x - 1 && r.top >= a.y - 1 && r.right <= a.x + a.w + 1 && r.bottom <= a.y + a.h + 1
    return { id: c.subject, ok, box: `${r.left.toFixed(0)},${r.top.toFixed(0)},${r.right.toFixed(0)},${r.bottom.toFixed(0)}` }
  })
}

/** every shown card's screen box, the visible area, and the camera's scale */
async function cards(page: Page) {
  return page.evaluate(() => {
    const c = window.__test!.camera()
    const boxes = [...document.querySelectorAll<HTMLElement>('.n')].map((e) => {
      const r = e.getBoundingClientRect()
      return { id: e.dataset.id!, x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }
    })
    return { boxes, area: c.area, s: c.s }
  })
}

/** cards cut by (or outside) the visible area */
function outside(b: Awaited<ReturnType<typeof cards>>): string[] {
  const a = b.area
  return b.boxes
    .filter((r) => r.x0 < a.x - 1 || r.y0 < a.y - 1 || r.x1 > a.x + a.w + 1 || r.y1 > a.y + a.h + 1)
    .map((r) => `${r.id} ${r.x0.toFixed(0)},${r.y0.toFixed(0)},${r.x1.toFixed(0)},${r.y1.toFixed(0)}`)
}

/** whether the board fits the visible area at its scale, with the camera's narrow 12 px margin: then it must be shown
 *  whole and centred there; a wider one runs on past an edge, its subject kept in view */
function fits(b: Awaited<ReturnType<typeof cards>>): boolean {
  const x0 = Math.min(...b.boxes.map((r) => r.x0)), x1 = Math.max(...b.boxes.map((r) => r.x1))
  const y0 = Math.min(...b.boxes.map((r) => r.y0)), y1 = Math.max(...b.boxes.map((r) => r.y1))
  return x1 - x0 <= b.area.w - 24 + 1 && y1 - y0 <= b.area.h - 24 + 1
}

/** how far the board's centre is from the visible area's centre (screen px) */
function offCentre(b: Awaited<ReturnType<typeof cards>>): [number, number] {
  const x0 = Math.min(...b.boxes.map((r) => r.x0)), x1 = Math.max(...b.boxes.map((r) => r.x1))
  const y0 = Math.min(...b.boxes.map((r) => r.y0)), y1 = Math.max(...b.boxes.map((r) => r.y1))
  const a = b.area
  return [(x0 + x1) / 2 - (a.x + a.w / 2), (y0 + y1) / 2 - (a.y + a.h / 2)]
}

/** Flutter's dock while a frame is checked: whether his note is on the line, whether the subject's card is clear of
 *  the note line and the Pen, and whether the visible area is the full width above the line */
const dockCheck = (page: Page) =>
  page.evaluate(() => {
    const c = window.__test!.camera()
    const line = document.getElementById('fline')!.getBoundingClientRect()
    const el = c.subject ? document.querySelector(`.n[data-id="${c.subject}"]`) : null
    const r = el?.getBoundingClientRect()
    return {
      notes: document.querySelectorAll('#fnow .thought').length,
      clear: !!r && r.bottom <= line.top + 1,
      full: c.area.x === 0 && c.area.w === innerWidth && c.area.y + c.area.h <= line.top + 0.5
    }
  })

const menu = (app: ElectronApplication, id: 'undo' | 'redo' | 'overview') =>
  app.evaluate(({ Menu }, id) => { Menu.getApplicationMenu()!.getMenuItemById(id)!.click() }, id)

async function write(page: Page, text: string): Promise<void> {
  await page.locator('#pen').click()
  await page.keyboard.type(text, { delay: 4 })
  await page.keyboard.press('Enter')
}

/** a two-finger scroll on the stage (synthetic: the real pointer's are kept out of the test) */
const wheel = (page: Page, dx: number, dy: number, pinch = false) =>
  page.evaluate(([dx, dy, pinch]) => {
    document.querySelector('#stage')!.dispatchEvent(
      new WheelEvent('wheel', { deltaX: dx, deltaY: dy, ctrlKey: pinch, clientX: 500, clientY: 400, bubbles: true, cancelable: true })
    )
  }, [dx, dy, pinch] as const)

const setContent = (app: ElectronApplication, w: number, h: number) =>
  app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [w, h])

/** the caption in the clip's corner (test-only: drawn by the test, not the app) */
const caption = (page: Page, text: string) =>
  page.evaluate((text) => {
    let el = document.getElementById('__caption')
    if (!el) {
      el = document.createElement('div')
      el.id = '__caption'
      el.style.cssText =
        'position:fixed;left:14px;bottom:14px;z-index:99;max-width:340px;padding:6px 10px;font:500 13px/1.35 -apple-system,sans-serif;' +
        'color:#fff;background:rgba(27,25,22,.82);border-radius:6px;pointer-events:none'
      document.body.appendChild(el)
    }
    el.textContent = text
  }, text)

test('the camera after every change: every row of the transition table, then Eric\'s three frames', async () => {
  rmSync(VIDEO_DIR, { recursive: true, force: true })
  // the Scribe's first two replies move the walk's first two lines (tests/fixtures/brain/camera.json)
  const { app, close } = await launchApp({ recordVideo: { dir: VIDEO_DIR, size: { width: W, height: H } }, env: { FLUTTER_TEST_BRAIN: 'camera' } })
  const t0 = Date.now()
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForLoadState('domcontentloaded')
  await page.waitForFunction(() => typeof window.__test?.loadOps === 'function')
  // the window opens under the person's real pointer: only the test's own wheel reaches the stage
  await page.evaluate(() => {
    for (const t of ['wheel', 'dblclick']) addEventListener(t, (e) => { if (e.isTrusted) e.stopImmediatePropagation() }, { capture: true })
  })
  await setContent(app, W, H)

  const log: Array<{ n: number; row: string; at: number; moved: number; glides: number; subject: string | null }> = []
  let n = 0
  /**
   * One row: caption it, sample the camera through `act` until everything rests (and a little longer, for a late
   * correction), then check the subject is in view, at most one glide, and no motion on a 'still' row.
   */
  async function row(name: string, expectMove: 'still' | 'glide' | 'any', act: () => Promise<void>, check = true) {
    n++
    await caption(page, `${n}. ${name}`)
    const at = (Date.now() - t0) / 1000
    await watch(page)
    await act()
    await waitForRest(page)
    await page.waitForTimeout(500)
    await waitForRest(page)
    const m = analyse(await stop(page))
    const sub = check ? await subjectInView(page) : { id: null, ok: true, box: '' }
    log.push({ n, row: name, at, moved: +m.moved.toFixed(1), glides: m.glides, subject: sub.id })
    console.log(`row ${n} ${name}: moved ${m.moved.toFixed(1)} px, ${m.glides} glide(s), subject ${sub.id} ${sub.ok ? 'in view' : 'OUT ' + sub.box}`)
    expect.soft(sub.ok, `row ${n} (${name}): the subject ${sub.id} is in view`).toBe(true)
    expect.soft(m.glides, `row ${n} (${name}): at most one glide`).toBeLessThanOrEqual(1)
    if (expectMove === 'still') expect.soft(m.moved, `row ${n} (${name}): no camera motion`).toBeLessThan(0.5)
    if (expectMove === 'glide') expect.soft(m.moved, `row ${n} (${name}): the camera glides`).toBeGreaterThan(0.5)
    await page.waitForTimeout(400) // a beat in the clip between rows
  }

  // two stored boards: a small one (run-2's opening) and run-8
  const small = fixture('run-2').ops.slice(0, 22)
  await page.evaluate((o) => window.__test!.loadOps(o), small)
  await page.evaluate((o) => window.__test!.loadOps(o), fixture('run-8').ops)
  await waitForRest(page)

  await row('open a board (from the board list): its newest card\'s group, the whole board if it fits', 'any', async () => {
    await menuClick(app, 'boards')
    await page.locator('button.board').filter({ hasText: 'n(n+1)/2' }).click()
    await page.waitForSelector('.penwrap[data-ready="1"]')
  })
  const opened = await cards(page)
  expect.soft(outside(opened), 'the small board is shown whole').toEqual([])

  await row('switch board: as open', 'any', async () => {
    await menuClick(app, 'boards')
    await page.locator('button.board').filter({ hasText: 'linked list' }).click()
    await page.waitForSelector('.penwrap[data-ready="1"]')
  })

  // the Scribe (Task 4): a line shows `tidying…` until his reply lands; his move is an agent change. The moved card
  // stays the subject: the camera glides once only if it left the view, and never breaks the person's hold
  const scribed = (id: string, text: string) => page.waitForFunction(([id, text]) => {
    const el = document.querySelector(`.n[data-id="${id}"]`)
    return !!el && !el.classList.contains('tidying') && (el.textContent ?? '').includes(text)
  }, [id, text] as const, { timeout: 20000 }).then(() => {})
  await page.locator('.n[data-id="P"]').click()
  let moved = ''
  await row('write a line the Scribe will place: the new card, tidying… under it', 'any', async () => {
    await write(page, 'reset one pointer to the beginning, then step both by one')
    await expect(page.locator('.n.tidying')).toHaveCount(1)
    moved = (await page.locator('.n.tidying').getAttribute('data-id'))!
  })
  expect.soft(await page.evaluate(() => window.__test!.camera().subject)).toBe(moved)
  await row('the Scribe moves it to the question it serves (an agent change): the moved card, one glide only if it left the view', 'any', () =>
    scribed(moved, 'Reset one pointer to the beginning, then step both by one.'))
  expect.soft(await page.evaluate(() => window.__test!.camera().subject), 'the moved card is still the subject').toBe(moved)
  await expect(page.locator('.n.tidying')).toHaveCount(0)
  await page.locator('.n[data-id="P"]').click()
  let held = ''
  await row('write another line the Scribe will place', 'any', async () => {
    await write(page, 'the distance to the entry equals the distance from the meeting spot')
    await expect(page.locator('.n.tidying')).toHaveCount(1)
    held = (await page.locator('.n.tidying').getAttribute('data-id'))!
  })
  await row('manual pan, while the Scribe reads the line', 'any', () => wheel(page, -200, -90), false)
  expect.soft(await page.evaluate(() => window.__test!.camera().hold)).toBe(true)
  const shapeTag = () => page.evaluate(() => document.querySelector('.n[data-id="u13"] .shp')?.textContent ?? '')
  const shapeBefore = await shapeTag()
  expect.soft(shapeBefore, 'the layout\'s own choice for u13 is not the Shape agent\'s').not.toContain('chain')
  await row('after a manual pan, the Scribe moves the card: no camera move', 'still', () =>
    scribed(held, 'The distance to the entry equals the distance from the meeting spot.'), false)
  expect.soft(await page.evaluate(() => window.__test!.camera().hold), 'the Scribe never breaks a hold').toBe(true)
  // the Shape agent (Task 5): 1200 ms after the Scribe's move it arranges the question's ideas (u13 now has four; here
  // its first ask is answered `chain`). That is a layout reshape: no camera move, and the person's hold stays
  await row('the Shape agent arranges the question the Scribe moved the card to (a layout reshape): no camera move, the hold stays', 'still', () =>
    page.waitForFunction(() => (document.querySelector('.n[data-id="u13"] .shp')?.textContent ?? '').includes('chain'), null, { timeout: 15000 }).then(() => {}), false)
  expect.soft(await page.evaluate(() => window.__test!.camera().hold), 'the Shape agent never breaks a hold').toBe(true)
  await row('recentre (⌘0) after the Scribe', 'any', () => page.keyboard.press('Meta+0'))

  // a drawing (Task 7): a "draw …" line is a diagram card showing `drawing…`; when its figure lands the card grows
  // (a change to the card, no new subject): no camera move while the card is in view
  await page.locator('.n[data-id="P"]').click()
  let drawn = ''
  await row('write "draw …": the diagram card, drawing… under it', 'any', async () => {
    await write(page, 'draw the list running from the head into the loop')
    await expect(page.locator('.n.drawing')).toHaveCount(1)
    drawn = (await page.locator('.n.drawing').getAttribute('data-id'))!
  })
  const drawnH = await page.locator(`.n[data-id="${drawn}"]`).evaluate((e) => e.getBoundingClientRect().height)
  // still while the grown card stays in view; one glide only when it grew past the visible area's edge (where the
  // card sits depends on the board's layout: Plan 3's code cards, with their ▶ run line, are taller)
  let drawCam: { x: number; y: number; s: number } | null = null
  await row('the drawing lands and the card grows (a change to the card): no move while it is in view, one glide only if it grew out of view', 'any', async () => {
    drawCam = await page.evaluate(() => { const c = window.__test!.camera(); return { x: c.x, y: c.y, s: c.s } })
    await page.waitForFunction((id) => {
      const el = document.querySelector(`.n[data-id="${id}"]`)
      return !!el && !el.classList.contains('drawing') && !!el.querySelector('svg.ink circle')
    }, drawn, { timeout: 15000 })
  })
  if (log.at(-1)!.moved > 0.5) {
    // the grown card, seen from where the camera stood when the drawing landed, was cut by the visible area
    const wasOut = await page.evaluate(([id, b]) => {
      const c = window.__test!.camera()
      const r = document.querySelector(`.n[data-id="${id}"]`)!.getBoundingClientRect()
      const at = (sx: number, sy: number) => [((sx - c.x) / c.s) * b.s + b.x, ((sy - c.y) / c.s) * b.s + b.y]
      const [x0, y0] = at(r.left, r.top)
      const [x1, y1] = at(r.right, r.bottom)
      const a = c.area
      return x0 < a.x - 1 || y0 < a.y - 1 || x1 > a.x + a.w + 1 || y1 > a.y + a.h + 1
    }, [drawn, drawCam!] as const)
    expect.soft(wasOut, 'the drawing\'s glide: the grown card had left the view').toBe(true)
  }
  expect.soft(await page.locator(`.n[data-id="${drawn}"]`).evaluate((e) => e.getBoundingClientRect().height), 'the figure made the card taller').toBeGreaterThan(drawnH + 20)
  expect.soft(await page.evaluate(() => window.__test!.camera().subject), 'the diagram card is still the subject').toBe(drawn)

  // a run (Plan 3 Task 1): ▶ run on a code card is the person's change to that card (subject: the card); `running…`
  // and then its output grow the card: no move while it is in view
  await page.locator('.n[data-id="P"]').click()
  let ran = ''
  const codeIds = () => page.locator('.n.card.code').evaluateAll((es) => es.map((e) => (e as HTMLElement).dataset.id!))
  const codeCards = await codeIds()
  await row('write a code attempt (⌘⇧↵ places it unrun)', 'any', async () => {
    await page.locator('#pen').click()
    await page.locator('#pen').fill('for k in range(3):\n    print(k * k)')
    await page.keyboard.press('Meta+Shift+Enter') // the editor places it unrun (Plan 3 Task 4a)
    await expect(page.locator('.n.card.code')).toHaveCount(codeCards.length + 1)
    ran = (await codeIds()).find((id) => !codeCards.includes(id))!
  })
  const ranH = await page.locator(`.n[data-id="${ran}"]`).evaluate((e) => e.getBoundingClientRect().height)
  await row('run the code card: running…, then its output grows the card (a change to the card): no move while it is in view', 'still', async () => {
    await page.locator(`.n[data-id="${ran}"] button.run`).click()
    await expect(page.locator(`.n[data-id="${ran}"] .out`)).toHaveText('0\n1\n4', { timeout: 10000 })
  })
  expect.soft(await page.locator(`.n[data-id="${ran}"]`).evaluate((e) => e.getBoundingClientRect().height), 'the output made the card taller').toBeGreaterThan(ranH + 20)
  expect.soft(await page.evaluate(() => window.__test!.camera().subject), 'the code card is the subject').toBe(ran)

  // the editor (Plan 3 Task 4a): opening it grows the Pen (the dock's keep-out), which never moves the camera by
  // itself; a code version is a new card where the old one was (the old one folds behind it): the subject, in view
  await row('open the editor on a code card (edit): the card stays clear above the grown editor (one glide if the editor would cover it)', 'any', async () => {
    await page.locator(`.n[data-id="${ran}"] button.edit`).click()
    await expect(page.locator('.codebox')).toBeVisible()
  })
  expect.soft(await page.evaluate(() => window.__test!.camera().subject), 'the edited card is the subject').toBe(ran)
  {
    // the edited card is fully visible, above the editor (its box against the Pen's top, on screen)
    const clear = await page.evaluate((id) => {
      const c = document.querySelector(`.n[data-id="${id}"]`)!.getBoundingClientRect()
      const top = document.querySelector('.penwrap')!.getBoundingClientRect().top
      return { bottom: Math.round(c.bottom), penTop: Math.round(top), top: Math.round(c.top) }
    }, ran)
    expect.soft(clear.bottom, 'the edited card ends above the editor').toBeLessThanOrEqual(clear.penTop)
    expect.soft(clear.top, 'the edited card is below the top bar').toBeGreaterThanOrEqual(48)
  }
  await row('a code version: a clean run, a new idea, and the old one folds behind it (a new card)', 'any', async () => {
    await page.keyboard.press('Meta+End')
    await page.keyboard.press('Enter')
    await page.keyboard.type('print(9)')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    // a clean edit asks once: a small fix or a new idea (Enter: the new idea, Plan 3 Task 4b)
    await expect(page.locator('#choice')).toBeVisible({ timeout: 10000 })
    await page.keyboard.press('Enter')
    await expect(page.locator(`.n[data-id="${ran}"]`)).toHaveCount(0, { timeout: 10000 })
  })
  expect.soft(await page.locator('.n.card.code button.vers').first().textContent(), 'the new version folds 1 earlier').toBe('1 earlier version')

  // write on the problem
  await page.locator('.n[data-id="P"]').click()
  await row('write an idea: the new card and its question group', 'any', () => write(page, 'For example a list 1 → 2 → 3 → 1 loops back after three steps'))
  const card = (await page.evaluate(() => window.__test!.camera().subject))!
  await row('write a question: the new card and its group', 'any', () => write(page, 'What does a slow and a fast pointer see inside a loop?'))
  const qid = await page.evaluate(() => window.__test!.camera().subject)
  await row('write an idea on the new question', 'any', () => write(page, 'The fast one gains one step per move, so it must land on the slow one'))
  await row('a claim closes and folds the question: the folded question', 'any', () =>
    write(page, 'claim: inside the loop the gap shrinks by one each move, so they meet'))
  expect.soft(await page.evaluate(() => window.__test!.camera().subject)).toBe(qid)
  await row('undo of a fold: the question that unfolded', 'any', () => menu(app, 'undo'))
  expect.soft(await page.evaluate(() => window.__test!.camera().subject)).toBe(qid)
  await row('redo: the subject the step had (the fold)', 'any', () => menu(app, 'redo'))
  expect.soft(await page.evaluate(() => window.__test!.camera().subject)).toBe(qid)

  await page.locator('.n[data-id="P"]').click()
  await row('write an idea on the problem', 'any', () => write(page, 'Floyd: two pointers, one twice as fast'))
  await row('undo of a step that added a card: the subject of the step before it', 'any', () => menu(app, 'undo'))
  expect.soft(await page.evaluate(() => window.__test!.camera().subject)).toBe(qid)

  // a text change and a move (of the first idea written), then their undo
  await row('a text change', 'any', async () => {
    await page.evaluate((id) => window.__test!.apply([{ t: Date.now(), op: 'text', id, text: 'A longer text now, so the card grows: '.repeat(4) }]), card)
  })
  await row('undo of a text change: the card that changed', 'any', () => menu(app, 'undo'))
  expect.soft(await page.evaluate(() => window.__test!.camera().subject)).toBe(card)
  await row('a move (the card goes to another question)', 'any', async () => {
    await page.evaluate(([id, to]) => window.__test!.apply([{ t: Date.now(), op: 'move', id, to }]), [card, qid!])
  })
  await row('undo of a move: the card that moved back', 'any', () => menu(app, 'undo'))
  expect.soft(await page.evaluate(() => window.__test!.camera().subject)).toBe(card)

  await row('the layout reshapes a cluster (no new card): no move while the subject is in view', 'still', async () => {
    await page.evaluate(() => window.__test!.apply([{ t: Date.now(), op: 'shape', q: 'P', shape: 'stack' }]))
  })

  // the person's hand
  await row('manual pan', 'any', async () => {
    await wheel(page, -260, -120)
  }, false)
  expect.soft(await page.evaluate(() => window.__test!.camera().hold)).toBe(true)
  await row('after a manual pan, an agent\'s change: no camera move', 'still', async () => {
    await page.evaluate(() => window.__test!.apply([{ t: Date.now(), op: 'think', at: 'P', text: 'Where does the fast pointer stand when the slow one enters the loop?' }]))
  }, false)
  await row('after a manual pan, a layout change: no camera move', 'still', async () => {
    await page.evaluate(() => window.__test!.apply([{ t: Date.now(), op: 'shape', q: 'P', shape: 'fan' }]))
  }, false)
  await row('manual zoom (a pinch)', 'any', async () => {
    await wheel(page, 0, 12, true)
  }, false)
  await row('after a manual zoom, an agent\'s change: no camera move', 'still', async () => {
    await page.evaluate(() => window.__test!.apply([{ t: Date.now(), op: 'think', at: 'P', text: 'And when the list has no loop at all?' }]))
  }, false)
  await row('manual pan far away', 'any', async () => {
    await wheel(page, 3000, 2000)
  }, false)
  await row('after a manual pan, the person writes a line that lands off-screen: one glide to it', 'glide', async () => {
    await page.locator('#pen').click()
    await page.keyboard.type('A counter: a list with no loop, the fast pointer just reaches the end', { delay: 4 })
    await page.keyboard.press('Enter')
  })
  expect.soft(await page.evaluate(() => window.__test!.camera().hold)).toBe(false)

  // Flutter's dock (Plan 3 Task 0): his note is an agent change (no move); opening the earlier notes never moves the
  // camera by itself; a click on a note glides to its card, above the dock, and holds there like a pan by hand;
  // recentre takes the camera back
  await row('Flutter\'s note lands on the line by the Pen (an agent change): no camera move', 'still', async () => {
    await page.evaluate((id) => window.__test!.apply([{ t: Date.now(), op: 'think', at: id, text: 'What does the fast pointer gain on each move?', tone: 'warmer' }]), card)
    await expect(page.locator('#fnow .thought')).toContainText('What does the fast pointer gain')
  })
  await row('open the earlier notes (they open upward from the line): no camera move', 'still', async () => {
    await page.click('#earlier')
    await expect(page.locator('#fold .thought').first()).toBeVisible()
  }, false)
  await row('close the earlier notes: no camera move', 'still', async () => {
    await page.click('#earlier')
    await expect(page.locator('#fold .thought')).toHaveCount(0)
  }, false)
  await row('click Flutter\'s note: one glide centres its card above the dock, and holds', 'any', async () => {
    await page.locator('#fnow .thought').click()
  }, false)
  const looked = await page.evaluate((id) => {
    const c = window.__test!.camera()
    const r = document.querySelector(`.n[data-id="${id}"]`)!.getBoundingClientRect()
    return { hold: c.hold, dx: r.left + r.width / 2 - (c.area.x + c.area.w / 2), dy: r.top + r.height / 2 - (c.area.y + c.area.h / 2) }
  }, card)
  expect.soft(looked.hold, 'a click on a note holds the camera').toBe(true)
  expect.soft(Math.abs(looked.dx) + Math.abs(looked.dy), 'the note\'s card centred above the dock').toBeLessThan(4)
  await row('recentre (⌘0): the camera takes over again', 'any', async () => {
    await page.keyboard.press('Meta+0')
  })
  expect.soft(await page.evaluate(() => window.__test!.camera().hold)).toBe(false)
  // a change made while the earlier notes are open: framed once, above the open fold (its settle and re-centre passes
  // use the same area, so nothing pulls the board back down under the fold)
  await page.click('#earlier')
  await expect(page.locator('#fold .thought').first()).toBeVisible()
  await page.waitForTimeout(300)
  await waitForRest(page)
  await row('write a line with the earlier notes open: one glide at most, the subject above the fold, no settle glide', 'any', () =>
    write(page, 'Count the steps the slow pointer takes before the loop begins'))
  const aboveFold = await page.evaluate(() => {
    const c = window.__test!.camera()
    const el = c.subject ? document.querySelector(`.n[data-id="${c.subject}"]`) : null
    const f = document.getElementById('fold')!.getBoundingClientRect()
    return !!el && f.height > 0 && el.getBoundingClientRect().bottom <= f.top + 1
  })
  expect.soft(aboveFold, 'a change with the fold open: the subject above the fold').toBe(true)
  await row('close the earlier notes after it: no camera move', 'still', async () => {
    await page.click('#earlier')
    await expect(page.locator('#fold .thought')).toHaveCount(0)
  }, false)

  // the window
  await row('window resize: the same subject, re-framed in one glide', 'any', () => setContent(app, 1180, 760))
  await row('window back to 1440 × 900', 'any', () => setContent(app, W, H))

  // overview: View › Overview (⌘\\) toggles it, the same item both ways
  const before = await page.evaluate(() => window.__test!.camera())
  await row('overview on (View › Overview, ⌘\\): the whole board', 'any', () => menu(app, 'overview'), false)
  expect.soft(await page.evaluate(() => window.__test!.camera().overview)).toBe(true)
  const over = await cards(page)
  expect.soft(outside(over), 'overview shows the whole board').toEqual([])
  await row('overview off (⌘\\ again): back to the exact previous view', 'any', () => menu(app, 'overview'))
  expect.soft(await page.evaluate(() => window.__test!.camera().overview)).toBe(false)
  const after = await page.evaluate(() => window.__test!.camera())
  expect.soft(Math.abs(after.x - before.x) + Math.abs(after.y - before.y)).toBeLessThan(1)
  expect.soft(Math.abs(after.s - before.s)).toBeLessThan(1e-3)

  // the program column (Plan 3 Task 4b): chrome on the left. Placing the piece that makes a program is a change (its
  // card the subject, framed clear of the column); widening, narrowing, closing to the rail and reopening move the
  // camera only when the subject would be covered, then in one glide
  const left = () => page.evaluate(() => window.__test!.camera().area.x)
  const colW = (w: number) => expect.poll(() => page.evaluate(() => Math.round(document.getElementById('column')?.getBoundingClientRect().width ?? 0)), { timeout: 4000 }).toBe(w)
  await page.locator('.n[data-id="P"]').click()
  await page.locator('#pen').fill('def step(node):\n    return node.next')
  await page.keyboard.press('Meta+Shift+Enter')
  await expect(page.locator('#column')).toHaveCount(0)
  await waitForRest(page)
  await row('the column appears: placing the piece that makes a program slides it in (its card the subject, clear of the column)', 'any', async () => {
    await page.locator('#pen').fill('def meet(head):\n    return step(step(head))')
    await expect(page.locator('#flag')).toBeVisible()
    await page.keyboard.press('Meta+Shift+Enter')
    await expect(page.locator('#column')).toBeVisible()
    await colW(320)
  })
  expect.soft(await left(), 'the column keeps out 320 px').toBe(320)
  await row('writing widens the column to half the screen (code typed in the Pen hands off): the subject framed in the right half, one glide', 'any', async () => {
    await page.locator('#pen').fill('def gap(a, b):')
    await expect(page.locator('#column .codebox')).toBeVisible()
    await colW(W / 2)
  })
  expect.soft(await left(), 'writing keeps out half the screen').toBe(W / 2)
  {
    // nothing framed is left under the column: the subject's group, as far as it fits, is right of it
    const r = await page.evaluate(() => {
      const c = window.__test!.camera()
      const el = document.querySelector(`.n[data-id="${c.subject}"]`)!.getBoundingClientRect()
      return { left: el.left, s: c.s }
    })
    expect.soft(r.left, 'writing: the subject in the right half').toBeGreaterThanOrEqual(W / 2)
    expect.soft(r.s, 'writing: a readable scale').toBeGreaterThanOrEqual(0.9 - 1e-6)
  }
  await row('writing ends (Esc): the column narrows back to 320 px: one glide back to the view from before', 'any', async () => {
    await page.keyboard.press('Escape')
    await colW(320)
  })
  await row('close the column to its rail: no camera move', 'still', async () => {
    await page.locator('#column .hd .close').click()
    await expect(page.locator('#rail')).toBeVisible()
    await colW(48)
  })
  expect.soft(await left(), 'the rail keeps out 48 px').toBe(48)
  await row('reopen it from the rail: 320 px, one glide only if the subject would be covered', 'any', async () => {
    await page.locator('#rail .rn').first().click()
    await colW(320)
  })

  // the call rule's overrides (app/living/trigger/trigger-rule.png rows 4 and 5): chrome too. "back to the board"
  // returns the code to cards (the column goes); "move code to the left" brings it back. One glide at most each way,
  // the subject in view and never under the column
  const clearOfColumn = () => page.evaluate(() => {
    const c = window.__test!.camera()
    const el = c.subject ? document.querySelector(`.n[data-id="${c.subject}"]`) : null
    const col = document.getElementById('column')?.getBoundingClientRect().right ?? 0
    return !!el && el.getBoundingClientRect().left >= col - 1
  })
  await row('back to the board (the column\'s header): the code returns to cards, the column goes; one glide at most', 'any', async () => {
    await page.locator('#toboard').click()
    await expect(page.locator('#column')).toHaveCount(0)
    await expect(page.locator('.n.card.code.line')).toHaveCount(0)
  })
  expect.soft(await left(), 'back to the board: nothing kept out on the left').toBe(0)
  await row('move code to the left (a code card, on hover): the column opens anyway; one glide at most, the subject clear of it', 'any', async () => {
    const card = page.locator('.n.card.code').last()
    await card.hover()
    await card.locator('button.toleft').click()
    await expect(page.locator('#column')).toBeVisible()
    await colW(320)
  })
  expect.soft(await left(), 'move code to the left: the column keeps out 320 px').toBe(320)
  expect.soft(await clearOfColumn(), 'move code to the left: the subject is never under the column').toBe(true)

  // a new problem, and undo back to an empty board
  await row('new problem: as open (an empty board)', 'any', async () => {
    await menuClick(app, 'new-problem')
    await page.waitForSelector('.penwrap[data-ready="1"]')
  }, false)
  await row('write the problem', 'any', () => write(page, 'Why does a ball thrown up take as long to rise as to fall?'))
  await row('a board with no code: no column, no rail, the full width (no camera move)', 'still', async () => {
    await expect(page.locator('#column')).toHaveCount(0)
  })
  expect.soft(await left(), 'a board with no code keeps nothing out on the left').toBe(0)
  await row('undo to an empty board: the Pen area, scale ≤ 1', 'any', () => menu(app, 'undo'), false)
  const home = await page.evaluate(() => {
    const c = window.__test!.camera()
    return { s: c.s, ox: c.x - (c.area.x + c.area.w / 2), oy: c.y - (c.area.y + c.area.h / 2) }
  })
  expect.soft(home.s).toBeLessThanOrEqual(1)
  expect.soft(Math.abs(home.ox) + Math.abs(home.oy)).toBeLessThan(1)

  // replay and demo: each played step's subject, one glide per step; Eric's frames
  const stairs = fixture('run-5')
  const dockFrames: Array<{ name: string; notes: number; clear: boolean; full: boolean; fits: boolean; out: string[]; off: [number, number] }> = []
  let at = 0
  let m = { moved: 0, glides: 0 }
  await test.step('climbing stairs mid-replay: problem and every card fully in view, framing centred', async () => {
    await caption(page, `${++n}. replay: Climbing stairs to "Group by first step?" (each step: its subject, one glide)`)
    at = (Date.now() - t0) / 1000
    await watch(page)
    await page.evaluate(([o, t]) => window.__test!.play(o as Op[], 4, t as string), [stairs.ops.slice(0, 30), stairs.title] as const)
    await waitForRest(page)
    await page.waitForTimeout(600)
    m = analyse(await stop(page))
    log.push({ n, row: 'replay to "Group by first step?"', at, moved: +m.moved.toFixed(1), glides: m.glides, subject: null })
    expect.soft(m.glides, 'replay: at most one glide per played step').toBeLessThanOrEqual(subjects(stairs.ops.slice(0, 30)))
    await expect(page.locator('#title')).toHaveText('Flutter · ' + stairs.title)
    const mid = await cards(page)
    dockFrames.push({ name: 'mid-replay', ...(await dockCheck(page)), fits: fits(mid), out: outside(mid), off: offCentre(mid) })
    console.log('climbing stairs mid-replay', JSON.stringify({ s: mid.s, out: outside(mid), off: offCentre(mid), glides: m.glides }))
    await caption(page, `${n}. climbing stairs mid-replay: problem and every card fully in view, framing centred`)
    expect.soft(fits(mid), 'climbing stairs mid-replay: the board fits above the dock').toBe(true)
    expect.soft(outside(mid), 'climbing stairs mid-replay: every card in view').toEqual([])
    for (const d of offCentre(mid)) expect.soft(Math.abs(d), 'climbing stairs mid-replay: centred').toBeLessThan(24)
    expect.soft(mid.s).toBeGreaterThanOrEqual(0.9 - 1e-6)
    mkdirSync(path.join(__dirname, '__screens__'), { recursive: true })
    await page.screenshot({ path: path.join(__dirname, '__screens__', 'camera-stairs-mid.png') })
    await page.waitForTimeout(1200)
  })

  await test.step('climbing stairs after the code attempt: the whole board in view, centred', async () => {
    await caption(page, `${++n}. replay: Climbing stairs to the code attempt (def ways(n)) and the answer`)
    at = (Date.now() - t0) / 1000
    await watch(page)
    await page.evaluate(([o, t]) => window.__test!.play(o as Op[], 4, t as string), [stairs.ops.slice(0, 47), stairs.title] as const)
    await waitForRest(page)
    await page.waitForTimeout(600)
    m = analyse(await stop(page))
    log.push({ n, row: 'replay to the code attempt', at, moved: +m.moved.toFixed(1), glides: m.glides, subject: null })
    expect.soft(m.glides, 'replay: at most one glide per played step').toBeLessThanOrEqual(subjects(stairs.ops.slice(0, 47)))
    const code = await cards(page)
    dockFrames.push({ name: 'after the code attempt', ...(await dockCheck(page)), fits: fits(code), out: outside(code), off: offCentre(code) })
    console.log('climbing stairs after the code attempt', JSON.stringify({ s: code.s, out: outside(code), off: offCentre(code), glides: m.glides }))
    await caption(page, `${n}. climbing stairs after the code attempt: the whole board in view, centred`)
    // with nothing on the right any more the board (Looking back, scale ≥ 0.75) has the full width: whole and centred
    expect.soft(fits(code), 'climbing stairs after the code attempt: the board fits above the dock').toBe(true)
    expect.soft(outside(code), 'climbing stairs after the code attempt: the whole board in view').toEqual([])
    expect.soft((await dockCheck(page)).clear, 'climbing stairs after the code attempt: the subject clear of the note line').toBe(true)
    expect.soft(code.s, 'climbing stairs after the code attempt: readable').toBeGreaterThanOrEqual(0.75 - 1e-6)
    for (const d of offCentre(code)) expect.soft(Math.abs(d), 'climbing stairs after the code attempt: centred').toBeLessThan(24)
    await page.screenshot({ path: path.join(__dirname, '__screens__', 'camera-stairs-code.png') })
    await page.waitForTimeout(1200)
  })

  await test.step('climbing stairs with the dock shown: the subject clear of the note line and the Pen, the board centred above them', async () => {
    expect.soft(dockFrames).toHaveLength(2)
    for (const f of dockFrames) {
      console.log('dock shown,', f.name, JSON.stringify(f))
      expect.soft(f.notes, `${f.name}: Flutter's note is on the line`).toBeGreaterThan(0)
      expect.soft(f.clear, `${f.name}: the subject is clear of the note line`).toBe(true)
      expect.soft(f.full, `${f.name}: the visible area is the full width above the note line`).toBe(true)
      expect.soft(f.fits, `${f.name}: the board fits`).toBe(true)
      expect.soft(f.out, `${f.name}: every card in view`).toEqual([])
      for (const d of f.off) expect.soft(Math.abs(d), `${f.name}: centred`).toBeLessThan(24)
    }
  })

  await test.step('open a recording (File › Open Recording…): a new board of one\'s own, each played step its subject, one glide per step', async () => {
    const rec = { title: 'Why is 1 + 2 + … + n = n(n+1)/2?', ops: fixture('run-2').ops.slice(0, 24) }
    const file = path.join(OUT, 'camera-recording.json')
    mkdirSync(OUT, { recursive: true })
    writeFileSync(file, JSON.stringify(rec))
    await caption(page, `${++n}. open a recording: played onto a new board, one glide per played step`)
    at = (Date.now() - t0) / 1000
    await page.evaluate(() => { window.__test!.demoSpeed = 4 })
    await app.evaluate((_e, f) => { process.env['FLUTTER_TEST_RECORDING_IN'] = f }, file)
    await watch(page)
    await app.evaluate(({ Menu }) => { Menu.getApplicationMenu()!.getMenuItemById('open-recording')!.click() })
    await expect(page.locator('#bPlay')).toBeVisible()
    await expect(page.locator('#bPlay')).toHaveCount(0, { timeout: 60000 })
    await waitForRest(page)
    await page.waitForTimeout(600)
    m = analyse(await stop(page))
    const sub = await subjectInView(page)
    log.push({ n, row: 'open a recording', at, moved: +m.moved.toFixed(1), glides: m.glides, subject: sub.id })
    expect.soft(m.glides, 'a recording: at most one glide per played step').toBeLessThanOrEqual(subjects(rec.ops))
    expect.soft(sub.ok, 'a recording: the last step\'s subject in view').toBe(true)
    expect.soft(outside(await cards(page)), 'a recording: the board in view').toEqual([])
    await page.evaluate(() => { window.__test!.demoSpeed = 1 })
  })

  await test.step('fermat end: stays close up at readable scale, the view full', async () => {
    const flt = fixture('flt')
    await caption(page, `${++n}. replay: the whole Fermat board`)
    at = (Date.now() - t0) / 1000
    await watch(page)
    await page.evaluate(([o, t]) => window.__test!.play(o as Op[], 12, t as string), [flt.ops, flt.title] as const)
    await waitForRest(page)
    await page.waitForTimeout(600)
    m = analyse(await stop(page))
    log.push({ n, row: 'replay: Fermat to the end', at, moved: +m.moved.toFixed(1), glides: m.glides, subject: await page.evaluate(() => window.__test!.camera().subject) })
    expect.soft(m.glides, 'replay: at most one glide per played step').toBeLessThanOrEqual(subjects(flt.ops))
    await caption(page, `${n}. fermat end: stays close up at readable scale, the view full`)
    const end = await cards(page)
    const sub = await subjectInView(page)
    console.log('fermat end', JSON.stringify({ s: end.s, subject: sub, cards: end.boxes.length, cut: outside(end).length }))
    expect.soft(end.s, 'fermat end: readable, close up').toBeGreaterThanOrEqual(0.9 - 1e-6)
    expect.soft(sub.ok, 'fermat end: the subject in view, not under the chrome').toBe(true)
    // the view is full: cards reach within 120 px of every edge of the visible area (most run off it)
    const a = end.area
    const near = (f: (r: (typeof end.boxes)[0]) => boolean) => end.boxes.some(f)
    expect.soft(near((r) => r.x0 < a.x + 120 && r.x1 > a.x), 'fermat end: cards at the left').toBe(true)
    expect.soft(near((r) => r.x1 > a.x + a.w - 120 && r.x0 < a.x + a.w), 'fermat end: cards at the right').toBe(true)
    expect.soft(near((r) => r.y0 < a.y + 120 && r.y1 > a.y), 'fermat end: cards at the top').toBe(true)
    expect.soft(near((r) => r.y1 > a.y + a.h - 120 && r.y0 < a.y + a.h), 'fermat end: cards at the bottom').toBe(true)
    await page.screenshot({ path: path.join(__dirname, '__screens__', 'camera-fermat-end.png') })
    await page.waitForTimeout(1500)
  })

  expect.soft(errors).toEqual([])
  const video = page.video()
  await close()

  // the clip and its row times
  mkdirSync(OUT, { recursive: true })
  const lines = log.map((l) => {
    const t = `${Math.floor(l.at / 60)}:${(l.at % 60).toFixed(1).padStart(4, '0')}`
    return `${String(l.n).padStart(2)}  ${t}  ${l.row}  (moved ${l.moved} px, ${l.glides} glide${l.glides === 1 ? '' : 's'}${l.subject ? ', subject ' + l.subject : ''})`
  })
  writeFileSync(path.join(OUT, 'camera-walk.txt'), lines.join('\n') + '\n')
  console.log(lines.join('\n'))
  if (process.env.CAMERA_CLIP && video && existsSync(FFMPEG)) {
    const webm = await video.path()
    execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', webm, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart',
      path.join(OUT, 'camera-walk.mp4')])
    console.log('clip:', path.join(OUT, 'camera-walk.mp4'), readdirSync(VIDEO_DIR))
  }
})

/**
 * Drawings are cards (Plan 3 Task 2): the camera rows for a picture card. The Visualizer's new picture card is a
 * subject, framed the usual way (an agent's change: never breaking a hold); its in-place update is a change to that
 * card: no move while it is in view, one glide only if it had left the view. The test brain's Visualizer
 * (tests/fixtures/brain/drawcards.json) answers the first three asks with the same picture growing, each late enough
 * that the line's own framing has settled first.
 */
test('the camera for drawing cards: a new picture card, and the same picture redrawn in place (in view; out of view)', async () => {
  const { app, close } = await launchApp({ env: { FLUTTER_TEST_BRAIN: 'drawcards' } })
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForLoadState('domcontentloaded')
  await page.waitForFunction(() => typeof window.__test?.loadOps === 'function')
  await page.evaluate(() => {
    for (const t of ['wheel', 'dblclick']) addEventListener(t, (e) => { if (e.isTrusted) e.stopImmediatePropagation() }, { capture: true })
  })
  await setContent(app, W, H)
  await page.evaluate((o) => window.__test!.loadOps(o), fixture('run-8').ops)
  await waitForRest(page)

  async function row(name: string, expectMove: 'still' | 'glide' | 'any', act: () => Promise<void>) {
    await watch(page)
    await act()
    await waitForRest(page)
    await page.waitForTimeout(500)
    await waitForRest(page)
    const m = analyse(await stop(page))
    const sub = await subjectInView(page)
    console.log(`drawing row ${name}: moved ${m.moved.toFixed(1)} px, ${m.glides} glide(s), subject ${sub.id} ${sub.ok ? 'in view' : 'OUT ' + sub.box}`)
    expect.soft(sub.ok, `${name}: the subject ${sub.id} is in view`).toBe(true)
    expect.soft(m.glides, `${name}: at most one glide`).toBeLessThanOrEqual(1)
    if (expectMove === 'still') expect.soft(m.moved, `${name}: no camera motion`).toBeLessThan(0.5)
    if (expectMove === 'glide') expect.soft(m.moved, `${name}: the camera glides`).toBeGreaterThan(0.5)
    return sub.id
  }
  const pictures = () => page.locator('.n.card.diagram').evaluateAll((es) => es.map((e) => (e as HTMLElement).dataset.id!))
  const stairs = (id: string) => page.locator(`.n[data-id="${id}"] svg.ink circle.dot`).count()
  /** the card's box against the visible area */
  const inView = (id: string) => page.evaluate((id) => {
    const a = window.__test!.camera().area
    const r = document.querySelector(`.n[data-id="${id}"]`)!.getBoundingClientRect()
    return r.left >= a.x - 1 && r.top >= a.y - 1 && r.right <= a.x + a.w + 1 && r.bottom <= a.y + a.h + 1
  }, id)

  const before = await pictures()
  await page.locator('.n[data-id="P"]').click()
  await row('write a line with a shape', 'any', () => write(page, 'the climbs for three steps are one one one, one then two, and two then one'))
  let pic = ''
  const subject = await row('the Visualizer proposes a picture card: the new card is the subject, framed the usual way', 'any', async () => {
    await expect.poll(async () => (await pictures()).length, { timeout: 8000 }).toBe(before.length + 1)
    pic = (await pictures()).find((id) => !before.includes(id))!
  })
  expect.soft(subject, 'the picture card is the subject').toBe(pic)
  expect.soft(pic).toMatch(/^v\d+$/)
  expect.soft(await stairs(pic)).toBe(3)
  mkdirSync(path.join(__dirname, '__screens__'), { recursive: true })
  await page.screenshot({ path: path.join(__dirname, '__screens__', 'drawing-card-new.png') })

  // the same picture again (same about), while its card is in view: redrawn in place, no camera move
  await row('write another line on the same picture', 'any', () => write(page, 'with four steps there are more climbs, each one again its own little staircase'))
  expect(await inView(pic), 'the picture card is in view before its update').toBe(true)
  const sub2 = await row('the same picture redrawn in place while in view: no camera move', 'still', async () => {
    await expect.poll(() => stairs(pic), { timeout: 8000 }).toBe(4)
  })
  expect.soft(sub2, 'the updated card is the subject').toBe(pic)
  expect.soft(await pictures(), 'no new card').toHaveLength(before.length + 1)
  await page.screenshot({ path: path.join(__dirname, '__screens__', 'drawing-card-update.png') })

  // a line on the question farthest from the picture card: the camera goes there, the picture card leaves the view;
  // its update then lands: one glide back to it
  const far = await page.evaluate((pic) => {
    const t = window.__test!.targets()
    const [px, py] = t[pic]
    const qs = [...document.querySelectorAll<HTMLElement>('.n.q:not(.closed)')].map((e) => e.dataset.id!).filter((id) => t[id])
    return qs.sort((a, b) => Math.hypot(t[b][0] - px, t[b][1] - py) - Math.hypot(t[a][0] - px, t[a][1] - py))[0]
  }, pic)
  // off-screen: picked as a click on it would (the Pen's target), without scrolling anything
  await page.locator(`.n[data-id="${far}"]`).evaluate((e) => (e as HTMLElement).click())
  await row('write a line far away (the picture card leaves the view)', 'any', () => write(page, 'and with five steps the staircases keep growing in the same way here'))
  expect(await inView(pic), 'the picture card left the view').toBe(false)
  const sub3 = await row('the same picture redrawn in place after it left the view: one glide to it', 'glide', async () => {
    await expect.poll(() => stairs(pic), { timeout: 8000 }).toBe(5)
  })
  expect.soft(sub3, 'the updated card is the subject').toBe(pic)
  expect.soft(errors).toEqual([])
  await close()
})
