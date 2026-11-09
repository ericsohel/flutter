// Regenerates resources/demos/two-sum.json: runs the prototype's Two Sum demo fast in headless chromium and saves its recording.
// usage: node scripts/gen-two-sum.mjs   (needs `npx playwright install chromium` once)
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const html = path.resolve(here, '../../app/lantern/lantern.html')
const out = path.resolve(here, '../resources/demos/two-sum.json')

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
await page.addInitScript(() => { window.__fast = 20 })
page.on('pageerror', (e) => console.error('page error:', e))
await page.goto('file://' + html)
await page.waitForSelector('#bPlay:not([hidden])', { timeout: 30000 }) // the demo starts by itself
await page.waitForSelector('#bPlay', { state: 'hidden', timeout: 300000 }) // …and hides the button when it ends
const rec = JSON.parse(await page.evaluate(() => JSON.stringify(window.LANTERN.recording())))
await browser.close()

// The prototype stamps ops with real elapsed time, which drifts run to run. The file keeps the order and the kinds of
// pause (a thought, a question, an idea take their time) but not the jitter: each op follows the one before it by a
// fixed gap for its kind, so regenerating gives the same bytes.
const GAP = { question: 2500, idea: 3000, out: 900 }
const gap = (op) => GAP[op] ?? (op === 'think' || op === 'run' || op === 'rel' || op === 'close' || op === 'sig' || op === 'redpen' ? 100 : 0)

// a sig '*' is the prototype's transient "working" mark, not board content
let t = 0
const ops = rec.ops.filter((o) => !(o.op === 'sig' && o.ch === '*')).map((o) => ({ ...o, t: (t += gap(o.op)) }))
// drawings are cards (Plan 3 Task 2): an example's picture is a ◫ diagram card of its own, linked to the example
// with `uses`, never drawn inside it (the prototype drew it inside); the other figures stay as recorded
for (let i = 0; i < ops.length; i++) {
  const o = ops[i]
  if (o.op !== 'idea' || o.kind !== 'example' || !o.fig) continue
  const m = String(o.text).match(/\[([-\d\s,]+)\]/)
  const about = 'example array ' + (m ? m[1].split(',').map((x) => x.trim()).filter(Boolean).join(' ') : o.id)
  const id = 'v' + (ops.filter((x) => x.op === 'idea' && /^v\d+$/.test(x.id)).length + 1)
  const card = { t: o.t, op: 'idea', id, on: o.on, kind: 'diagram', text: 'Your example, drawn.', fig: { kind: 'example', ...o.fig, caption: 'Your example, drawn.', about } }
  ops.splice(i + 1, 0, card, { t: o.t, op: 'rel', a: id, b: o.id, t2: 'uses' })
  ops[i] = { ...o, fig: null }
  i += 2
}
writeFileSync(out, JSON.stringify({ title: rec.title, ops }, null, 1) + '\n')
console.log(`wrote ${ops.length} ops (${rec.ops.length - ops.length} filtered) to ${out}`)
