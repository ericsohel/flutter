/**
 * The opt-in live check (Task 10): it uses the person's own Claude login and plan, so it runs only with
 * FLUTTER_LIVE=1 (scripts/live.sh). The real app, in test mode (a throwaway profile, window.__test) but with the
 * real `claude` CLI behind the Brain, is given run-3's Monty Hall problem and six lines typed into the Pen: five
 * from run-3, then one that says an earlier idea was wrong AND gives the fix (the Scribe should answer `corrects`).
 *
 * It asserts (soft, so one run reports everything): every reply validates by its role's checks; no sentence of
 * Flutter's was withheld by noteGuard; Scribe and coach latency are logged. It writes review/live/summary.json
 * (the call-log summary, the notes, the withheld sentences and why, the corrects answer) and a copy of calls.jsonl.
 */
import { test, expect, type Page } from '@playwright/test'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { launchApp } from '../e2e/support/launch'
import type { BoardState, Op, StoredOp } from '../../src/shared/types'
import { derive, isShape } from '../../src/shared/derive'
import { boardNumbers, hasInternalId, METHOD_WORDS, noteGuard, parseReply } from '../../src/renderer/agents/guards'
import { coachOps, splitSentences } from '../../src/renderer/agents/coach'
import { scribeOps } from '../../src/renderer/agents/scribe'
import { checkFig } from '../../src/renderer/agents/visual'
import type { CoachEvent } from '../../src/renderer/agents/board'

const LIVE = process.env.FLUTTER_LIVE === '1'
/** FLUTTER_LIVE_DRY=1: the same walk and checks on the fake Brain's quiet replies (no plan usage), to try the script */
const DRY = process.env.FLUTTER_LIVE_DRY === '1'
// not under test-results/, which the next Playwright run empties
const OUT = path.join(__dirname, '../../review/' + (LIVE ? 'live' : 'live-dry'))

const PROBLEM = 'monty hall: 3 doors, car behind one. i pick a door, host opens another one with a goat. should i switch?'
/** run-3's first five lines (u1–u5, as Eric typed them), then the corrects line (it fixes u4, on u5) */
const LINES = [
  'Doesnt matter imo. after the goat door is open there are 2 doors left, one car one goat, so its 50/50',
  'Host just shows a goat, he always can. so it tells me nothing new, the car is still equally likely behind either closed door',
  'Car behind my door: he can open either of the other two, both goats. switching loses here',
  'Car behind 2: host has to open 3, switch wins. car behind 3: host opens 2, switch wins. but case 1 splits in two (host opens 2 or 3) so thats 2 lose outcomes vs 2 win outcomes. still 50/50',
  'Are the 4 outcomes actually equally likely?',
  'wrong!! I counted the 4 outcomes as equal. need the weights: case 1 is only 1/3 total, so its 2 outcomes are 1/6 each. stay = 1/3, switch = 2/3'
]
const CORRECTS_LINE = LINES.length - 1

interface Row { ts: string; ms: number; wait: number; role: string; model: string; ok: boolean; code?: string; prompt: string; text: string }

const rowsOf = (file: string): Row[] =>
  existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Row) : []

async function write(page: Page, text: string): Promise<void> {
  await page.locator('#pen').click()
  await page.keyboard.type(text, { delay: 8 })
  await page.keyboard.press('Enter')
}

