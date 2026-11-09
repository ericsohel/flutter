/**
 * Settled text is crisp at any camera scale (Eric: "the code is a little blurry").
 *
 * The cards carry `will-change: transform` so the springs and the camera's glides stay on the compositor. That hint
 * also tells Chromium to keep a card's raster: once a card has been drawn at one scale, a zoom resamples the old
 * bitmap instead of drawing the text again (and a fractional position is resampled too). So a code card born at scale
 * 1 and seen at the readable 0.89 came out soft. The fix (BoardView.wantHints) takes the hint off each card while the
 * board rests, a few cards a frame, and puts it back the same way once something moves: Chromium then draws resting
 * text once at the final scale and place.
 *
 * The check: a settled card at a zoomed scale is pixel for pixel what Chromium draws with the hint forced off (a
 * fresh raster at that scale). Before the fix the two differ by a mean of ~2 levels (max ~110).
 *
 * CRISP_SHEET=1 also writes review/crisp-code.png: before (the hint kept at rest, as it was) and after, the same code
 * card settled at the default scale and zoomed, with a 4x crop of the first line under each.
 */
import { test, expect, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

test.setTimeout(120000)

const CODE = ['def two_sum(nums, target):', '', 'for i in range(len(nums)):', 'for j in range(i + 1, len(nums)):', 'if nums[i] + nums[j] == target:', 'return [i, j]', '<<<<print(two_sum([2, 7, 11, 15], 9))']

async function write(page: Page, text: string): Promise<void> {
  await page.locator('#pen').click()
  await page.keyboard.type(text)
  await page.keyboard.press('Enter')
}

const atRest = (page: Page) => page.waitForFunction(() => document.getElementById('stage')?.dataset.rest === '1')

/** a board with one placed two_sum card, settled */
async function codeBoard() {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setContentSize(1440, 900) })
  await page.waitForSelector('#root *')
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await write(page, 'Find two numbers in a list that add up to a target')
  await write(page, 'How do I find the pair?')
  await page.locator('#pen').click()
  await page.keyboard.type(CODE[0])
  await expect(page.locator('.codebox')).toBeVisible()
  for (let i = 1; i < CODE.length; i++) {
    let l = CODE[i]
    while (l.startsWith('<')) { await page.keyboard.press('Backspace'); l = l.slice(1) }
    await page.keyboard.type(l)
    if (i < CODE.length - 1) await page.keyboard.press('Enter')
  }
  await page.keyboard.press('Meta+Enter')
  await page.locator('#runp button.put').click({ timeout: 10000 })
  await expect(page.locator('.n.card.code')).toHaveCount(1, { timeout: 10000 })
  await atRest(page)
  await page.waitForTimeout(600)
  return { app, page, close }
}

/** a pinch by hand (a ctrl+wheel) by `factor`, then wait for the board to settle */
async function pinch(page: Page, factor: number): Promise<void> {
  await page.evaluate((dy) => {
    document.getElementById('stage')!.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, ctrlKey: true, clientX: 700, clientY: 400, bubbles: true, cancelable: true }))
  }, -Math.log(factor) * 100)
  await atRest(page)
  await page.waitForTimeout(600)
}

const shot = async (page: Page) => (await page.locator('.n.card.code').screenshot()).toString('base64')
/** where the code starts inside the card's screenshot (css px, so device px are twice) */
const preAt = (page: Page) => page.evaluate(() => {
  const n = document.querySelector('.n.card.code')!.getBoundingClientRect()
  const p = document.querySelector('.n.card.code pre')!.getBoundingClientRect()
  return { x: Math.round((p.left - n.left) * devicePixelRatio), y: Math.round((p.top - n.top) * devicePixelRatio) }
})

/** mean and max absolute difference (red channel) of two same-size PNGs */
function diff(page: Page, a: string, b: string): Promise<{ mean: number; max: number; same: boolean }> {
  return page.evaluate(async ([a, b]) => {
    const load = async (s: string) => {
      const i = new Image()
      i.src = 'data:image/png;base64,' + s
      await i.decode()
      const c = document.createElement('canvas')
      c.width = i.width
      c.height = i.height
      const x = c.getContext('2d')!
      x.drawImage(i, 0, 0)
      return x.getImageData(0, 0, c.width, c.height)
    }
    const A = await load(a)
    const B = await load(b)
    if (A.width !== B.width || A.height !== B.height) return { mean: 255, max: 255, same: false }
    let s = 0
    let m = 0
    for (let k = 0; k < A.data.length; k += 4) {
      const d = Math.abs(A.data[k] - B.data[k])
      s += d
      if (d > m) m = d
    }
    return { mean: s / (A.data.length / 4), max: m, same: true }
  }, [a, b])
}

