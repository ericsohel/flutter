import { test, expect } from '@playwright/test'
import { launchApp } from './support/launch'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

test('app launches with title, paper background and no console errors', async () => {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForLoadState('domcontentloaded')
  await page.reload()
  await page.waitForSelector('#root *')
  expect(await page.title()).toBe('Flutter')
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(bg).toBe('rgb(245, 241, 232)')
  expect(await page.evaluate(() => typeof (window as any).flutter)).toBe('object')
  // the app menu has no zoom roles, so ⌘0, ⌘+ and ⌘− reach the board
  const roles = await app.evaluate(({ Menu }) => {
    const out: string[] = []
    const walk = (m: Electron.Menu | null) => m?.items.forEach((i) => { if (i.role) out.push(i.role.toLowerCase()); walk(i.submenu ?? null) })
    walk(Menu.getApplicationMenu())
    return out
  })
  // Undo / Redo are routed items (the renderer picks the Pen's text or the board), not roles
  expect(roles).not.toContain('undo')
  expect(roles).toContain('copy')
  expect(roles).toContain('quit')
  const accels = await app.evaluate(({ Menu }) =>
    ['undo', 'redo'].map((id) => Menu.getApplicationMenu()?.getMenuItemById(id)?.accelerator ?? null))
  expect(accels).toEqual(['CmdOrCtrl+Z', 'Shift+CmdOrCtrl+Z'])
  expect(roles.filter((r) => /zoom/.test(r))).toEqual([])
  expect(errors).toEqual([])
  await close()
})

test('the window never leaves the app: a navigation, a window.open and a dropped file all leave the board in place', async () => {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForLoadState('domcontentloaded')
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await page.locator('#pen').click()
  await page.keyboard.type('Two sum: find two numbers that add up to a target')
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.problem')).toHaveCount(1)
  const url = page.url()
  // a page of the person's (as a dropped file would open) and a web page
  const dir = mkdtempSync(path.join(tmpdir(), 'flutter-drop-'))
  const file = path.join(dir, 'dropped.html')
  writeFileSync(file, '<!doctype html><title>dropped</title><h1>dropped</h1>')
  // a dropped file: the page cancels the drag and the drop, so Chromium never opens it
  const dropped = await page.evaluate(() => {
    const dt = new DataTransfer()
    dt.items.add(new File(['<h1>x</h1>'], 'problem.html', { type: 'text/html' }))
    const at = document.querySelector('#stage') ?? document.body
    const over = new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })
    const drop = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })
    at.dispatchEvent(over)
    at.dispatchEvent(drop)
    return { over: over.defaultPrevented, drop: drop.defaultPrevented }
  })
  expect(dropped).toEqual({ over: true, drop: true })
  // main refuses to navigate the window anywhere but the app (this is what a file drop asks for)
  await page.evaluate((u) => { location.href = u }, pathToFileURL(file).href)
  await page.evaluate(() => { location.href = 'https://example.com/' })
  const opened = await page.evaluate(() => window.open('https://example.com/') === null)
  expect(opened).toBe(true)
  await page.waitForTimeout(800)
  // read from main: Playwright keeps waiting for the navigation main cancelled, so the page's own view is asked there
  const after = await app.evaluate(async ({ BrowserWindow }) => {
    const wins = BrowserWindow.getAllWindows()
    const wc = wins[0].webContents
    return {
      windows: wins.length,
      url: wc.getURL(),
      ...(await wc.executeJavaScript(`({
        problems: document.querySelectorAll('.n.problem').length,
        text: document.querySelector('.n.problem .tx')?.textContent,
        title: document.title,
        pen: !!document.querySelector('.penwrap[data-ready="1"]'),
        bridge: typeof window.flutter?.store?.listBoards,
        deleteBoard: 'deleteBoard' in (window.flutter?.store ?? {})
      })`))
    }
  })
  expect(after).toEqual({
    windows: 1, url, problems: 1, text: 'Two sum: find two numbers that add up to a target', title: 'Flutter', pen: true,
    bridge: 'function',
    // the bridge offers no delete (no UI uses it)
    deleteBoard: false
  })
  expect(errors).toEqual([])
  await close()
  rmSync(dir, { recursive: true, force: true })
})
