import { test, expect, type Page } from '@playwright/test'
import { launchApp, menuClick } from './support/launch'
import { readFileSync } from 'node:fs'
import path from 'node:path'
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
  // the board list comes first: start a new problem
  await page.click('#bNewBoard')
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
  const { app, page, errors, close } = await launch(20)
  const before = await page.evaluate(() => window.flutter.store.listBoards().then((b) => b.length))
  // every card that gets drawn at any time during the replay
  await page.evaluate(() => {
    const seen = new Set<string>()
    ;(window as unknown as { __seen: Set<string> }).__seen = seen
    new MutationObserver((ms) => {
      for (const m of ms) for (const n of m.addedNodes) if (n instanceof HTMLElement && n.dataset.id) seen.add(n.dataset.id)
    }).observe(document.getElementById('world')!, { childList: true })
  })
  await menuClick(app, 'open-demo')
  await expect(page.locator('#bPlay')).toHaveText('Pause')
  await page.waitForSelector('#bPlay', { timeout: 20000 }) // started (the menu reaches the page over IPC)
  await page.waitForSelector('#bPlay', { state: 'detached', timeout: 90000 })
  await waitForRest(page)
  await page.waitForFunction((n) => document.querySelectorAll('.n').length === n, visible(replayOps(rec)), { timeout: 5000 })
  expect(await page.locator('.n').count()).toBe(visible(replayOps(rec)))
  // every typed card was rendered before a later op (a close) could fold it away
  const seen = await page.evaluate(() => [...(window as unknown as { __seen: Set<string> }).__seen])
  const typed = rec.flatMap((o) => (o.op === 'idea' || o.op === 'question' ? [o.id] : []))
  expect(typed.length).toBeGreaterThan(15)
  expect(typed.filter((id) => !seen.includes(id))).toEqual([])
  // a demo board is not saved: no new board in the store
  expect(await page.evaluate(() => window.flutter.store.listBoards().then((b) => b.length))).toBe(before)
  expect(errors).toEqual([])
  await close()
})

test('Undo works on a replayed board once it has finished (a step at a time)', async () => {
  const { app, page, close } = await launch(40)
  await menuClick(app, 'open-demo')
  await page.waitForSelector('#bPlay', { timeout: 20000 }) // started (the menu reaches the page over IPC)
  await page.waitForSelector('#bPlay', { state: 'detached', timeout: 90000 })
  await waitForRest(page)
  const n0 = await page.locator('.n').count()
  await app.evaluate(({ Menu }) => { Menu.getApplicationMenu()!.getMenuItemById('undo')!.click() })
  await waitForRest(page)
  await page.waitForFunction((n) => document.querySelectorAll('.n').length < n, n0, { timeout: 5000 })
  await close()
})

type Sample = [number, number, number, number, number] // frame time (ms), centre x, y, target x, y

