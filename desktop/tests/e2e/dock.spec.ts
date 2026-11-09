/**
 * Flutter by the Pen, the dock (Plan 3 Task 0), in the real app with the fake Brain's `margin` fixture
 * (tests/fixtures/brain/margin.json): a new problem, two ideas and a question, each answered by a note that streams in
 * sentence by sentence on the line just above the Pen; the earlier notes opening upward; a click on a note (the camera
 * glides to its card, above the dock); a red pen on a code attempt; Claude unavailable (the offline status and a habits
 * note); then a long note shown whole, a sketch thumbnail opened and closed, and a narrow window. After every note the
 * subject's card is clear of the note line and the Pen.
 *
 * The walk is recorded (1440 × 900) with a caption naming each moment when DOCK_CLIP=1, converted to
 * review/flutter-dock.mp4 with review/flutter-dock.txt (each moment's time in the clip).
 */
import { test, expect, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import { mkdirSync, existsSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

test.setTimeout(240000)

const W = 1440
const H = 900
const REVIEW = path.join(__dirname, '../../review')
const VIDEO_DIR = path.join(__dirname, '../../test-results/dock-video')
const FFMPEG = path.join(__dirname, '../../../app/ad/node_modules/ffmpeg-static/ffmpeg')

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

async function write(page: Page, text: string): Promise<void> {
  await page.locator('#pen').click()
  await page.keyboard.type(text, { delay: 18 })
  await page.keyboard.press('Enter')
}

/** the current note's sentences, sampled from when its first sentence (`first`) shows until it has `n` of them;
 *  returns the counts seen, in order */
async function sentencesGrow(page: Page, first: string, n: number): Promise<number[]> {
  await expect(page.locator('#fnow .thought .s').first()).toHaveText(first, { timeout: 15000 })
  const seen: number[] = []
  for (let i = 0; i < 120; i++) {
    const k = await page.locator('#fnow .thought .s').count()
    if (seen[seen.length - 1] !== k) seen.push(k)
    if (k >= n) break
    await page.waitForTimeout(100)
  }
  return seen
}

/** the dock sits just above the Pen, as wide; the subject's card (when there is one) is clear of the note line and
 *  the Pen (and of the open fold, which the camera frames above for a new change) */
const dockCheck = (page: Page) =>
  page.evaluate(() => {
    const dock = document.getElementById('dock')!.getBoundingClientRect()
    const line = document.getElementById('fline')!.getBoundingClientRect()
    const pen = document.querySelector('.pen')!.getBoundingClientRect()
    const c = window.__test!.camera()
    const el = c.subject ? document.querySelector(`.n[data-id="${c.subject}"]`) : null
    const r = el?.getBoundingClientRect()
    return {
      above: line.bottom <= pen.top + 0.5 && pen.top - line.bottom < 24,
      wide: Math.abs(dock.left - pen.left) <= 3 && Math.abs(dock.right - pen.right) <= 3,
      // within the visible area, which ends above the note line
      clear: !r || (r.bottom <= line.top + 0.5 && r.bottom <= c.area.y + c.area.h + 0.5),
      areaAboveLine: c.area.y + c.area.h <= line.top + 0.5,
      columns: document.querySelectorAll('#notes, #picture').length
    }
  })

const waitForRest = async (page: Page) => {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 20000 })
}

