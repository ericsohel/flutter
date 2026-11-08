import { test, expect, _electron as electron } from '@playwright/test'
import path from 'node:path'

test('app launches with title, paper background and no console errors', async () => {
  const app = await electron.launch({
    args: [path.join(__dirname, '../../out/main/index.js')],
    colorScheme: 'light'
  })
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
  expect(errors).toEqual([])
  await app.close()
})