/** Motion of every card (its centre: the transform anchors the centre, so a resize moves nothing) while the demo plays. */
async function motion(speed: number, ops?: number) {
  const { app, page, errors, close } = await launch(speed)
  if (ops) await page.evaluate((n) => { window.__test!.demoOps = n }, ops)
  await page.evaluate(() => {
    const w = window as unknown as { __s: Record<string, Sample[]>; __stop: boolean }
    w.__s = {}
    w.__stop = false
    const frame = (now: number) => {
      const target = window.__test!.targets()
      for (const el of document.querySelectorAll<HTMLElement>('.n')) {
        const m = /translate3d\(([-\d.e]+)px,\s*([-\d.e]+)px/.exec(el.style.transform)
        const t = target[el.dataset.id!]
        if (m && t) (w.__s[el.dataset.id!] ??= []).push([now, +m[1], +m[2], t[0], t[1]])
      }
      if (!w.__stop) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  await menuClick(app, 'open-demo')
  // the menu's command reaches the page over IPC: wait for the demo to start before waiting for its end
  await page.waitForSelector('#bPlay', { timeout: 20000 })
  await page.waitForSelector('#bPlay', { state: 'detached', timeout: 140000 })
  await waitForRest(page)
  const { samples, retargets } = await page.evaluate(() => {
    const w = window as unknown as { __s: Record<string, Sample[]>; __stop: boolean }
    w.__stop = true
    return { samples: w.__s, retargets: window.__test!.retargets() }
  })
  await close()
  return { ...analyse(samples, retargets), errors }
}

const OMEGA = 9
/** below this a glide is a nudge of under ~15 px, or the 0.3 px snap that ends every glide: not counted */
const GLIDE_MIN = 0.05

function analyse(samples: Record<string, Sample[]>, retargets: Record<string, number>) {
  const out = { cards: 0, glides: 0, maxDv: 0, over: [] as string[], reversals: [] as string[], extra: [] as string[] }
  for (const [id, s] of Object.entries(samples)) {
    out.cards++
    // velocity (px/ms) between frames, the time of the later frame, and how far the card was from its target
    const v: Array<{ vx: number; vy: number; dt: number; t: number; d: number }> = []
    for (let i = 1; i < s.length; i++) {
      const dt = s[i][0] - s[i - 1][0]
      if (dt > 0) v.push({
        vx: (s[i][1] - s[i - 1][1]) / dt, vy: (s[i][2] - s[i - 1][2]) / dt, dt, t: s[i][0],
        d: Math.max(Math.hypot(s[i][3] - s[i][1], s[i][4] - s[i][2]), Math.hypot(s[i - 1][3] - s[i - 1][1], s[i - 1][4] - s[i - 1][2]))
      })
    }
    // 1. no jump a spring cannot make: a frame changes the velocity by at most ω²·d·dt (the pull) + 2ω·|v|·dt (the damping)
    for (let i = 1; i < v.length; i++) {
      const dv = Math.hypot(v[i].vx - v[i - 1].vx, v[i].vy - v[i - 1].vy)
      out.maxDv = Math.max(out.maxDv, dv)
      const d = Math.max(v[i].d, v[i - 1].d)
      const bound = (OMEGA * OMEGA * d * v[i].dt) / 1e6 + (2 * OMEGA * Math.hypot(v[i - 1].vx, v[i - 1].vy) * v[i].dt) / 1000 + 0.05
      if (dv > bound) out.over.push(`${id} dv ${dv.toFixed(2)} > ${bound.toFixed(2)} px/ms (target ${d.toFixed(0)} px away) at ${v[i].t.toFixed(0)}`)
    }
    // 2. no turn of more than 120 degrees within 150 ms while really moving at both ends
    for (let i = 0; i < v.length; i++) {
      const a = Math.hypot(v[i].vx, v[i].vy)
      if (a <= 0.03) continue
      for (let j = i + 1; j < v.length && v[j].t - v[i].t <= 150; j++) {
        const b = Math.hypot(v[j].vx, v[j].vy)
        if (b > 0.03 && (v[i].vx * v[j].vx + v[i].vy * v[j].vy) / (a * b) < -0.5) {
          out.reversals.push(`${id}: (${v[i].vx.toFixed(2)},${v[i].vy.toFixed(2)}) -> (${v[j].vx.toFixed(2)},${v[j].vy.toFixed(2)}) within ${(v[j].t - v[i].t).toFixed(0)} ms at ${v[i].t.toFixed(0)}`)
          break
        }
      }
    }
    // 3. glides: a start from rest, or a fresh rise after the speed began to fall. Each needs a layout target behind it.
    let glides = 0
    let moving = false
    let falling = false
    let prev = 0
    let peak = 0
    const end = () => { if (moving && peak >= GLIDE_MIN) glides++ }
    for (let i = 0; i < v.length; i++) {
      const sp = Math.hypot(v[i].vx, v[i].vy)
      if (sp <= 0.005) { end(); moving = false; peak = 0; falling = false }
      else if (!moving) { moving = true; peak = sp; falling = false }
      else {
        if (sp < prev) falling = true
        else if (falling && sp > prev + 0.1 * peak) { end(); peak = 0; falling = false } // a new push
        peak = Math.max(peak, sp)
      }
      prev = sp
    }
    end()
    out.glides += glides
    if (glides > (retargets[id] ?? 0)) out.extra.push(`${id}: ${glides} glides, ${retargets[id] ?? 0} retargets`)
  }
  return out
}

test('the whole Two Sum demo at speed 2: cards move smoothly: bounded velocity change, no turn-backs, every glide has a retarget behind it', async () => {
  test.setTimeout(240000)
  const m = await motion(Number(process.env.MOTION_SPEED) || 2)
  console.log('motion', JSON.stringify({ cards: m.cards, glides: m.glides, maxDv: +m.maxDv.toFixed(3), jumps: m.over.length, reversals: m.reversals.length }))
  expect(m.cards).toBeGreaterThan(15)
  expect(m.glides).toBeGreaterThan(15)
  expect(m.over).toEqual([])
  expect(m.reversals).toEqual([])
  expect(m.extra).toEqual([])
  expect(m.errors).toEqual([])
})

test('a card that changes size does not move: the centre stays put', async () => {
  const { app, page, close } = await launch(40)
  await menuClick(app, 'open-demo')
  await page.waitForSelector('#bPlay', { timeout: 20000 }) // started (the menu reaches the page over IPC)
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
  await menuClick(app, 'open-demo')
  await page.waitForFunction(() => document.querySelectorAll('.n').length >= 3, null, { timeout: 30000 })
  await page.click('#bRe') // the demo's own Replay
  await page.waitForTimeout(300) // the first run's abort has settled by now
  const count = () => page.locator('.n').count()
  const n0 = await count()
  await app.evaluate(({ Menu }) => { Menu.getApplicationMenu()!.getMenuItemById('undo')!.click() })
  await page.waitForTimeout(100)
  // nothing was undone: the board only grows while it plays
  expect(await count()).toBeGreaterThanOrEqual(n0)
  await page.waitForSelector('#bPlay', { timeout: 20000 }) // started (the menu reaches the page over IPC)
  await page.waitForSelector('#bPlay', { state: 'detached', timeout: 90000 })
  await waitForRest(page)
  // the newest card of the second run is in view (the stage forgot the first run)
  const out = await page.evaluate(() => {
    const cards = [...document.querySelectorAll<HTMLElement>('.n')]
    const r = cards[cards.length - 1].getBoundingClientRect()
    return r.left >= 0 && r.top >= 64 && r.right <= (window as any).__test.camera().area.w && r.bottom <= innerHeight - 140 ? 'in' : `out ${r.left},${r.top},${r.right},${r.bottom}`
  })
  expect(out).toBe('in')
  expect(errors).toEqual([])
  await close()
})

test('Pause stops new ops within 200 ms, Play goes on', async () => {
  const { app, page, close } = await launch(4)
  await menuClick(app, 'open-demo')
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

test('a window resize re-flows the rows in one glide: each card retargets at most once, never turns back, and settles on its place', async () => {
  const { app, page, errors, close } = await launch(1)
  const run8 = JSON.parse(readFileSync(path.join(__dirname, '../fixtures/run-8.json'), 'utf8')).ops as Op[]
  await page.evaluate((ops) => window.__test!.loadOps(ops), run8)
  await waitForRest(page)
  const before = await page.evaluate(() => ({ targets: window.__test!.targets(), retargets: window.__test!.retargets() }))
  await page.evaluate(() => {
    const w = window as unknown as { __s: Record<string, Sample[]>; __stop: boolean }
    w.__s = {}
    w.__stop = false
    const frame = (now: number) => {
      const target = window.__test!.targets()
      for (const el of document.querySelectorAll<HTMLElement>('.n')) {
        const m = /translate3d\(([-\d.e]+)px,\s*([-\d.e]+)px/.exec(el.style.transform)
        const t = target[el.dataset.id!]
        if (m && t) (w.__s[el.dataset.id!] ??= []).push([now, +m[1], +m[2], t[0], t[1]])
      }
      if (!w.__stop) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  // narrower: the rows must wrap again
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setSize(900, 760) })
  await page.waitForFunction(() => innerWidth <= 900, null, { timeout: 5000 })
  await waitForRest(page)
  await page.waitForTimeout(300)
  const after = await page.evaluate(() => {
    const w = window as unknown as { __s: Record<string, Sample[]>; __stop: boolean }
    w.__stop = true
    const target = window.__test!.targets()
    const off: string[] = []
    for (const el of document.querySelectorAll<HTMLElement>('.n')) {
      const m = /translate3d\(([-\d.e]+)px,\s*([-\d.e]+)px/.exec(el.style.transform)!
      const t = target[el.dataset.id!]
      if (Math.hypot(+m[1] - t[0], +m[2] - t[1]) > 0.5) off.push(`${el.dataset.id} at ${m[1]},${m[2]} for ${t}`)
    }
    return { samples: w.__s, targets: target, retargets: window.__test!.retargets(), off, rest: document.querySelector('#stage')!.getAttribute('data-rest') }
  })
  await close()
  // the re-flow happened: rows re-wrapped, so cards have new places
  const moved = Object.keys(after.targets).filter((id) => {
    const a = before.targets[id], b = after.targets[id]
    return a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) > 6
  })
  console.log('resize', JSON.stringify({ cards: Object.keys(after.targets).length, moved: moved.length }))
  expect(moved.length).toBeGreaterThan(0)
  // one glide per card: at most one retarget each since the resize
  const delta: Record<string, number> = {}
  for (const id of Object.keys(after.retargets)) delta[id] = (after.retargets[id] ?? 0) - (before.retargets[id] ?? 0)
  expect(Object.entries(delta).filter(([, n]) => n > 1)).toEqual([])
  const m = analyse(after.samples, delta)
  expect(m.reversals).toEqual([])
  expect(m.over).toEqual([])
  expect(m.extra).toEqual([])
  // every card settles where the layout put it
  expect(after.off).toEqual([])
  expect(after.rest).toBe('1')
  expect(errors).toEqual([])
})