test('Flutter by the Pen: streamed notes on the line, earlier notes upward, a click pans to the card, red pen, offline, a long note, a sketch', async () => {
  const clip = !!process.env.DOCK_CLIP
  if (clip) rmSync(VIDEO_DIR, { recursive: true, force: true })
  const { app, close } = await launchApp({ env: { FLUTTER_TEST_BRAIN: 'margin' }, ...(clip ? { recordVideo: { dir: VIDEO_DIR, size: { width: W, height: H } } } : {}) })
  const t0 = Date.now()
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  await app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [W, H])
  await page.waitForSelector('#root *')
  const log: Array<{ n: number; at: number; what: string }> = []
  let n = 0
  const moment = async (what: string) => {
    log.push({ n: ++n, at: (Date.now() - t0) / 1000, what })
    await caption(page, `${n}. ${what}`)
  }

  const checkDock = async (what: string) => {
    await waitForRest(page)
    const d = await dockCheck(page)
    expect.soft(d, `${what}: the dock above the Pen, as wide, the subject clear of it, no margin column`).toEqual({ above: true, wide: true, clear: true, areaAboveLine: true, columns: 0 })
  }

  await moment('a new problem: the dock is empty, Flutter is listening')
  await page.click('#bNewBoard')
  await expect(page.locator('#dock')).toBeVisible()
  await expect(page.locator('#fl')).toBeVisible()
  await expect(page.locator('#fnow')).toContainText('He speaks when there is something worth saying.')
  await expect(page.locator('#fstate')).toHaveText('listening')
  await page.waitForTimeout(1500)

  await moment('the problem: Flutter thinks, then his note streams in sentence by sentence')
  await write(page, 'In how many ways can you climb a staircase of n steps, taking 1 or 2 steps at a time?')
  await expect(page.locator('#fstate')).toHaveText('thinking…')
  const grew = await sentencesGrow(page, 'What is the unknown here?', 3)
  expect(grew.filter((k) => k > 0)).toEqual([1, 2, 3])
  await expect(page.locator('#fnow .thought')).toContainText('What is the unknown here? Try the smallest staircase you can. How many ways for one step?')
  await expect(page.locator('#fstate')).toHaveText('now')
  await checkDock('the problem\'s note')
  await page.waitForTimeout(2000)

  await moment('an idea: the problem\'s note retires to the earlier fold; a warmer note streams in')
  await write(page, 'One step: only one way. Two steps: 1+1 or 2, so two ways.')
  expect((await sentencesGrow(page, 'Warmer.', 3)).at(-1)).toBe(3)
  await expect(page.locator('#fnow .tone')).toHaveText('warmer')
  await expect(page.locator('#earlier')).toHaveText('1 earlier note')
  await checkDock('an idea\'s note')
  await page.waitForTimeout(1500)

  await moment('a second idea, and its note')
  await write(page, 'Three steps: 1+1+1, 1+2, 2+1, so three ways.')
  expect((await sentencesGrow(page, 'Warmer still.', 2)).at(-1)).toBe(2)
  await page.waitForTimeout(1500)

  await moment('a question, and its note')
  await write(page, 'What does the last move tell me?')
  expect((await sentencesGrow(page, 'Good question.', 3)).at(-1)).toBe(3)
  await expect(page.locator('#fnow .thought')).toHaveAttribute('data-at', 'u3')
  await expect(page.locator('#earlier')).toHaveText('3 earlier notes')
  await checkDock('a question\'s note')
  await page.waitForTimeout(2500)

  await moment('open the earlier notes')
  await page.click('#earlier')
  await expect(page.locator('#earlier')).toHaveText('hide earlier notes')
  await expect(page.locator('#fold .thought')).toHaveCount(3)
  // opening upward: the newest earlier note sits nearest the line, each with its meta line
  await expect(page.locator('#fold .thought').last()).toHaveAttribute('data-at', 'u2')
  await expect(page.locator('#fold .thought .meta').first()).toContainText('just now')
  const fold = await page.evaluate(() => [document.getElementById('fold')!.getBoundingClientRect().bottom, document.getElementById('fline')!.getBoundingClientRect().top])
  expect(fold[0]).toBeLessThanOrEqual(fold[1])
  await page.waitForTimeout(2000)

  await moment('click an earlier note: the camera glides to its card, above the dock')
  await waitForRest(page)
  const before = await page.evaluate(() => window.__test!.camera())
  await page.locator('#fold .thought[data-at="u1"]').click()
  await page.waitForTimeout(300)
  await waitForRest(page)
  const after = await page.evaluate(() => {
    const c = window.__test!.camera()
    const r = document.querySelector('.n[data-id="u1"]')!.getBoundingClientRect()
    return { c, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }
  })
  expect(after.c.hold).toBe(true)
  expect(Math.abs(after.c.x - before.x) + Math.abs(after.c.y - before.y)).toBeGreaterThan(20)
  expect(Math.abs(after.cx - (after.c.area.x + after.c.area.w / 2))).toBeLessThan(4)
  expect(Math.abs(after.cy - (after.c.area.y + after.c.area.h / 2))).toBeLessThan(4)
  await page.waitForTimeout(2000)
  await page.click('#earlier')
  // the camera takes over again (⌘0), so the next notes frame their subjects
  await page.keyboard.press('Meta+0')
  await page.waitForTimeout(800)

  await moment('a code attempt: Flutter\'s red pen, a question (red only means wrong)')
  await page.locator('#pen').click()
  await page.locator('#pen').fill('def ways(n):\n    if n <= 2:\n        return n\n    return ways(n - 1) + ways(n - 2) + 1')
  await page.waitForTimeout(600)
  await page.keyboard.press('Meta+Shift+Enter') // the editor places it unrun (Plan 3 Task 4a)
  // Flutter's red pen is only a question (Eric: he never names the breaking case), and red only means wrong: with
  // none of the learner's own checks failing on the card it is a plain note, and nothing he picks is underlined
  await expect(page.locator('#fnow .thought')).toContainText('What does this line return?', { timeout: 10000 })
  await expect(page.locator('#fnow .thought')).not.toContainText('Try n = 3')
  await expect(page.locator('#fnow .thought.red')).toHaveCount(0)
  await expect(page.locator('.n.card.code pre span.redl')).toHaveCount(0)
  await checkDock('the red pen')
  await page.waitForTimeout(3500)

  await moment('Claude goes offline: the top bar says so once, and the local habits answer')
  await write(page, 'e.g. four steps = 5 ways')
  await expect(page.locator('#offline')).toHaveText('Flutter is offline · local rules', { timeout: 10000 })
  await expect(page.locator('#fnow .thought')).toContainText('A concrete case. What do you notice in it?')
  await expect(page.locator('#offline')).toHaveCount(1)
  await page.waitForTimeout(4000)

  await moment('a long note: two lines on the line, then it fades; a click shows it whole in the fold')
  const long = 'Look again at the four-step case and list every way by its last move, one by one, slowly. Which of those lists did you already make for three steps, and which for two?'
  await page.evaluate((text) => window.__test!.apply([{ t: Date.now(), op: 'think', at: 'u3', text, tone: 'hint' }]), long)
  await expect(page.locator('#fnow .thought')).toContainText('Look again at the four-step case')
  await expect(page.locator('#fnow .thought')).toHaveClass(/long/)
  const lineH = await page.locator('#fnow .thought').evaluate((e) => e.getBoundingClientRect().height)
  expect(lineH).toBeLessThanOrEqual(2 * 21 + 1)
  await page.locator('#fnow .thought').click()
  await expect(page.locator('#fold .thought.full')).toContainText('and which for two?')
  await page.waitForTimeout(1500)
  await page.locator('#fold .thought.full').click()
  await expect(page.locator('#fold .thought.full')).toHaveCount(0)

  await moment('a note with a sketch: a thumbnail where the butterfly sits; a click opens it, Esc closes it')
  const fig = { w: 160, h: 50, els: [{ t: 'rect', x: 4, y: 10, w: 30, h: 30 }, { t: 'rect', x: 44, y: 10, w: 30, h: 30 }, { t: 'line', x1: 84, y1: 25, x2: 150, y2: 25 }], caption: 'What was the last move?' }
  await page.evaluate((fig) => window.__test!.apply([{ t: Date.now(), op: 'think', at: 'u3', text: 'Which move ends each way?', tone: 'plain', fig } as never]), fig)
  await expect(page.locator('#thumb')).toBeVisible()
  await expect(page.locator('#fl')).toHaveCount(0)
  await expect(page.locator('#sketch')).toHaveCount(0)
  await waitForRest(page)
  await page.waitForTimeout(600)
  await waitForRest(page)
  const cam0 = await page.evaluate(() => window.__test!.camera())
  await page.locator('#thumb').click()
  await expect(page.locator('#sketch svg.ink')).toBeVisible()
  await expect(page.locator('#sketch')).toContainText('What was the last move?')
  await page.waitForTimeout(1500)
  // opening it never moves the camera by itself
  const cam1 = await page.evaluate(() => window.__test!.camera())
  expect(Math.abs(cam1.x - cam0.x) + Math.abs(cam1.y - cam0.y) + Math.abs(cam1.s - cam0.s)).toBeLessThan(0.5)
  await page.keyboard.press('Escape')
  await expect(page.locator('#sketch')).toHaveCount(0)
  await page.locator('#thumb').click()
  await expect(page.locator('#sketch')).toBeVisible()
  await page.locator('#thumb').click()
  await expect(page.locator('#sketch')).toHaveCount(0)

  await moment('a narrow window: the dock stays above the Pen; earlier notes open upward as a sheet')
  // the window's own minimum is 900 px wide: lowered here to reach the narrow layout (< 760 px)
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setMinimumSize(600, 500); w.setContentSize(700, 800) })
  await page.waitForFunction(() => innerWidth === 700)
  await page.waitForTimeout(300)
  await checkDock('a narrow window')
  await page.click('#earlier')
  await expect(page.locator('#fold .thought')).toHaveCount(6)
  const sheet = await page.evaluate(() => {
    const f = document.getElementById('fold')!.getBoundingClientRect()
    const l = document.getElementById('fline')!.getBoundingClientRect()
    return { h: f.height, max: innerHeight * 0.3, above: f.bottom <= l.top }
  })
  expect(sheet.h).toBeLessThanOrEqual(sheet.max + 1)
  expect(sheet.above).toBe(true)
  await page.click('#earlier')
  await page.waitForTimeout(1500)

  expect(errors).toEqual([])
  const video = page.video()
  await close()

  if (clip && video && existsSync(FFMPEG)) {
    mkdirSync(REVIEW, { recursive: true })
    const webm = await video.path()
    const mp4 = path.join(REVIEW, 'flutter-dock.mp4')
    execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', webm, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-movflags', '+faststart', mp4])
    const lines = log.map((l) => `${l.n}. ${Math.floor(l.at / 60)}:${(l.at % 60).toFixed(0).padStart(2, '0')}  ${l.what}`)
    writeFileSync(path.join(REVIEW, 'flutter-dock.txt'), 'Flutter by the Pen (Plan 3 Task 0), 1440 × 900, the fake Brain\'s canned replies. Moments:\n' + lines.join('\n') + '\n')
    console.log(lines.join('\n'))
  }
})
