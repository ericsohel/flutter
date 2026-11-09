/**
 * A small review sheet (Plan 3 Task 7): the Pen's slim line with ↵ and ◇, light and dark, after the font stacks name
 * a system font for them (Lucida Grande on macOS) so the first key typed never searches every system font.
 *
 * Only with GLYPH_SHEET=1 (it is a picture, not a test): writes review/pen-glyphs.png.
 */
import { test, expect, type Page } from '@playwright/test'
import { launchApp, menuClick } from './support/launch'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

test.setTimeout(120000)
test.skip(!process.env.GLYPH_SHEET, 'GLYPH_SHEET=1 builds the review sheet')

const OUT = path.join(__dirname, '../../review/pen-glyphs.png')
const OPS = [
  { t: 1, op: 'problem', text: 'In how many ways can you climb n stairs, taking 1 or 2 at a time?' },
  { t: 2, op: 'question', id: 'u1', parent: 'P', text: 'What happens for small n?' },
  { t: 3, op: 'idea', id: 'u2', on: 'u1', kind: 'example', text: 'n = 3: 1+1+1, 1+2, 2+1, so three ways' }
]
const png = (b: Buffer) => 'data:image/png;base64,' + b.toString('base64')
const settle = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

async function shoot(page: Page): Promise<string> {
  await settle(page)
  const r = await page.evaluate(() => {
    const b = document.querySelector('.pen')!.getBoundingClientRect()
    return { x: b.left - 16, y: b.top - 16, width: b.width + 32, height: b.height + 32 }
  })
  return png(await page.screenshot({ clip: r }))
}

test('the Pen glyphs review sheet', async () => {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setContentSize(1100, 760) })
  await page.waitForSelector('#root *')
  await page.evaluate((ops) => window.__test!.loadOps(ops as never), OPS)
  await page.locator('.n[data-id="u1"]').click()
  await page.locator('#pen').click()
  await page.keyboard.type('For example n = 4 gives five ways')
  await expect(page.locator('#lands .ent')).toHaveText('Enter ↵')
  await page.waitForTimeout(1200)
  const light = await shoot(page)
  await menuClick(app, 'theme-dark')
  await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('dark')
  await page.locator('#pen').click()
  await page.waitForTimeout(1200)
  const dark = await shoot(page)
  await page.evaluate(([light, dark]) => {
    document.getElementById('root')!.style.display = 'none'
    document.documentElement.setAttribute('data-theme', 'light')
    const s = document.createElement('div')
    s.id = '__sheet'
    s.innerHTML = `<style>
      #__sheet{background:var(--paper);color:var(--ink);padding:30px 36px 34px;width:900px}
      #__sheet h1{font:500 24px var(--serif);margin:0 0 4px}#__sheet p{font:400 14px/1.5 var(--sans);color:var(--ink2);margin:0 0 18px}
      #__sheet figure{margin:0 0 16px}#__sheet img{display:block;max-width:100%;border:1px solid var(--rule);border-radius:4px}
      #__sheet figcaption{font:500 12px var(--sans);color:var(--ink3);margin-top:6px;text-transform:uppercase;letter-spacing:.08em}
    </style><h1>↵ and ◇ in the Pen's slim line</h1>
    <p>The bundled fonts have no ↵ or ◇. Each font stack now names Lucida Grande (then Apple Symbols) for them, so the first key typed no longer makes Chromium search every system font (~9 ms once per launch). The glyphs are Lucida Grande Regular, at true size.</p>
    <figure><img src="${light}"><figcaption>light</figcaption></figure><figure><img src="${dark}"><figcaption>dark</figcaption></figure>`
    document.body.appendChild(s)
  }, [light, dark] as const)
  await page.evaluate(() => document.fonts.ready)
  mkdirSync(path.dirname(OUT), { recursive: true })
  await page.locator('#__sheet').screenshot({ path: OUT })
  await close()
})