test('a settled card is drawn afresh at the camera scale: no will-change hint at rest, back on for a glide', async () => {
  const { page, close } = await codeBoard()
  const hint = () => page.locator('.n.card.code').evaluate((n) => getComputedStyle(n).willChange)
  await expect.poll(hint).toBe('auto')
  // zoom out to the readable scale the camera uses for a fuller board (~0.89): the hint is on during the glide
  await page.evaluate(() => {
    document.getElementById('stage')!.dispatchEvent(new WheelEvent('wheel', { deltaY: 11.6, ctrlKey: true, clientX: 700, clientY: 400, bubbles: true, cancelable: true }))
  })
  await page.waitForFunction(() => document.getElementById('stage')?.dataset.rest === '0')
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.n.card.code')!).willChange === 'transform', null, { timeout: 2000 })
  await atRest(page)
  await page.waitForTimeout(600)
  expect(await hint()).toBe('auto')
  const s = Number(await page.locator('#stage').getAttribute('data-scale'))
  expect(s).toBeLessThan(0.95)
  expect(s).toBeGreaterThan(0.85)
  // what the app shows, against a fresh raster at this scale (the hint forced off)
  const shown = await shot(page)
  await page.addStyleTag({ content: '.n { will-change: auto !important; }' })
  await page.waitForTimeout(400)
  const fresh = await shot(page)
  const d = await diff(page, shown, fresh)
  expect(d.same).toBe(true)
  expect(d.mean).toBeLessThan(0.05)
  await close()
})

test('crisp-code review sheet', async () => {
  test.skip(!process.env.CRISP_SHEET, 'CRISP_SHEET=1 builds review/crisp-code.png')
  const rows: { title: string; before: string; after: string; at: { x: number; y: number } }[] = []
  for (const zoom of [1, 0.89]) {
    const r: Partial<{ before: string; after: string }> = {}
    for (const which of ['before', 'after'] as const) {
      const { page, close } = await codeBoard()
      // before: the hint kept on at rest, as the app was (the raster made at scale 1 is resampled)
      if (which === 'before') await page.addStyleTag({ content: '.n { will-change: transform !important; }' })
      if (zoom !== 1) await pinch(page, zoom)
      await page.waitForTimeout(400)
      r[which] = await shot(page)
      if (which === 'after') rows.push({ at: await preAt(page), title: 'camera scale ' + Number(await page.locator('#stage').getAttribute('data-scale')).toFixed(2), before: r.before!, after: r.after! })
      await close()
    }
  }
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  await page.waitForSelector('#root *')
  const png = await page.evaluate(async (rows) => {
    const load = async (s: string) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); return i }
    const imgs = await Promise.all(rows.map(async (r) => [await load(r.before), await load(r.after)] as const))
    const Z = 4
    const ZW = 150
    const ZH = 46
    const pad = 40
    const colW = Math.max(...imgs.flat().map((i) => i.width), ZW * Z)
    const W = pad * 3 + colW * 2
    let H = 120
    for (const [a] of imgs) H += 50 + a.height + 20 + ZH * Z + 50
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const x = c.getContext('2d')!
    x.fillStyle = '#f6f3ec'
    x.fillRect(0, 0, W, H)
    x.fillStyle = '#1b1916'
    x.font = '600 34px -apple-system, sans-serif'
    x.fillText('Code card text, settled: before and after', pad, 64)
    x.font = '24px -apple-system, sans-serif'
    x.fillStyle = '#5c574f'
    x.fillText('Device scale 2, quiet test mode. Under each card: the start of its first line at 4x, nearest neighbour.', pad, 100)
    let y = 120
    rows.forEach((r, k) => {
      x.fillStyle = '#1b1916'
      x.font = '600 26px -apple-system, sans-serif'
      x.fillText(r.title + ', before', pad, y + 36)
      x.fillText(r.title + ', after', pad * 2 + colW, y + 36)
      y += 50
      imgs[k].forEach((img, j) => {
        const cx = pad + j * (colW + pad)
        x.drawImage(img, cx, y)
        x.imageSmoothingEnabled = false
        x.drawImage(img, rows[k].at.x + 18, rows[k].at.y + 6, ZW, ZH, cx, y + img.height + 20, ZW * Z, ZH * Z)
        x.imageSmoothingEnabled = true
        x.strokeStyle = '#d8d2c6'
        x.strokeRect(cx + 0.5, y + img.height + 20.5, ZW * Z, ZH * Z)
      })
      y += imgs[k][0].height + 20 + ZH * Z + 50
    })
    return c.toDataURL('image/png').split(',')[1]
  }, rows)
  mkdirSync(path.join(__dirname, '../../review'), { recursive: true })
  writeFileSync(path.join(__dirname, '../../review/crisp-code.png'), Buffer.from(png, 'base64'))
  await close()
})
