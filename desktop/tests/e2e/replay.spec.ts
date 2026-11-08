import { test, expect, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import { derive } from '../../src/shared/derive'
import { replayOps } from '../../src/renderer/replay/player'
import twoSum from '../../resources/demos/two-sum.json'
import type { Op } from '../../src/shared/types'

test.setTimeout(120000)

async function launch(speed: number) {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForLoadState('domcontentloaded')
  await page.evaluate(() => {
    for (const t of ['wheel', 'dblclick']) addEventListener(t, (e) => e.stopImmediatePropagation(), { capture: true })
  })
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await page.evaluate((s) => { window.__test!.demoSpeed = s }, speed)
  return { app, page, errors, close }
}

async function waitForRest(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 15000 })
}

const rec = twoSum.ops as unknown as Op[]
const visible = (ops: Op[]) => [...derive(ops).nodes.values()].filter((n) => n.vis).length

test('Replay demo at speed 20 finishes with no console errors, on the same board as the recording derives to, unsaved', async () => {
  const { page, errors, close } = await launch(20)
  const before = await page.evaluate(() => window.flutter.store.listBoards().then((b) => b.length))
  await page.click('#bRe')
  await expect(page.locator('#bPlay')).toHaveText('Pause')
  await page.waitForSelector('#bPlay', { state: 'detached', timeout: 90000 })
  await waitForRest(page)
  await page.waitForFunction((n) => document.querySelectorAll('.n').length === n, visible(replayOps(rec)), { timeout: 5000 })
  expect(await page.locator('.n').count()).toBe(visible(replayOps(rec)))
  // a demo board is not saved: no new board in the store
  expect(await page.evaluate(() => window.flutter.store.listBoards().then((b) => b.length))).toBe(before)
  expect(errors).toEqual([])
  await close()
})

test('Undo works on a replayed board once it has finished (a step at a time)', async () => {
  const { app, page, close } = await launch(40)
  await page.click('#bRe')
  await page.waitForSelector('#bPlay', { state: 'detached', timeout: 90000 })
  await waitForRest(page)
  const n0 = await page.locator('.n').count()
  await app.evaluate(({ Menu }) => { Menu.getApplicationMenu()!.getMenuItemById('undo')!.click() })
  await waitForRest(page)
  await page.waitForFunction((n) => document.querySelectorAll('.n').length < n, n0, { timeout: 5000 })
  await close()
})

