/**
 * The packaged app (Plan 3 Task 8): dist/mac-arm64/Flutter.app, built by `npm run dist`, run quietly (FLUTTER_TEST=1:
 * a throwaway profile, never frontmost, off every display) and with the bare PATH a Finder launch gets (/usr/bin:/bin):
 *  - the Two Sum demo plays to its end from the packaged files;
 *  - a board saves and reopens from the profile after a quit;
 *  - the fonts are the bundled files (loaded, from file:, no network);
 *  - the Runner finds python3 and runs a code card;
 *  - the Brain reports itself available (the fake runner: no Claude call is made).
 * Run it with `npm run dist && npm run e2e:packaged`.
 */
import { _electron as electron, test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { derive } from '../../src/shared/derive'
import { replayOps } from '../../src/renderer/replay/player'
import twoSum from '../../resources/demos/two-sum.json'
import type { Op } from '../../src/shared/types'

test.setTimeout(120000)

const APP = path.join(__dirname, '../../dist/mac-arm64/Flutter.app/Contents/MacOS/Flutter')
const FIXTURES = path.join(__dirname, '../fixtures/brain')

async function open(profile: string, brain = 'default') {
  const app: ElectronApplication = await electron.launch({
    executablePath: APP,
    env: {
      // a Finder launch: launchd's bare PATH, nothing of the shell's
      HOME: process.env.HOME ?? '', USER: process.env.USER ?? '', PATH: '/usr/bin:/bin',
      FLUTTER_TEST: '1', FLUTTER_TEST_PROFILE: profile, FLUTTER_LIVE: '0', FLUTTER_TEST_BRAIN: brain, FLUTTER_TEST_BRAIN_DIR: FIXTURES
    },
    colorScheme: 'light'
  })
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForLoadState('domcontentloaded')
  await page.waitForSelector('#root *')
  // the window sits under the person's real pointer: their trackpad must not pan the board mid-test
  await page.evaluate(() => { for (const t of ['wheel', 'dblclick']) addEventListener(t, (e) => e.stopImmediatePropagation(), { capture: true }) })
  return { app, page, errors }
}

const waitForRest = async (page: Page) => {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 15000 })
}

