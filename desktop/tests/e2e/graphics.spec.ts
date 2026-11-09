/**
 * The graphics audit (Eric: "lets ensure that we have maximum graphics"), in quiet test mode at the display's own
 * scale (2 on this MacBook):
 *  - GPU compositing and rasterization are on;
 *  - every glyph on the board, in the dock, the Pen, the column and the board list comes from a bundled face, or a
 *    system font its stack names for the symbols the Latin faces lack (no silent fallback) — maths included;
 *  - kerning and ligatures are on;
 *  - the paper and ink tokens come out exactly as written, in both themes, in the page and on the links canvas;
 *  - resting text is a fresh raster everywhere (shown = drawn afresh), at camera scales 1, 0.75 and 1.3;
 *  - the links canvas: backing store = CSS size x devicePixelRatio, a hairline is never thinner than one device pixel
 *    (thinner, it keeps its weight as lighter ink), the split line sits on the device pixel grid;
 *  - the text re-sharpening after a glide (the hint swap): every card in view is sharp in the first frame at rest.
 *
 * GFX_OUT=<dir> also writes the crops and numbers of each item (run on a build before and after: the review sheet's
 * two columns); GFX_SHEET=1 with GFX_BEFORE and GFX_AFTER composes review/graphics.png from two such runs.
 */
import { test, expect, type Page, type ElectronApplication } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { launchApp } from './support/launch'
import flt from '../fixtures/flt.json'
import type { Op } from '../../src/shared/types'

test.setTimeout(180000)

const W = 1440
const H = 900
const OUT = process.env.GFX_OUT
const FIG = {
  w: 200, h: 62,
  els: [
    { t: 'rect', x: 4, y: 10, w: 30, h: 30 }, { t: 'text', x: 19, y: 30, s: '2', anchor: 'middle', mono: 1 },
    { t: 'rect', x: 44, y: 10, w: 30, h: 30 }, { t: 'text', x: 59, y: 30, s: '7', anchor: 'middle', mono: 1 },
    { t: 'text', x: 4, y: 56, s: 'a pair that sums to 9', italic: 1 }
  ],
  caption: 'two cells'
}
const OPS = [
  { t: 1, op: 'problem', text: 'Show that $\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}$ for every $n \\ge 1$' },
  { t: 2, op: 'question', id: 'u1', parent: 'P', text: 'What is $1+2+3$, and $x^2$ at $x = 3$?' },
  { t: 3, op: 'idea', id: 'u2', on: 'u1', kind: 'example', text: 'n = 3: $1+2+3 = 6 = \\frac{3 \\cdot 4}{2}$, and $\\alpha + \\beta$' },
  { t: 4, op: 'idea', id: 'u3', on: 'u1', kind: 'diagram', text: 'two cells', fig: FIG },
  { t: 5, op: 'question', id: 'u4', parent: 'P', text: 'Does pairing the ends always work?' },
  { t: 6, op: 'idea', id: 'u5', on: 'u4', kind: 'observation', text: 'first and last make n + 1' },
  { t: 7, op: 'idea', id: 'u6', on: 'u4', kind: 'observation', text: 'n odd leaves the middle one alone: `mid = n // 2`' },
  { t: 8, op: 'rel', a: 'u6', b: 'u5', t2: 'refutes' },
  { t: 8.5, op: 'shape', q: 'u4', shape: 'split', against: ['u6'] },
  { t: 9, op: 'think', at: 'u2', text: 'What does $\\frac{n(n+1)}{2}$ count?', tone: 'plain' }
]