/** why noteGuard withholds a sentence (the first rule it breaks) */
function whyWithheld(s: string, st: BoardState): string {
  if (hasInternalId(s, st)) return 'an internal id'
  const have = boardNumbers(st)
  const caseFree = s.replace(/(?<![A-Za-z0-9])[A-Za-z]\s*(?:=|\s+is\s+)\s*(\d{1,2})(?!\d|\.\d)/g, (m, d: string) => (+d <= 12 ? ' ' : m))
  const nums = (caseFree.match(/\d+/g) || []).filter((d) => !have.has(d))
  if (nums.length) return 'a number not on the board: ' + nums.join(', ')
  const words = [...st.nodes.values()].map((n) => n.text + ' ' + (n.claim ?? '')).join(' ')
  const m = METHOD_WORDS.find((w) => new RegExp('(?<![A-Za-z0-9])' + w.replace(/ /g, '[\\s-]+') + '(?![A-Za-z0-9])', 'i').test(s) && !new RegExp(w, 'i').test(words))
  return m ? 'a method name not on the board: ' + m : 'other'
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const MOVES = ['note', 'redpen', 'sketch', 'insight', 'suggest_close']
const KINDS = ['question', 'example', 'observation', 'conjecture', 'attempt', 'check', 'counter', 'reframing']
const stats = (xs: number[]) => {
  const s = xs.slice().sort((a, b) => a - b)
  return { n: s.length, min: s[0] ?? 0, median: s[Math.floor((s.length - 1) / 2)] ?? 0, max: s[s.length - 1] ?? 0 }
}

test.describe('live', () => {
  test.skip(!LIVE && !DRY, 'opt-in: FLUTTER_LIVE=1 (scripts/live.sh) — it uses the plan')
  test.setTimeout(20 * 60 * 1000)

  test('run-3 (Monty Hall) through the real Brain: every reply validates, no note withheld, latency logged', async () => {
    mkdirSync(OUT, { recursive: true })
    const { app, profile, close } = await launchApp({ env: LIVE ? { FLUTTER_LIVE: '1' } : { FLUTTER_LIVE: '0' } })
    const log = path.join(profile, 'logs', 'calls.jsonl')
    const page = await app.firstWindow()
    const errors: string[] = []
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.waitForSelector('#root *')
    const models = await page.evaluate(() => window.flutter.brain.models())
    expect(models).toEqual({ scribe: 'claude-haiku-5-5', shape: 'claude-haiku-5-5', coach: 'claude-sonnet-5-5', visual: 'claude-sonnet-5-5', draw: 'claude-sonnet-5-5' })
    expect(await page.evaluate(() => window.flutter.brain.status())).toEqual({ available: true })

    /** after a line: its Scribe reply and the coach's answer are in the log (or the wait runs out) */
    const settle = async (coachBefore: number) => {
      await expect(page.locator('.n.tidying')).toHaveCount(0, { timeout: 60000 })
      // (Claude gone offline: the habits answer, no coach call; the summary shows the failed call)
      await expect.poll(async () => rowsOf(log).filter((r) => r.role === 'coach').length > coachBefore || (await page.locator('#offline').count()) > 0,
        { timeout: 90000, intervals: [500] }).toBe(true)
      await expect(page.locator('#fstate')).not.toHaveText('thinking…', { timeout: 60000 })
      await page.waitForTimeout(1500)
    }
    const coachCount = () => rowsOf(log).filter((r) => r.role === 'coach').length

    await page.click('#bNewBoard')
    let c = coachCount()
    await write(page, PROBLEM)
    await settle(c)
    for (const line of LINES) {
      c = coachCount()
      await write(page, line)
      await settle(c)
    }
    // the pictures and shapes still running: until the log has been quiet for 20 s (at most 3 min)
    for (let last = rowsOf(log).length, quiet = 0, k = 0; quiet < 20 && k < 180; k++) {
      await page.waitForTimeout(1000)
      const now = rowsOf(log).length
      quiet = now === last ? quiet + 1 : 0
      last = now
    }
    const boards = await page.evaluate(() => window.flutter.store.listBoards())
    const stored: StoredOp[] = await page.evaluate((id) => window.flutter.store.loadBoard(id), boards[0].id)
    // the dock shows the earlier notes only while they are open
    if (await page.locator('#earlier').count()) await page.click('#earlier')
    const screenNotes = await page.locator('#dock .thought').allInnerTexts()
    // the throwaway profile goes with the app: keep the log first
    const rows = rowsOf(log)
    copyFileSync(log, path.join(OUT, 'calls.jsonl'))
    await close()

    const ops = stored.filter((o) => !o.undone && !o.dead).map((o) => o.op)
    /** the board as it was when a call was asked (its ops up to then) */
    const at = (r: Row): BoardState => {
      const asked = Date.parse(r.ts) - r.ms - r.wait
      return derive(ops.filter((o) => o.t <= asked))
    }
    const cards = ops.filter((o): o is Extract<Op, { op: 'idea' | 'question' }> => o.op === 'idea' || o.op === 'question')
    const final = derive(ops)

    // ---- every reply, by its role's checks
    const replies: Array<{ role: string; ms: number; wait: number; ok: boolean; valid: boolean; why?: string; ops?: number }> = []
    const withheld: Array<{ sentence: string; why: string }> = []
    let sentences = 0
    let scribeAt = 0
    let coachAt = 0
    let correctsReply: unknown = null
    for (const r of rows) {
      // the Scribe answers the lines in order, and the coach the problem and then each line
      if (!r.ok) {
        if (r.role === 'scribe') scribeAt++
        if (r.role === 'coach') coachAt++
        replies.push({ role: r.role, ms: r.ms, wait: r.wait, ok: false, valid: false, why: r.code })
        continue
      }
      const reply = parseReply(r.text)
      const st = at(r)
      let valid = false
      let why: string | undefined
      let n: number | undefined
      if (r.role === 'scribe') {
        const card = cards[scribeAt]
        const raw = LINES[scribeAt] ?? ''
        if (scribeAt === CORRECTS_LINE) correctsReply = reply
        scribeAt++
        const fieldsOk = isObj(reply) && (reply.skip === true || (typeof reply.text === 'string' && typeof reply.kind === 'string' && KINDS.includes(reply.kind) &&
          typeof reply.on === 'string' && (!reply.links || (Array.isArray(reply.links) && reply.links.every((l) => isObj(l) && typeof l.to === 'string' && ['uses', 'refutes', 'corrects', 'opens'].includes(String(l.rel)))))))
        valid = !!fieldsOk
        if (!valid) why = 'shape: ' + r.text.slice(0, 160)
        n = card ? scribeOps(reply, st, card.id, raw).length : 0
      } else if (r.role === 'coach') {
        const ev: CoachEvent = coachAt === 0 ? { type: 'problem' } : { type: 'placed', id: cards[coachAt - 1]?.id }
        coachAt++
        valid = isObj(reply) && Array.isArray(reply.moves) && reply.moves.every((m) => isObj(m) && MOVES.includes(String(m.do)))
        if (!valid) why = 'shape: ' + r.text.slice(0, 160)
        n = coachOps(reply, ev, st).length
        if (isObj(reply) && Array.isArray(reply.moves)) {
          for (const m of reply.moves.slice(0, 2)) {
            if (!isObj(m) || m.do !== 'note') continue
            for (const s of splitSentences(String(m.text ?? ''), true).done) {
              sentences++
              if (!noteGuard(s, st)) withheld.push({ sentence: s, why: whyWithheld(s, st) })
            }
          }
        }
      } else if (r.role === 'shape') {
        valid = isObj(reply) && (reply.skip === true || isShape(reply.shape))
        if (!valid) why = 'shape: ' + r.text.slice(0, 160)
      } else {
        const fc = checkFig(reply, st)
        valid = 'fig' in fc || fc.reason === 'skip'
        if (!valid) why = (fc as { reason: string }).reason
      }
      replies.push({ role: r.role, ms: r.ms, wait: r.wait, ok: true, valid, ...(why ? { why } : {}), ...(n !== undefined ? { ops: n } : {}) })
    }

    // ---- the call-log summary
    const roles = ['scribe', 'coach', 'shape', 'visual', 'draw']
    const byRole = Object.fromEntries(roles.map((role) => {
      const rs = replies.filter((x) => x.role === role)
      return [role, { calls: rs.length, ok: rs.filter((x) => x.ok).length, valid: rs.filter((x) => x.valid).length, failures: rs.filter((x) => !x.ok).map((x) => x.why), ms: stats(rs.filter((x) => x.ok).map((x) => x.ms)), all: rs.map((x) => x.ms) }]
    }))
    const notes = ops.filter((o): o is Extract<Op, { op: 'think' }> => o.op === 'think').map((o) => ({ about: o.at, tone: o.tone, text: o.text }))
    const corrected = ops.filter((o) => o.op === 'rel' && (o as { t2?: string }).t2 === 'corrects')
    const summary = {
      models,
      lines: [PROBLEM, ...LINES],
      byRole,
      replies,
      sentences,
      withheld,
      notes,
      screenNotes,
      // what landed, by op (the agents' livefig, shape, suggest, text, kind, move, rel, from among them)
      opCounts: ops.reduce<Record<string, number>>((m, o) => ((m[o.op] = (m[o.op] ?? 0) + 1), m), {}),
      corrects: { reply: correctsReply, landed: corrected, card: cards[CORRECTS_LINE] ? final.nodes.get(cards[CORRECTS_LINE].id) : null },
      cards: cards.map((k) => { const n = final.nodes.get(k.id); return { id: k.id, parent: n?.parent, kind: n?.kind, text: n?.text, corrected: n?.corrected ?? false, refuted: n?.refuted ?? false } }),
      consoleErrors: errors
    }
    writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 1))
    console.log('live summary', JSON.stringify({ byRole: Object.fromEntries(Object.entries(byRole).map(([k, v]) => [k, { calls: v.calls, ok: v.ok, valid: v.valid, ms: v.ms }])), sentences, withheld, corrects: correctsReply }, null, 1))

    for (const x of replies) expect.soft(x.valid, `${x.role} reply validates${x.why ? ' (' + x.why + ')' : ''}`).toBe(true)
    expect.soft(withheld, 'no sentence of Flutter\'s withheld by noteGuard').toEqual([])
    expect.soft(byRole.scribe.ms.n, 'Scribe latency logged').toBeGreaterThan(0)
    expect.soft(byRole.coach.ms.n, 'coach latency logged').toBeGreaterThan(0)
    expect.soft(errors).toEqual([])
  })
})