/** Motion of every card (its centre: the transform anchors the centre, so a resize moves nothing) over a slice of the demo. */
async function motion(speed: number, ops: number) {
  const { page, errors, close } = await launch(speed)
  await page.evaluate((n) => { window.__test!.demoOps = n }, ops)
  await page.evaluate(() => {
    const w = window as unknown as { __s: Record<string, Array<[number, number, number]>>; __stop: boolean }
    w.__s = {}
    w.__stop = false
    const frame = (now: number) => {
      for (const el of document.querySelectorAll<HTMLElement>('.n')) {
        const m = /translate3d\(([-\d.e]+)px,\s*([-\d.e]+)px/.exec(el.style.transform)
        if (m) (w.__s[el.dataset.id!] ??= []).push([now, +m[1], +m[2]])
      }
      if (!w.__stop) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  await page.click('#bRe')
  await page.waitForSelector('#bPlay', { state: 'detached', timeout: 110000 })
  await waitForRest(page)
  const { samples, retargets } = await page.evaluate(() => {
    const w = window as unknown as { __s: Record<string, Array<[number, number, number]>>; __stop: boolean }
    w.__stop = true
    return { samples: w.__s, retargets: window.__test!.retargets() }
  })
  await close()
  const OMEGA2 = 81
  const out = { cards: 0, glides: 0, maxDv: 0, over: [] as string[], reversals: [] as string[], extra: [] as string[], errors }
  for (const [id, s] of Object.entries(samples)) {
    out.cards++
    // velocity (px/ms) between frames, with the time of the later frame
    const v: Array<[number, number, number, number]> = []
    for (let i = 1; i < s.length; i++) {
      const dt = s[i][0] - s[i - 1][0]
      if (dt > 0) v.push([(s[i][1] - s[i - 1][1]) / dt, (s[i][2] - s[i - 1][2]) / dt, dt, s[i][0]])
    }
    let glides = 0
    let moving = false
    let prevSpeed = 0
    let peakSoFar = 0
    let falling = false
    for (let i = 0; i < v.length; i++) {
      const [vx, vy, dt] = v[i]
      const sp = Math.hypot(vx, vy)
      if (i > 0) {
        const [px, py] = v[i - 1]
        // no jump a spring cannot make: a frame changes the velocity by at most ω²·d·dt for a pull of d ≤ 700 px
        const dv = Math.hypot(vx - px, vy - py)
        out.maxDv = Math.max(out.maxDv, dv)
        if (dv > (OMEGA2 * 700 * dt) / 1e6 + 0.02) out.over.push(`${id} dv ${dv.toFixed(2)} px/ms in ${dt.toFixed(1)} ms at ${v[i][3].toFixed(0)}`)
        // no direction reversal: successive velocities that point opposite ways while the card is really moving
        if (px * vx + py * vy < 0 && Math.hypot(px, py) > 0.03 && sp > 0.03) out.reversals.push(`${id} (${px.toFixed(2)},${py.toFixed(2)}) -> (${vx.toFixed(2)},${vy.toFixed(2)}) at ${v[i][3].toFixed(0)}`)
      }
      // (the last frame of a glide snaps the final 0.3 px: a one-frame blip before rest is not a push)
      // a glide begins when a card at rest starts, or its speed rises again after it had begun to fall
      const snapNext = i + 1 >= v.length || Math.hypot(v[i + 1][0], v[i + 1][1]) <= 0.005
      if (sp > 0.005 && !moving) { if (!snapNext) glides++; moving = true; peakSoFar = sp; falling = false }
      else if (sp <= 0.005) { moving = false; peakSoFar = 0; falling = false }
      else {
        if (sp < prevSpeed) falling = true
        if (falling && !snapNext && sp > prevSpeed + 0.1 * peakSoFar) { glides++; falling = false; peakSoFar = sp }
        peakSoFar = Math.max(peakSoFar, sp)
      }
      prevSpeed = sp
    }
    out.glides += glides
    // a glide needs a cause: a card moved at most once per layout target it was given (plus the launch from its first place)
    if (glides > (retargets[id] ?? 0)) out.extra.push(`${id}: ${glides} glides, ${retargets[id] ?? 0} retargets`)
  }
  return out
}

test('during playback (speed 2, the first 26 ops) cards move smoothly: no jumps, no reversals, every glide has a retarget behind it', async () => {
  const m = await motion(2, 26)
  console.log('motion', JSON.stringify({ cards: m.cards, glides: m.glides, maxDv: +m.maxDv.toFixed(3), jumps: m.over.length, reversals: m.reversals.length }))
  expect(m.cards).toBeGreaterThan(3)
  expect(m.glides).toBeGreaterThan(3)
  expect(m.over).toEqual([])
  expect(m.reversals).toEqual([])
  expect(m.extra).toEqual([])
  expect(m.errors).toEqual([])
})

test('a card that changes size does not move: the centre stays put', async () => {
  const { page, close } = await launch(40)
  await page.click('#bRe')
  await page.waitForSelector('#bPlay', { state: 'detached', timeout: 90000 })
  await waitForRest(page)
  const hop = await page.evaluate(async () => {
    const el = document.querySelector<HTMLElement>('.n.q')!
    const centre = () => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }
    const before = centre()
    const tx = el.querySelector('.qt') as HTMLElement
    const note = document.createElement('i')
    note.textContent = ' and then a good deal more words that make the question wrap onto more lines than before '.repeat(2)
    tx.append(note)
    await new Promise((r) => requestAnimationFrame(r))
    const after = centre()
    return Math.hypot(after[0] - before[0], after[1] - before[1])
  })
  expect(hop).toBeLessThan(0.5)
  await close()
})

test('pressing Replay demo twice quickly: undo stays blocked while the second run plays, and the camera follows its cards', async () => {
  const { app, page, errors, close } = await launch(10)
  await page.click('#bRe')
  await page.waitForFunction(() => document.querySelectorAll('.n').length >= 3, null, { timeout: 30000 })
  await page.click('#bRe')
  await page.waitForTimeout(300) // the first run's abort has settled by now
  const count = () => page.locator('.n').count()
  const n0 = await count()
  await app.evaluate(({ Menu }) => { Menu.getApplicationMenu()!.getMenuItemById('undo')!.click() })
  await page.waitForTimeout(100)
  // nothing was undone: the board only grows while it plays
  expect(await count()).toBeGreaterThanOrEqual(n0)
  await page.waitForSelector('#bPlay', { state: 'detached', timeout: 90000 })
  await waitForRest(page)
  // the newest card of the second run is in view (the stage forgot the first run)
  const out = await page.evaluate(() => {
    const cards = [...document.querySelectorAll<HTMLElement>('.n')]
    const r = cards[cards.length - 1].getBoundingClientRect()
    return r.left >= 0 && r.top >= 64 && r.right <= innerWidth - (innerWidth > 760 ? 310 : 0) && r.bottom <= innerHeight - 140 ? 'in' : `out ${r.left},${r.top},${r.right},${r.bottom}`
  })
  expect(out).toBe('in')
  expect(errors).toEqual([])
  await close()
})

test('Pause stops new ops within 200 ms, Play goes on', async () => {
  const { page, close } = await launch(4)
  await page.click('#bRe')
  await page.waitForFunction(() => document.querySelectorAll('.n').length >= 2, null, { timeout: 30000 })
  await page.click('#bPlay')
  await expect(page.locator('#bPlay')).toHaveText('Play')
  await page.waitForTimeout(200)
  const frozen = await page.evaluate(() => document.querySelectorAll('.n').length + ':' + ((document.getElementById('pen') as HTMLTextAreaElement).value))
  await page.waitForTimeout(1500)
  expect(await page.evaluate(() => document.querySelectorAll('.n').length + ':' + ((document.getElementById('pen') as HTMLTextAreaElement).value))).toBe(frozen)
  await page.click('#bPlay')
  await expect(page.locator('#bPlay')).toHaveText('Pause')
  await page.waitForFunction((f) => document.querySelectorAll('.n').length + ':' + ((document.getElementById('pen') as HTMLTextAreaElement).value) !== f, frozen, { timeout: 10000 })
  await close()
})