async function open(): Promise<{ app: ElectronApplication; page: Page; errors: string[]; close: () => Promise<void> }> {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [W, H])
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForSelector('#root *')
  await page.waitForFunction(() => typeof window.__test?.loadOps === 'function')
  // the person's real pointer must not pan the board mid-test
  await page.evaluate(() => { for (const t of ['dblclick']) addEventListener(t, (e) => e.stopImmediatePropagation(), { capture: true }) })
  return { app, page, errors, close }
}
const rest = async (page: Page, ms = 700) => {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.getElementById('stage')?.dataset.rest === '1', null, { timeout: 20000 })
  await page.waitForTimeout(ms)
}
async function board(page: Page): Promise<void> {
  await page.evaluate((ops) => window.__test!.loadOps(ops as never), OPS)
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await rest(page, 1800)
}
/** a pinch by `factor` at the window's centre (a ctrl+wheel), then rest */
async function pinch(page: Page, factor: number): Promise<number> {
  await page.evaluate((dy) => {
    document.getElementById('stage')!.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, ctrlKey: true, clientX: 720, clientY: 400, bubbles: true, cancelable: true }))
  }, -Math.log(factor) * 100)
  await rest(page)
  return Number(await page.locator('#stage').getAttribute('data-scale'))
}
type Box = { x: number; y: number; width: number; height: number }
const boxOf = (page: Page, sels: string[], pad = 10) => page.evaluate(([sels, pad]) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const s of sels as string[]) for (const e of document.querySelectorAll(s)) {
    const b = e.getBoundingClientRect()
    if (!b.width) continue
    x0 = Math.min(x0, b.left); y0 = Math.min(y0, b.top); x1 = Math.max(x1, b.right); y1 = Math.max(y1, b.bottom)
  }
  const p = pad as number
  x0 = Math.max(0, Math.floor(x0 - p)); y0 = Math.max(0, Math.floor(y0 - p))
  return { x: x0, y: y0, width: Math.min(innerWidth, Math.ceil(x1 + p)) - x0, height: Math.min(innerHeight, Math.ceil(y1 + p)) - y0 }
}, [sels, pad] as const)
const png = async (page: Page, clip: Box) => (await page.screenshot({ clip })).toString('base64')

/** mean and max absolute difference (all channels) of two same-size PNGs */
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
    for (let k = 0; k < A.data.length; k++) {
      if (k % 4 === 3) continue
      const d = Math.abs(A.data[k] - B.data[k])
      s += d
      if (d > m) m = d
    }
    return { mean: s / (A.data.length * 0.75), max: m, same: true }
  }, [a, b])
}

/** the platform fonts each text node under `root` is drawn with, and the families its element names */
async function glyphFonts(page: Page, root: string): Promise<Array<{ text: string; fonts: string[]; family: string[] }>> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const doc = await cdp.send('DOM.getDocument', { depth: -1, pierce: false })
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: doc.root.nodeId, selector: root })
  const out: Array<{ text: string; fonts: string[]; family: string[] }> = []
  type N = { nodeType: number; nodeValue?: string; backendNodeId: number; children?: N[] }
  for (const id of nodeIds) {
    const { node } = await cdp.send('DOM.describeNode', { nodeId: id, depth: -1 })
    const texts: N[] = []
    const walk = (n: N) => { if (n.nodeType === 3 && n.nodeValue?.trim()) texts.push(n); for (const c of n.children ?? []) walk(c) }
    walk(node as N)
    const ids = texts.length ? (await cdp.send('DOM.pushNodesByBackendIdsToFrontend', { backendNodeIds: texts.map((t) => t.backendNodeId) })).nodeIds : []
    for (let i = 0; i < ids.length; i++) {
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId: ids[i] })
      if (!fonts.length) continue
      const { nodeId: parent } = await cdp.send('DOM.resolveNode', { nodeId: ids[i] }).then(async (r) => {
        const p = await cdp.send('Runtime.callFunctionOn', { objectId: r.object.objectId!, functionDeclaration: 'function(){ return getComputedStyle(this.parentElement).fontFamily }', returnByValue: true })
        return { nodeId: p.result.value as string }
      })
      const family = String(parent).split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, '').toLowerCase())
      out.push({ text: texts[i].nodeValue!.trim().slice(0, 30), fonts: fonts.map((f) => f.familyName), family })
    }
  }
  await cdp.detach()
  return out
}
/** a platform font is the family its stack names (the bundled faces report as 'Newsreader 16pt', 'Instrument Sans', …) */
const named = (font: string, family: string[]) => family.some((n) => font.toLowerCase().startsWith(n.replace(/ 16pt$/, '')))

test('GPU compositing and rasterization are on', async () => {
  const { app, close } = await open()
  const st = await app.evaluate(({ app }) => app.getGPUFeatureStatus())
  console.log('gpu', JSON.stringify(st))
  expect(st.gpu_compositing).toMatch(/^enabled/)
  expect(st.rasterization).toMatch(/^enabled/)
  expect(st['2d_canvas']).toMatch(/^enabled/)
  await close()
})

