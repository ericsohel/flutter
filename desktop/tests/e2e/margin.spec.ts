/**
 * Flutter's margin in the real app (Task 9), with the fake Brain's `margin` fixture (tests/fixtures/brain/margin.json):
 * a new problem, two ideas and a question, each answered by a note that streams in sentence by sentence; the earlier
 * notes; a click on a note (the camera glides to its card, left of the margin); a red pen on a code attempt; then
 * Claude unavailable: the offline status and a habits note.
 *
 * The walk is recorded (1440 × 900) with a caption naming each moment; MARGIN_CLIP=1 also converts it to
 * review/flutter-margin.mp4 and writes review/flutter-margin.txt (each moment's time in the clip).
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
const VIDEO_DIR = path.join(__dirname, '../../test-results/margin-video')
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

const waitForRest = async (page: Page) => {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 20000 })
}

test('Flutter\'s margin: streamed notes, earlier fold, a click pans to the card, red pen, offline', async () => {
  const clip = !!process.env.MARGIN_CLIP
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

  await moment('a new problem: the margin is empty, Flutter is listening')
  await page.click('#bNewBoard')
  await expect(page.locator('#notes')).toBeVisible()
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
  await page.waitForTimeout(2000)

  await moment('an idea: the problem\'s note retires to the earlier fold; a warmer note streams in')
  await write(page, 'One step: only one way. Two steps: 1+1 or 2, so two ways.')
  expect((await sentencesGrow(page, 'Warmer.', 3)).at(-1)).toBe(3)
  await expect(page.locator('#fnow .tone')).toHaveText('warmer')
  await expect(page.locator('#earlier')).toHaveText('1 earlier note')
  await page.waitForTimeout(1500)

  await moment('a second idea, and its note')
  await write(page, 'Three steps: 1+1+1, 1+2, 2+1, so three ways.')
  expect((await sentencesGrow(page, 'Warmer still.', 2)).at(-1)).toBe(2)
  await page.waitForTimeout(1500)

  await moment('a question, and its note')
  await write(page, 'What does the last move tell me?')
  expect((await sentencesGrow(page, 'Good question.', 3)).at(-1)).toBe(3)
  await expect(page.locator('#fnow .meta')).toContainText('about “What does the last move tell …”')
  await expect(page.locator('#earlier')).toHaveText('3 earlier notes')
  await page.waitForTimeout(2500)

  await moment('open the earlier notes')
  await page.click('#earlier')
  await expect(page.locator('#earlier')).toHaveText('hide earlier notes')
  await expect(page.locator('#fold .thought')).toHaveCount(3)
  await page.waitForTimeout(2000)

  await moment('click an earlier note: the camera glides to its card, left of the margin')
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
  await page.waitForTimeout(800)

  await moment('a code attempt: Flutter\'s red pen (red only means wrong)')
  await page.locator('#pen').click()
  await page.locator('#pen').fill('def ways(n):\n    if n <= 2:\n        return n\n    return ways(n - 1) + ways(n - 2) + 1')
  await page.waitForTimeout(600)
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('#fnow .thought.red')).toBeVisible({ timeout: 10000 })
  await expect(page.locator('#fnow .thought.red .tone')).toHaveText('red pen')
  await expect(page.locator('#fnow .thought.red')).toContainText('What does this line return?')
  await page.waitForTimeout(3500)

  await moment('Claude goes offline: the top bar says so once, and the local habits answer')
  await write(page, 'e.g. four steps = 5 ways')
  await expect(page.locator('#offline')).toHaveText('Flutter is offline · local rules', { timeout: 10000 })
  await expect(page.locator('#fnow .thought')).toContainText('A concrete case. What do you notice in it?')
  await expect(page.locator('#offline')).toHaveCount(1)
  await page.waitForTimeout(4000)

  expect(errors).toEqual([])
  const video = page.video()
  await close()

  if (clip && video && existsSync(FFMPEG)) {
    mkdirSync(REVIEW, { recursive: true })
    const webm = await video.path()
    const mp4 = path.join(REVIEW, 'flutter-margin.mp4')
    execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', webm, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-movflags', '+faststart', mp4])
    const lines = log.map((l) => `${l.n}. ${Math.floor(l.at / 60)}:${(l.at % 60).toFixed(0).padStart(2, '0')}  ${l.what}`)
    writeFileSync(path.join(REVIEW, 'flutter-margin.txt'), 'Flutter\'s margin (Task 9), 1440 × 900, the fake Brain\'s canned replies. Moments:\n' + lines.join('\n') + '\n')
    console.log(lines.join('\n'))
  }
})
