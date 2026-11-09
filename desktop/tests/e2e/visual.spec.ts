/**
 * The Visualizer and drawings in the real app (Task 7), with the fake Brain's `visual` fixture
 * (tests/fixtures/brain/visual.json): a new problem; an idea, which Flutter answers and the Visualizer then draws (the
 * picture shows in the margin under "The idea, as it stands"); then a "draw …" line, whose diagram card shows
 * `drawing…` until its figure lands.
 *
 * VISUAL_CLIP=1 records the walk (1440 × 900) with a caption naming each moment, converts it to
 * review/visualizer.mp4 and writes review/visualizer.txt (each moment's time in the clip).
 */
import { test, expect, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import { mkdirSync, existsSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

test.setTimeout(180000)

const W = 1440
const H = 900
const REVIEW = path.join(__dirname, '../../review')
const VIDEO_DIR = path.join(__dirname, '../../test-results/visual-video')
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

async function write(page: Page, text: string, delay: number): Promise<void> {
  await page.locator('#pen').click()
  await page.keyboard.type(text, { delay })
  await page.keyboard.press('Enter')
}

test('the Visualizer draws an idea in the margin; a "draw …" line gets its figure', async () => {
  const clip = !!process.env.VISUAL_CLIP
  if (clip) rmSync(VIDEO_DIR, { recursive: true, force: true })
  const { app, close } = await launchApp({ env: { FLUTTER_TEST_BRAIN: 'visual' }, ...(clip ? { recordVideo: { dir: VIDEO_DIR, size: { width: W, height: H } } } : {}) })
  const t0 = Date.now()
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  await app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [W, H])
  await page.waitForSelector('#root *')
  const typing = clip ? 22 : 4
  const log: Array<{ n: number; at: number; what: string }> = []
  let n = 0
  const moment = async (what: string) => {
    log.push({ n: ++n, at: (Date.now() - t0) / 1000, what })
    await caption(page, `${n}. ${what}`)
  }

  await moment('a new problem; Flutter answers in his margin')
  await page.click('#bNewBoard')
  await write(page, 'Find two numbers in [2, 7, 11, 15] that add up to the target 9.', typing)
  await expect(page.locator('#fnow .thought')).toContainText('Try it by hand on the list first.', { timeout: 15000 })
  await expect(page.locator('#picture')).toHaveCount(0)
  await page.waitForTimeout(1200)

  await moment('an idea: Flutter answers first; the Visualizer is still drawing it')
  await write(page, 'Each number needs a partner: the target minus it, so 2 needs 7', typing)
  await expect(page.locator('#fnow .thought')).toContainText('Does every number have exactly one such partner?', { timeout: 15000 })
  await expect(page.locator('#picture')).toHaveCount(0)

  await expect(page.locator('#picture')).toBeVisible({ timeout: 15000 })
  await moment('its picture appears under "The idea, as it stands" in the margin')
  await expect(page.locator('#picture .ph')).toContainText('The idea')
  await expect(page.locator('#picture .ph')).toContainText('as it stands')
  await expect(page.locator('#picture')).toHaveAttribute('data-id', 'u1')
  await expect(page.locator('#picture svg.ink rect')).toHaveCount(4)
  await expect(page.locator('#picture')).toContainText('Each number looks for the one that makes the target with it.')
  await page.waitForTimeout(3500)

  await moment('"draw …": the diagram card shows drawing… while it is drawn')
  await write(page, 'draw the target as one bar cut into 2 and 7', typing)
  const card = page.locator('.n[data-id="u2"]')
  await expect(card).toHaveClass(/drawing/)
  await expect(card.locator('svg.ink')).toHaveCount(0)
  await page.waitForTimeout(800)

  await expect(card).not.toHaveClass(/drawing/, { timeout: 15000 })
  await moment('the drawing lands: the diagram card gets its figure')
  await expect(card.locator('svg.ink rect')).toHaveCount(2)
  await expect(card).toContainText('The target as one bar, cut into a number and its partner.')
  // the idea's picture stays: the diagram draws on its own card, never in the margin
  await expect(page.locator('#picture')).toHaveAttribute('data-id', 'u1')
  await page.waitForTimeout(4500)

  expect(errors).toEqual([])
  const video = page.video()
  await close()

  if (clip && video && existsSync(FFMPEG)) {
    mkdirSync(REVIEW, { recursive: true })
    const webm = await video.path()
    const mp4 = path.join(REVIEW, 'visualizer.mp4')
    execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', webm, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-movflags', '+faststart', mp4])
    const lines = log.map((l) => `${l.n}. ${Math.floor(l.at / 60)}:${(l.at % 60).toFixed(0).padStart(2, '0')}  ${l.what}`)
    writeFileSync(path.join(REVIEW, 'visualizer.txt'), 'The Visualizer and drawings (Task 7), 1440 × 900, the fake Brain\'s canned replies. Moments:\n' + lines.join('\n') + '\n')
    console.log(lines.join('\n'))
  }
})