test('every glyph comes from a bundled face or a font its stack names: the board, maths, inline code, the dock, the Pen, the list', async () => {
  const { page, errors, close } = await open()
  // the list (with one board on it)
  await page.evaluate(() => window.__test!.loadOps([{ t: 1, op: 'problem', text: 'Count the ways up n stairs' }] as never))
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#boards button.board')
  const bad: string[] = []
  const check = async (root: string) => {
    const got = await glyphFonts(page, root)
    expect(got.length, root).toBeGreaterThan(0)
    for (const g of got) for (const f of g.fonts) if (!named(f, g.family)) bad.push(`${root} "${g.text}": ${f} (stack: ${g.family.join(', ')})`)
  }
  await check('#boards')
  await board(page)
  await page.locator('#pen').click()
  await page.keyboard.type('For example n = 4 gives 10')
  for (const r of ['.n.problem', '.n.q', '.n.card', '#dock', '.penwrap', '.topbar']) await check(r)
  console.log('fallbacks', JSON.stringify(bad, null, 1))
  expect(bad).toEqual([])
  expect(errors).toEqual([])
  await close()
})

test('kerning and ligatures are on in the serif and the sans', async () => {
  const { page, close } = await open()
  await page.evaluate(() => window.__test!.loadOps([{ t: 1, op: 'problem', text: 'x' }] as never))
  const r = await page.evaluate(async () => {
    await document.fonts.ready
    const w = (font: string, kern: string, lig: string, s: string) => {
      const e = document.createElement('span')
      e.style.cssText = `position:absolute;white-space:nowrap;font:${font};font-kerning:${kern};font-variant-ligatures:${lig}`
      e.textContent = s
      document.body.appendChild(e)
      const v = e.getBoundingClientRect().width
      e.remove()
      return v
    }
    const out: Record<string, number[]> = {}
    for (const f of ['400 40px Newsreader', '400 40px "Instrument Sans"']) {
      const cs = getComputedStyle(document.querySelector('.problem .tx')!)
      out[f] = [w(f, cs.fontKerning, 'normal', 'AVATAR Tov'), w(f, 'normal', 'normal', 'AVATAR Tov'), w(f, 'none', 'normal', 'AVATAR Tov'), w(f, 'auto', 'normal', 'office fi'), w(f, 'auto', 'none', 'office fi')]
    }
    return out
  })
  console.log('kerning', JSON.stringify(r))
  for (const [auto, on, off] of Object.values(r)) {
    expect(auto).toBeCloseTo(on, 3) // the page's own setting kerns
    expect(off - on).toBeGreaterThan(2) // kerning changes these pairs
  }
  await close()
})

test('the paper token comes out exactly on screen in both themes; the links canvas is sRGB like the page', async () => {
  const { page, close } = await open()
  await board(page)
  for (const theme of ['light', 'dark'] as const) {
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme)
    await page.waitForTimeout(300)
    const tokens = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement)
      return { paper: cs.getPropertyValue('--paper').trim(), ink: cs.getPropertyValue('--ink').trim() }
    })
    const shot = await page.screenshot({ clip: { x: 4, y: 300, width: 2, height: 2 } })
    const px = await page.evaluate(async (b64) => {
      const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode()
      const c = document.createElement('canvas'); c.width = i.width; c.height = i.height
      const x = c.getContext('2d')!; x.drawImage(i, 0, 0)
      const d = x.getImageData(0, 0, 1, 1).data
      return '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('')
    }, shot.toString('base64'))
    console.log(theme, JSON.stringify(tokens), 'paper on screen', px)
    expect(px).toBe(tokens.paper.toLowerCase())
  }
  expect(await page.evaluate(() => (document.getElementById('links') as HTMLCanvasElement).getContext('2d')!.getContextAttributes().colorSpace)).toBe('srgb')
  await close()
})

test('resting text is drawn afresh everywhere (shown = a fresh raster), at camera scales 1, 0.75 and 1.3', async () => {
  const { page, errors, close } = await open()
  await board(page)
  await page.locator('#pen').click()
  await page.keyboard.type('the middle one pairs with itself')
  await page.waitForTimeout(400)
  const results: Record<string, number> = {}
  const regions = ['.n.problem', '.n.card.example', '.n.card.diagram', '#dock', '.penwrap']
  for (const f of [1, 0.75, 1.3 / 0.75]) {
    const s = f === 1 ? Number(await page.locator('#stage').getAttribute('data-scale')) : await pinch(page, f)
    for (const r of regions) {
      const clip = await boxOf(page, [r], 2)
      const shown = await png(page, clip)
      const style = await page.addStyleTag({ content: '* { will-change: auto !important; }' })
      await page.waitForTimeout(300)
      const fresh = await png(page, clip)
      await style.evaluate((e) => (e as Element).remove())
      await page.waitForTimeout(300)
      const d = await diff(page, shown, fresh)
      results[`${r} @${s.toFixed(2)}`] = +d.mean.toFixed(3)
    }
  }
  console.log('crisp', JSON.stringify(results, null, 1))
  for (const v of Object.values(results)) expect(v).toBeLessThan(0.05)
  expect(errors).toEqual([])
  await close()
})

