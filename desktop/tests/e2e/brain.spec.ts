import { test, expect } from '@playwright/test'
import { readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { launchApp } from './support/launch'

// the test-mode Brain answers from tests/fixtures/brain/default.json: no test ever calls Claude
test('window.flutter.brain asks the test runner, streams, caches, logs and keeps models across a relaunch', async () => {
  const first = await launchApp()
  const profile = first.profile
  let page = await first.app.firstWindow()
  await page.waitForSelector('#root *')
  const got = await page.evaluate(async () => {
    const deltas: string[] = []
    const off = window.flutter.brain.onDelta((id, d) => { if (id === 'c1') deltas.push(d) })
    const status = await window.flutter.brain.status()
    const a = await window.flutter.brain.ask('c1', 'coach', 'a prompt', { board: 'b', step: 1, stream: true })
    const b = await window.flutter.brain.ask('c2', 'coach', 'a prompt', { board: 'b', step: 2 })
    const bad = await window.flutter.brain.ask('c3', 'nope' as never, 'x', { board: 'b', step: 1 }).then(() => 'resolved', (e) => String(e))
    off()
    return { status, a, b, deltas, bad, models: await window.flutter.brain.models() }
  })
  expect(got.status).toEqual({ available: true })
  expect(got.a).toMatchObject({ ok: true, text: '{"phase":null,"moves":[]}', cached: false })
  expect(got.deltas.join('')).toBe('{"phase":null,"moves":[]}')
  expect(got.b).toMatchObject({ ok: true, cached: true })
  expect(got.bad).toMatch(/invalid argument/)
  expect(got.models.coach).toBe('claude-sonnet-5-5')
  await page.evaluate(() => window.flutter.brain.setModel('coach', 'claude-opus-5-5'))
  // a cancelled call resolves cancelled
  const cancelled = await page.evaluate(async () => {
    const p = window.flutter.brain.ask('s1', 'shape', 'slow one', { board: 'b', step: 5 })
    window.flutter.brain.cancel({ board: 'b', step: 3 })
    return p
  })
  expect(cancelled).toEqual({ ok: false, code: 'cancelled' })
  await first.app.close()

  const rows = readFileSync(path.join(profile, 'logs', 'calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  expect(rows[0]).toMatchObject({ role: 'coach', model: 'claude-sonnet-5-5', ok: true, prompt: 'a prompt' })

  const again = await launchApp({ profile })
  page = await again.app.firstWindow()
  await page.waitForSelector('#root *')
  expect((await page.evaluate(() => window.flutter.brain.models())).coach).toBe('claude-opus-5-5')
  await again.close()
  rmSync(profile, { recursive: true, force: true })
})