test.describe('packaged Flutter.app', () => {
  test.skip(!existsSync(APP), 'run `npm run dist` first')
  let profile: string
  test.beforeEach(() => { profile = mkdtempSync(path.join(tmpdir(), 'flutter-packaged-')) })
  test.afterEach(() => { rmSync(profile, { recursive: true, force: true }) })

  test('the Two Sum demo plays to its end; the Brain is available; the fonts are the bundled files', async () => {
    const { app, page, errors } = await open(profile)
    // the Brain (the fake runner in test mode)
    expect(await page.evaluate(() => window.flutter.brain.status())).toEqual({ available: true })
    // fonts: every bundled face loads from the app's own files, and nothing came from the network
    await page.evaluate(() => document.fonts.ready)
    const fonts = await page.evaluate(async () => {
      const faces = ['400 16px Newsreader', 'italic 400 16px Newsreader', '500 16px Newsreader', '400 16px "Instrument Sans"', '600 16px "Instrument Sans"', '400 16px "JetBrains Mono"']
      await Promise.all(faces.map((f) => document.fonts.load(f, 'Aa')))
      return {
        ok: faces.map((f) => document.fonts.check(f, 'Aa')),
        loaded: [...document.fonts].filter((f) => f.status === 'loaded').length,
        // every @font-face source, as the page resolves it
        urls: [...document.styleSheets].flatMap((sh) => [...sh.cssRules]).filter((r) => r instanceof CSSFontFaceRule)
          .flatMap((r) => [...r.cssText.matchAll(/url\("?([^")]+)"?\)/g)].map((m) => new URL(m[1], document.baseURI).href))
      }
    })
    expect(fonts.ok.every(Boolean)).toBe(true)
    expect(fonts.loaded).toBeGreaterThanOrEqual(6)
    expect(fonts.urls.length).toBeGreaterThan(0)
    expect(fonts.urls.every((u) => u.startsWith('file://'))).toBe(true)

    // the demo
    await page.click('#bNewBoard')
    await page.waitForSelector('.penwrap[data-ready="1"]')
    await page.evaluate(() => { window.__test!.demoSpeed = 20 })
    await app.evaluate(({ Menu }) => { Menu.getApplicationMenu()!.getMenuItemById('open-demo')!.click() })
    await expect(page.locator('#bPlay')).toHaveText('Pause')
    await page.waitForSelector('#bPlay', { timeout: 20000 }) // started (the menu reaches the page over IPC)
    await page.waitForSelector('#bPlay', { state: 'detached', timeout: 90000 })
    await waitForRest(page)
    const want = [...derive(replayOps(twoSum.ops as unknown as Op[])).nodes.values()].filter((n) => n.vis).length
    await page.waitForFunction((n) => document.querySelectorAll('.n').length === n, want, { timeout: 5000 })
    expect((twoSum.ops as unknown as Op[]).filter((o) => o.op === 'idea' || o.op === 'question').length).toBeGreaterThan(15)
    expect(want).toBeGreaterThan(3)
    expect(errors).toEqual([])
    await app.close()
  })

  test('a board saves and reopens after a quit', async () => {
    const first = await open(profile)
    await first.page.click('#bNewBoard')
    await first.page.waitForSelector('.penwrap[data-ready="1"]')
    await first.page.locator('#pen').click()
    await first.page.keyboard.type('Two sum: find two numbers that add up to a target')
    await first.page.keyboard.press('Enter')
    await expect(first.page.locator('.n.problem')).toHaveCount(1)
    await first.page.keyboard.type('try every pair')
    await first.page.keyboard.press('Enter')
    await expect(first.page.locator('.n.card')).toHaveCount(1)
    await waitForRest(first.page)
    expect(first.errors).toEqual([])
    await first.app.close()

    const second = await open(profile)
    const item = second.page.locator('#boards .board')
    await expect(item).toHaveCount(1)
    await expect(item.locator('.bt')).toHaveText('Two sum: find two numbers that add up to a target')
    await item.click()
    await expect(second.page.locator('.n.problem')).toHaveCount(1)
    await expect(second.page.locator('.n.card')).toHaveCount(1)
    expect(second.errors).toEqual([])
    await second.app.close()
  })

  test('the Runner finds python3 under a Finder-bare PATH and runs a code card', async () => {
    const { app, page, errors } = await open(profile, 'run')
    await page.click('#bNewBoard')
    await page.locator('#pen').click()
    await page.keyboard.type('Print the first few square numbers.')
    await page.keyboard.press('Enter')
    await page.locator('#pen').click()
    await page.locator('#pen').fill('for k in range(3):\n    print(k * k)')
    await page.keyboard.press('Meta+Shift+Enter')
    const card = page.locator('.n.card.code').last()
    await expect(card).toHaveCount(1)
    await card.locator('button.run').click()
    await expect(card.locator('.out')).toHaveText('0\n1\n4', { timeout: 20000 })
    await expect(card.locator('.out')).not.toHaveClass(/err/)
    // and JavaScript, which runs in the packaged utility process (out/main/runjs.js and its chunks, inside app.asar)
    await page.locator('#pen').click()
    await page.locator('#pen').fill('const xs = [3, 1, 2]\nconsole.log(xs.sort(), { n: xs.length })')
    await page.keyboard.press('Meta+Shift+Enter')
    await expect(page.locator('.n.card.code')).toHaveCount(2)
    const js = page.locator('.n.card.code').last()
    await js.locator('button.run').click()
    await expect(js.locator('.out')).toHaveText('[1,2,3] {"n":3}', { timeout: 20000 })
    expect(errors).toEqual([])
    await app.close()
  })
})
