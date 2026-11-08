import { test, expect } from '@playwright/test'
import { launchApp } from './support/launch'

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