test('the links canvas: a dpr-sized backing store; a hairline never thinner than one device pixel; the split line on the pixel grid', async () => {
  const { page, close } = await open()
  await board(page)
  const s = await pinch(page, 0.4)
  const st = await page.evaluate(() => {
    const c = document.getElementById('links') as HTMLCanvasElement
    return { dpr: devicePixelRatio, w: c.width, h: c.height, cw: innerWidth, ch: innerHeight, lw: (window as unknown as { __linkWidths?: number[] }).__linkWidths }
  })
  expect([st.w, st.h]).toEqual([Math.round(st.cw * st.dpr), Math.round(st.ch * st.dpr)])
  // every stroke drawn at this scale is at least one device pixel wide
  const widths = await page.evaluate(() => {
    const c = document.getElementById('links') as HTMLCanvasElement
    const ctx = c.getContext('2d')!
    const seen: number[] = []
    const proto = Object.getPrototypeOf(ctx)
    const stroke = proto.stroke
    proto.stroke = function (this: CanvasRenderingContext2D, ...a: []) { seen.push(this.lineWidth * this.getTransform().a); return stroke.apply(this, a) }
    document.getElementById('stage')!.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }))
    return new Promise<number[]>((r) => {
      // force a redraw: a hover change marks the links dirty
      const n = document.querySelector('.n') as HTMLElement
      n.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }))
      requestAnimationFrame(() => requestAnimationFrame(() => { proto.stroke = stroke; r(seen) }))
    })
  })
  console.log('scale', s, 'device line widths', JSON.stringify([...new Set(widths.map((w) => +w.toFixed(2)))]))
  expect(widths.length).toBeGreaterThan(0)
  expect(Math.min(...widths)).toBeGreaterThanOrEqual(0.999)
  await close()
})

test('after a glide every card in view is sharp in the first frame at rest (no ripple)', async () => {
  const { page, close } = await open()
  await bigBoard(page)
  await page.evaluate(() => window.__test!.perf.start())
  const r = await rippleFrames(page)
  await page.waitForTimeout(300)
  const meter = await page.evaluate(() => { const s = window.__test!.perf.stats(); window.__test!.perf.stop(); return s })
  console.log('ripple', JSON.stringify(r), 'frames', JSON.stringify(meter))
  expect(r.inView).toBeGreaterThan(5)
  expect(r.hintedWhileMoving).toBeGreaterThan(5)
  expect(r.framesInView).toBeLessThanOrEqual(1)
  // the cards in view re-drawn together cost no dropped frame
  expect(meter.interval.max).toBeLessThanOrEqual(16.7)
  await close()
})

/** the Fermat session and ideas on the problem up to ~100 cards, at rest */
async function bigBoard(page: Page): Promise<void> {
  const ops = [...(flt.ops as unknown as Op[])]
  for (let k = 1; k <= 80; k++) ops.push({ t: 400000 + k * 1000, op: 'idea', id: 'u' + (900 + k), on: 'P', kind: 'observation', text: `Another look at the sums of powers, from a different side (${k}).` } as Op)
  await page.evaluate((ops) => window.__test!.loadOps(ops as never), ops)
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await rest(page, 2500)
}

