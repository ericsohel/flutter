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
writeFileSync(out, JSON.stringify({ title: rec.title, ops }, null, 1) + '\n')
console.log(`wrote ${ops.length} ops (${rec.ops.length - ops.length} filtered) to ${out}`)