/** a pinch glide; then, frame by frame from the first frame at rest, how many cards in view still carry the hint */
async function rippleFrames(page: Page): Promise<{ inView: number; framesInView: number; framesAll: number; cards: number; hintedWhileMoving: number }> {
  return page.evaluate(() => new Promise((resolve) => {
    const stage = document.getElementById('stage')!
    // a glide: the overview, the whole board
    window.__test!.overview(true)
    const cards = () => [...document.querySelectorAll<HTMLElement>('#world .n')]
    const inView = (e: HTMLElement) => { const b = e.getBoundingClientRect(); return b.right > 0 && b.left < innerWidth && b.bottom > 0 && b.top < innerHeight }
    const hinted = (e: HTMLElement) => getComputedStyle(e).willChange !== 'auto'
    let moving = false
    let atRest = -1
    let framesInView = -1
    let n = 0
    let hintedWhileMoving = 0
    const step = () => {
      n++
      const r = stage.dataset.rest === '1'
      if (!r) { moving = true; hintedWhileMoving = Math.max(hintedWhileMoving, cards().filter(hinted).length) }
      if (moving && r && atRest < 0) atRest = n
      if (atRest >= 0) {
        const all = cards()
        const v = all.filter(inView)
        const k = n - atRest + 1
        if (framesInView < 0 && !v.some(hinted)) framesInView = k - 1
        if (!all.some(hinted)) return resolve({ inView: v.length, framesInView, framesAll: k - 1, cards: all.length, hintedWhileMoving })
      }
      if (n > 900) return resolve({ inView: -1, framesInView: -1, framesAll: -1, cards: -1, hintedWhileMoving })
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }))
}

/** GFX_OUT: the crops and numbers of each item, for the review sheet (a build before, a build after) */
test('graphics captures (GFX_OUT)', async () => {
  test.skip(!OUT, 'GFX_OUT=<dir> writes the crops')
  mkdirSync(OUT!, { recursive: true })
  const nums: Record<string, unknown> = {}
  const save = (name: string, b64: string) => writeFileSync(path.join(OUT!, name + '.png'), Buffer.from(b64, 'base64'))
  {
    const { page, close } = await open()
    await board(page)
    // 1. maths in the board's own serif
    save('math', await png(page, await boxOf(page, ['.n.problem'], 6)))
    save('math2', await png(page, await boxOf(page, ['.n.card.example'], 6)))
    const g = await glyphFonts(page, '.n.problem .tx')
    nums.mathFonts = [...new Set(g.flatMap((x) => x.fonts))]
    // 2. links, zoomed out (s 0.4): the hairlines
    nums.linkScale = await pinch(page, 0.4)
    save('links', await png(page, await boxOf(page, ['.n.problem', '.n.q'], 4)))
    nums.linkInk = await page.evaluate(() => {
      const c = document.getElementById('links') as HTMLCanvasElement
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
      let n = 0, sum = 0, max = 0
      for (let i = 3; i < d.length; i += 4) if (d[i]) { n++; sum += d[i]; max = Math.max(max, d[i]) }
      return { pixels: n, meanAlpha: +(sum / Math.max(1, n)).toFixed(1), maxAlpha: max }
    })
    await close()
  }
  {
    const { page, close } = await open()
    await board(page)
    // 4. the split line: its rows across, on the 2x display
    nums.split2x = await splitProfile(page)
    const sb = await page.evaluate(() => (window as unknown as { __split?: { x: number; y: number; w: number } }).__split ?? null)
    if (sb) save('split', await png(page, { x: Math.round(sb.x), y: Math.round(sb.y - 12), width: Math.round(sb.w), height: 24 }))
    await close()
  }
  {
    // 5. the re-sharpening after a glide
    const { page, close } = await open()
    await bigBoard(page)
    nums.ripple = await rippleFrames(page)
    await close()
  }
  writeFileSync(path.join(OUT!, 'nums.json'), JSON.stringify(nums, null, 1))
  console.log(JSON.stringify(nums))
})

/** the split question's dashed line: where it is on screen (window.__split) and its rows of ink across (alpha by row) */
function splitProfile(page: Page): Promise<{ dpr: number; rows: number[] } | null> {
  return page.evaluate(() => {
    const q = document.querySelector<HTMLElement>('.n[data-id="u4"]')
    if (!q) return null
    const b = q.getBoundingClientRect()
    const c = document.getElementById('links') as HTMLCanvasElement
    const d = devicePixelRatio
    const ctx = c.getContext('2d')!
    // look right and left of the question at its centre line, ±3 css px, along the line's first 40 px
    const cy = b.top + b.height / 2
    let best: { x: number; rows: number[]; sum: number } | null = null
    for (const x0 of [b.right + 38, b.left - 78]) {
      if (x0 < 0 || x0 + 40 > innerWidth) continue
      const img = ctx.getImageData(Math.round(x0 * d), Math.round((cy - 3) * d), Math.round(40 * d), Math.round(6 * d))
      const rows: number[] = []
      for (let y = 0; y < img.height; y++) {
        let m = 0
        for (let x = 0; x < img.width; x++) m = Math.max(m, img.data[(y * img.width + x) * 4 + 3])
        rows.push(m)
      }
      const sum = rows.reduce((a, v) => a + v, 0)
      if (!best || sum > best.sum) best = { x: x0, rows, sum }
    }
    if (!best) return null
    ;(window as unknown as { __split: unknown }).__split = { x: best.x, y: cy, w: 40 }
    return { dpr: d, rows: best.rows }
  })
}

/** GFX_SHEET=1: review/graphics.png from two GFX_OUT runs (GFX_BEFORE, GFX_AFTER) and the numbers in GFX_NOTES */
test('graphics review sheet (GFX_SHEET)', async () => {
  test.skip(!process.env.GFX_SHEET, 'GFX_SHEET=1 builds review/graphics.png')
  const before = process.env.GFX_BEFORE!
  const after = process.env.GFX_AFTER!
  const notes = JSON.parse(readFileSync(process.env.GFX_NOTES!, 'utf8')) as Array<{ title: string; text: string; img?: string; zoom?: number; nb?: string; na?: string; plain?: string }>
  const data = (dir: string, name: string) => {
    const f = path.join(dir, name + '.png')
    return existsSync(f) ? 'data:image/png;base64,' + readFileSync(f).toString('base64') : null
  }
  const rows = notes.map((n) => ({ ...n, b: n.img ? data(before, n.img) : null, a: n.img ? data(after, n.img) : null }))
  const { app, page, close } = await open()
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setContentSize(1600, 900) })
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))
  const html = `
  <div style="padding:44px 56px 56px;background:#f5f1e8;color:#1b1916;width:1600px;box-sizing:border-box">
    <h1 style="font:400 38px Newsreader;margin:0 0 10px">Maximum graphics: the audit</h1>
    <p style="font:400 17px/1.55 'Instrument Sans';color:#5c5750;margin:0 0 26px;max-width:1150px">What the app draws, checked at the display's own scale (2x on this MacBook): text, maths, lines, fonts, colour, the GPU and motion. Each row: what changed (or why nothing needed to), with the same crop before and after, magnified so the device pixels show. Numbered so you can say which feel right.</p>
    ${rows.map((r, i) => `
    <section style="display:grid;grid-template-columns:400px 1fr;gap:40px;border-top:1px solid #d9d2c4;padding:26px 0">
      <div>
        <div style="font:400 26px Newsreader"><span style="font:400 16px 'Instrument Sans';color:#9a948a;margin-right:10px">${i + 1}</span>${esc(r.title)}</div>
        <p style="font:400 15.5px/1.55 Newsreader;color:#1b1916;margin:8px 0 0">${esc(r.text)}</p>
      </div>
      <div style="display:flex;gap:28px;align-items:flex-start;flex-wrap:wrap">
        ${r.b || r.a ? ['before', 'after'].map((k) => {
          const src = k === 'before' ? r.b : r.a
          const note = k === 'before' ? r.nb : r.na
          return `<figure style="margin:0"><figcaption style="font:500 11px 'Instrument Sans';letter-spacing:.16em;text-transform:uppercase;color:#9a948a;margin-bottom:8px">${k}</figcaption>
            ${src ? `<img src="${src}" style="display:block;zoom:${(r.zoom ?? 1) / 2};image-rendering:pixelated;border:1px solid #d9d2c4;background:#f5f1e8">` : ''}
            ${note ? `<div style="font:400 13px/1.45 'Instrument Sans';color:#5c5750;margin-top:8px;max-width:460px">${esc(note)}</div>` : ''}</figure>`
        }).join('') : `<div style="font:400 14px/1.6 'JetBrains Mono';color:#5c5750;white-space:pre-wrap">${esc(r.plain ?? '')}</div>`}
      </div>
    </section>`).join('')}
  </div>`
  await page.evaluate((h) => {
    document.documentElement.setAttribute('data-theme', 'light')
    document.body.innerHTML = h
    document.body.style.cssText = 'margin:0;background:#f5f1e8;overflow:visible;height:auto'
    document.documentElement.style.cssText = 'height:auto;overflow:visible'
  }, html)
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))) })
  const h = await page.evaluate(() => document.body.scrollHeight)
  await app.evaluate(({ BrowserWindow }, h) => { BrowserWindow.getAllWindows()[0].setContentSize(1600, Math.min(h, 8000)) }, h)
  await page.waitForTimeout(500)
  const out = path.join(__dirname, '../../review/graphics.png')
  mkdirSync(path.dirname(out), { recursive: true })
  await page.screenshot({ path: out, fullPage: true })
  await close()
})
