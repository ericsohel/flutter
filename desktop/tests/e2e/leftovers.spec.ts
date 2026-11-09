/**
 * Plan 3 Task 7 in quiet test mode: the overview key, recordings and the user-facing leftovers.
 *  - View › Overview (⌘\) glides out to the whole board and back; a pinch out after pinching in from the overview
 *    goes on out (P1 L81).
 *  - File › Export Recording… writes the open board as {title, ops} without undone ops; File › Open Recording… plays a
 *    recording onto a new board of the person's own, at its pace; writing on after it never reuses an id.
 */
import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp } from './support/launch'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Op } from '../../src/shared/types'
import { derive } from '../../src/shared/derive'

const fixture = (n: string): { title: string; ops: Op[] } =>
  JSON.parse(readFileSync(path.join(__dirname, '../fixtures', `${n}.json`), 'utf8'))
/** how many cards a board of these ops shows */
const derivedCards = (ops: Op[]) => [...derive(ops).nodes.values()].filter((n) => n.vis).length
/** a scratch folder for files a test writes and reads */
const scratch = () => mkdtempSync(path.join(tmpdir(), 'flutter-rec-'))
const setEnv = (app: ElectronApplication, k: string, v: string) =>
  app.evaluate((_e, [k, v]) => { process.env[k] = v }, [k, v] as const)
/** every card id on the open board */
const ids = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#world .n')].map((e) => e.dataset.id!))
async function write(page: Page, text: string): Promise<void> {
  await page.locator('#pen').click()
  await page.keyboard.type(text, { delay: 2 })
  await page.keyboard.press('Enter')
}

test.setTimeout(120000)

async function open(env: Record<string, string> = {}, profile?: string) {
  const l = await launchApp({ ...(profile ? { profile } : {}), env })
  const page = await l.app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForSelector('#root *')
  await page.waitForFunction(() => typeof window.__test?.loadOps === 'function')
  return { ...l, page, errors }
}

/** click a menu item the way the menu does (a script's click names no window: main uses the only one) */
const menu = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, id) => { Menu.getApplicationMenu()!.getMenuItemById(id)!.click() }, id)

async function waitForRest(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 20000 })
}

/** a synthetic pinch on the stage (a ctrl+wheel) */
const pinch = (page: Page, dy: number) =>
  page.evaluate((dy) => {
    document.querySelector('#stage')!.dispatchEvent(
      new WheelEvent('wheel', { deltaY: dy, ctrlKey: true, clientX: 450, clientY: 300, bubbles: true, cancelable: true })
    )
  }, dy)

/** a big board: eight questions of eight ideas each */
function bigBoard(): Op[] {
  const ops: Op[] = [{ t: 1, op: 'problem', text: 'A board large enough that the whole of it is small on screen' } as Op]
  let t = 2
  for (let q = 1; q <= 8; q++) {
    ops.push({ t: t++, op: 'question', id: 'q' + q, parent: 'P', text: 'Question number ' + q + ', with a few words on it?' } as Op)
    for (let i = 1; i <= 8; i++)
      ops.push({ t: t++, op: 'idea', id: `i${q}_${i}`, on: 'q' + q, kind: 'observation', text: `An observation ${i} on question ${q}, long enough to wrap onto a second line` } as Op)
  }
  return ops
}

test('View › Overview (⌘\\) glides out to the whole board and back; a pinch out after the overview continues from the current scale', async () => {
  const { app, page, errors, close } = await open()
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setContentSize(900, 600) })
  await page.evaluate((o) => window.__test!.loadOps(o), bigBoard())
  await waitForRest(page)
  const before = await page.evaluate(() => window.__test!.camera())
  await menu(app, 'overview')
  await waitForRest(page)
  const ov = await page.evaluate(() => window.__test!.camera())
  expect(ov.overview).toBe(true)
  expect(ov.s, 'the whole board sits below the person\'s usual zoom range').toBeLessThan(0.25)
  // every card inside the visible area
  const out = await page.evaluate(() => {
    const a = window.__test!.camera().area
    return [...document.querySelectorAll<HTMLElement>('#world .n')].filter((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && (r.left < a.x - 1 || r.top < a.y - 1 || r.right > a.x + a.w + 1 || r.bottom > a.y + a.h + 1)
    }).map((el) => el.dataset.id)
  })
  expect(out).toEqual([])
  // pinch in, then back out: the zoom follows both ways, out to the whole board
  await pinch(page, -30)
  const pinchedIn = (await page.evaluate(() => window.__test!.camera())).s
  expect(pinchedIn).toBeGreaterThan(ov.s * 1.2)
  await pinch(page, 15)
  const back = (await page.evaluate(() => window.__test!.camera())).s
  expect(back, 'pinching out after pinching in from the overview moves').toBeLessThan(pinchedIn * 0.9)
  for (let i = 0; i < 6; i++) await pinch(page, 15)
  expect((await page.evaluate(() => window.__test!.camera())).s).toBeCloseTo(ov.s, 4)
  // ⌘\ again: back to where the person was
  await menu(app, 'overview')
  await waitForRest(page)
  const after = await page.evaluate(() => window.__test!.camera())
  expect(after.overview).toBe(false)
  expect(Math.abs(after.x - before.x) + Math.abs(after.y - before.y)).toBeLessThan(1)
  expect(after.s).toBeCloseTo(before.s, 3)
  // on the board list the key does nothing
  await menu(app, 'boards')
  await page.waitForSelector('#boards')
  await menu(app, 'overview')
  expect((await page.evaluate(() => window.__test!.camera())).overview).toBe(false)
  expect(errors).toEqual([])
  await close()
})

test('File › Export Recording… writes the open board as {title, ops}, without undone ops', async () => {
  const { app, page, errors, close } = await open()
  const dir = scratch()
  const out = path.join(dir, 'board.json')
  await setEnv(app, 'FLUTTER_TEST_RECORDING_OUT', out)
  await page.evaluate((o) => window.__test!.loadOps(o), fixture('run-2').ops.slice(0, 12))
  await write(page, 'An example that is undone again before the export')
  await expect.poll(() => page.evaluate(() => document.querySelectorAll('#world .n').length)).toBeGreaterThan(3)
  await menu(app, 'undo')
  await write(page, 'An example that stays on the board')
  await menu(app, 'export-recording')
  await expect.poll(() => existsSync(out), { timeout: 5000 }).toBe(true)
  const rec = JSON.parse(readFileSync(out, 'utf8')) as { title: string; ops: Op[] }
  expect(Object.keys(rec)).toEqual(['title', 'ops'])
  expect(rec.title).toBe((fixture('run-2').ops.find((o) => o.op === 'problem') as { text: string }).text.replace(/\s+/g, ' ').trim())
  const texts = rec.ops.map((o) => (o as { text?: string }).text)
  expect(texts).toContain('An example that stays on the board')
  expect(texts).not.toContain('An example that is undone again before the export')
  expect(rec.ops[0].t).toBe(0)
  expect(rec.ops.slice(0, 12).map((o) => o.op)).toEqual(fixture('run-2').ops.slice(0, 12).map((o) => o.op))
  // on the board list there is nothing to export
  rmSync(out)
  await menu(app, 'boards')
  await page.waitForSelector('#boards')
  await menu(app, 'export-recording')
  await page.waitForTimeout(300)
  expect(existsSync(out)).toBe(false)
  expect(errors).toEqual([])
  await close()
  rmSync(dir, { recursive: true, force: true })
})

test('File › Open Recording… plays a recording onto a new board of one\'s own, at its pace; a bad file is refused', async () => {
  const { app, page, errors, close } = await open()
  const dir = scratch()
  const fx = fixture('run-2')
  const file = path.join(dir, 'run-2.json')
  writeFileSync(file, JSON.stringify({ title: fx.title, ops: fx.ops.slice(0, 20) }))
  await page.evaluate(() => { window.__test!.demoSpeed = 6 })
  await setEnv(app, 'FLUTTER_TEST_RECORDING_IN', file)
  await menu(app, 'open-recording')
  await expect(page.locator('#title')).toHaveText('Flutter · ' + fx.title.replace(/\s+/g, ' ').trim())
  // paced: the cards come one by one, not all at once
  const early = (await ids(page)).length
  await expect(page.locator('#bPlay')).toHaveCount(0, { timeout: 60000 })
  const all = await ids(page)
  expect(early).toBeLessThan(all.length)
  // the board is stored, under the recording's problem, and the person writes on it
  const boards = await page.evaluate(() => window.flutter.store.listBoards())
  expect(boards).toHaveLength(1)
  await write(page, 'My own line after the recording')
  await expect.poll(() => ids(page).then((x) => x.length)).toBe(all.length + 1)
  await menu(app, 'boards')
  await page.click(`#boards button.board[data-id="${boards[0].id}"]`)
  await expect.poll(() => ids(page).then((x) => x.length)).toBe(all.length + 1)
  // a file that is not a recording: refused, nothing opens
  const badFile = path.join(dir, 'bad.json')
  writeFileSync(badFile, JSON.stringify({ title: 'x', ops: [{ op: 'problem' }] }))
  await setEnv(app, 'FLUTTER_TEST_RECORDING_IN', badFile)
  await menu(app, 'open-recording')
  await page.waitForTimeout(400)
  expect((await page.evaluate(() => window.flutter.store.listBoards())).length).toBe(1)
  expect(errors).toEqual([])
  await close()
  rmSync(dir, { recursive: true, force: true })
})

test('replay run-8, then type: no id collision', async () => {
  const { app, page, errors, close } = await open()
  const dir = scratch()
  const fx = fixture('run-8')
  const file = path.join(dir, 'run-8.json')
  writeFileSync(file, JSON.stringify(fx))
  await page.evaluate(() => { window.__test!.demoSpeed = 20 })
  await setEnv(app, 'FLUTTER_TEST_RECORDING_IN', file)
  await menu(app, 'open-recording')
  await expect(page.locator('#bPlay')).toBeVisible()
  await expect(page.locator('#bPlay')).toHaveCount(0, { timeout: 90000 })
  const used = new Set(fx.ops.flatMap((o) => (o.op === 'idea' || o.op === 'question' ? [o.id] : [])))
  const before = await ids(page)
  await write(page, 'What if the list is empty?')
  await write(page, 'For example an empty list has no cycle at all')
  await expect.poll(() => ids(page).then((x) => x.length)).toBe(before.length + 2)
  const fresh = (await ids(page)).filter((id) => !before.includes(id))
  expect(fresh).toHaveLength(2)
  for (const id of fresh) expect(used.has(id), `${id} is new`).toBe(false)
  expect(new Set(await ids(page)).size).toBe((await ids(page)).length)
  expect(errors).toEqual([])
  await close()
  rmSync(dir, { recursive: true, force: true })
})

test('My board after a demo from an unsaved board opens a fresh board, not the list', async () => {
  const { app, page, errors, close } = await open()
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await page.evaluate(() => { window.__test!.demoSpeed = 20; window.__test!.demoOps = 6 })
  await menu(app, 'open-demo')
  await expect(page.locator('#bBack')).toBeVisible()
  await page.click('#bBack')
  await expect(page.locator('#boards')).toHaveCount(0)
  await page.waitForSelector('.penwrap[data-ready="1"]')
  // a fresh, empty board that writes like any other
  expect(await ids(page)).toEqual([])
  await write(page, 'Why do bubbles in a glass rise in straight lines?')
  await expect.poll(() => ids(page)).toEqual(['P'])
  expect((await page.evaluate(() => window.flutter.store.listBoards())).length).toBe(1)
  expect(errors).toEqual([])
  await close()
})

test('redo does not count as new for the camera hold', async () => {
  const { app, page, errors, close } = await open()
  await page.evaluate((o) => window.__test!.loadOps(o), fixture('run-2').ops.slice(0, 12))
  await waitForRest(page)
  await write(page, 'For example n = 4: 1 + 2 + 3 + 4 = 10, and 4 · 5 / 2 = 10')
  await waitForRest(page)
  await menu(app, 'undo')
  await waitForRest(page)
  // the person pans far away: the camera is theirs
  await page.evaluate(() => {
    document.querySelector('#stage')!.dispatchEvent(new WheelEvent('wheel', { deltaX: 4000, deltaY: 3000, clientX: 500, clientY: 400, bubbles: true, cancelable: true }))
  })
  const held = await page.evaluate(() => window.__test!.camera())
  expect(held.hold).toBe(true)
  // redo brings the card back off-screen: no new work, so the hold stays and the camera does not move
  await menu(app, 'redo')
  await waitForRest(page)
  await page.waitForTimeout(300)
  const after = await page.evaluate(() => window.__test!.camera())
  expect(after.hold).toBe(true)
  expect(Math.abs(after.x - held.x) + Math.abs(after.y - held.y) + Math.abs(after.s - held.s)).toBeLessThan(0.5)
  expect(errors).toEqual([])
  await close()
})

test('delete a board asks first and moves it to a 30-day trash', async () => {
  // one profile for both launches (a launch given a profile leaves it in place)
  const profile = mkdtempSync(path.join(tmpdir(), 'flutter-test-'))
  const { app, page, errors, close } = await open({}, profile)
  await page.evaluate((o) => window.__test!.loadOps(o), fixture('run-2').ops.slice(0, 10))
  await page.evaluate((o) => window.__test!.loadOps(o), fixture('run-8').ops.slice(0, 10))
  await menu(app, 'boards')
  await expect(page.locator('#boards button.board')).toHaveCount(2)
  const [keep, gone] = await page.evaluate(() => window.flutter.store.listBoards().then((b) => b.map((x) => x.id)))
  // delete asks first: "Keep it" keeps it
  await page.locator(`#boards li:has(button.board[data-id="${gone}"])`).hover()
  await page.click(`#boards button.del[data-id="${gone}"]`)
  await expect(page.locator('#boards .ask')).toContainText('to the trash? It is kept there for 30 days.')
  await page.click('#boards .ask button.no')
  await expect(page.locator('#boards button.board')).toHaveCount(2)
  await expect(page.locator('#bTrash')).toHaveCount(0)
  // asked and confirmed: off the list, into the trash, kept whole
  await page.click(`#boards button.del[data-id="${gone}"]`)
  await page.click('#boards .ask button.yes')
  await expect(page.locator('#boards button.board')).toHaveCount(1)
  await expect(page.locator(`#boards button.board[data-id="${keep}"]`)).toBeVisible()
  await expect(page.locator('#bTrash')).toHaveText('Trash · 1')
  await page.click('#bTrash')
  await expect(page.locator('.trash-list li')).toContainText('30 days left')
  // it survives a quit, still in the trash
  await close()
  const again = await open({}, profile)
  const p2 = again.page
  await expect(p2.locator('#boards button.board')).toHaveCount(1)
  await expect(p2.locator('#bTrash')).toHaveText('Trash · 1')
  // restored as it was: its cards back
  await p2.click('#bTrash')
  await p2.click(`.trash-list button.restore[data-id="${gone}"]`)
  await expect(p2.locator('#boards button.board')).toHaveCount(2)
  await expect(p2.locator('#bTrash')).toHaveCount(0)
  await p2.click(`#boards button.board[data-id="${gone}"]`)
  await expect.poll(() => ids(p2).then((x) => x.length)).toBe(derivedCards(fixture('run-8').ops.slice(0, 10)))
  expect(errors).toEqual([])
  expect(again.errors).toEqual([])
  await again.close()
  rmSync(profile, { recursive: true, force: true })
})

test('the TopBar title shows the board title', async () => {
  const { page, errors, close } = await open()
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await expect(page.locator('#title')).toHaveText('Flutter')
  await write(page, 'Why does a  ball thrown up take as long to rise as to fall?')
  await expect(page.locator('#title')).toHaveText('Why does a ball thrown up take as long to rise as to fall?')
  await page.evaluate((o) => window.__test!.loadOps(o), fixture('run-8').ops.slice(0, 6))
  const p = (fixture('run-8').ops.find((o) => o.op === 'problem') as { text: string }).text.replace(/\s+/g, ' ').trim()
  await expect(page.locator('#title')).toHaveText(p)
  expect(errors).toEqual([])
  await close()
})

test('the refuted card gets the grey strike, not red', async () => {
  const { page, errors, close } = await open()
  await page.evaluate((o) => window.__test!.loadOps(o), [
    { t: 1, op: 'problem', text: 'Is every odd number prime?' },
    { t: 2, op: 'idea', id: 'i1', on: 'P', kind: 'conjecture', text: 'Every odd number above 1 is prime' },
    { t: 3, op: 'idea', id: 'i2', on: 'P', kind: 'counter', text: '9 = 3 · 3 is odd and not prime' },
    { t: 4, op: 'rel', a: 'i2', b: 'i1', t2: 'refutes' }
  ] as Op[])
  await expect(page.locator('.n[data-id="i1"]')).toHaveClass(/refuted/)
  const st = await page.evaluate(() => {
    const css = getComputedStyle(document.documentElement)
    const probe = document.createElement('i')
    document.body.appendChild(probe)
    const col = (v: string) => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color }
    const r = { ink3: col('--ink3'), red: col('--red'), ink: col('--ink') }
    probe.remove()
    const card = document.querySelector('.n[data-id="i1"]')!
    const tx = getComputedStyle(card.querySelector('.tx')!)
    return {
      ...r, red0: css.getPropertyValue('--red'),
      line: tx.textDecorationLine, lineColor: tx.textDecorationColor,
      glyph: getComputedStyle(card.querySelector('.g')!).color,
      label: getComputedStyle(card.querySelector('.k')!, '::after').color,
      labelText: getComputedStyle(card.querySelector('.k')!, '::after').content
    }
  })
  expect(st.line).toBe('line-through')
  expect(st.lineColor).toBe(st.ink3)
  expect(st.glyph).not.toBe(st.red)
  expect(st.label).toBe(st.ink3)
  expect(st.labelText).toBe('" · refuted"')
  expect(errors).toEqual([])
  await close()
})

test('lines in two weights: a hovered card\'s side links show at full weight, and fade again when the pointer leaves', async () => {
  const { page, errors, close } = await open()
  await page.evaluate((o) => window.__test!.loadOps(o), [
    { t: 1, op: 'problem', text: 'Two sum: which two numbers add to the target?' },
    { t: 2, op: 'question', id: 'q1', parent: 'P', text: 'What does a small example show?' },
    { t: 3, op: 'idea', id: 'i1', on: 'q1', kind: 'example', text: '[2, 7, 11, 15], target 9: 2 and 7' },
    { t: 4, op: 'idea', id: 'i2', on: 'P', kind: 'attempt', text: 'Keep a dictionary of what each number still needs' },
    { t: 5, op: 'rel', a: 'i2', b: 'i1', t2: 'uses' }
  ] as Op[])
  await waitForRest(page)
  await page.mouse.move(5, 300)
  // the ink on the lines' canvas (Chromium may move the canvas off the GPU after a read, which changes its
  // anti-aliasing a little: the sums are compared with a tolerance)
  const ink = () => page.evaluate(() => {
    const c = document.getElementById('links') as HTMLCanvasElement
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    let sum = 0
    for (let i = 3; i < d.length; i += 4) sum += d[i]
    return sum
  })
  const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const hovered = () => page.evaluate(() => document.getElementById('stage')!.dataset.hover ?? null)
  await frames()
  const faint = await ink()
  const box = (await page.locator('.n[data-id="i2"]').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await frames()
  expect(await hovered()).toBe('i2')
  const lit = await ink()
  expect(lit, 'hovering the card draws its uses line at full weight').toBeGreaterThan(faint * 1.1)
  await page.mouse.move(5, 300)
  await frames()
  expect(await hovered()).toBeNull()
  const left = await ink()
  expect(left, 'the pointer left: faint again').toBeLessThan(lit * 0.95)
  expect(Math.abs(left - faint) / faint).toBeLessThan(0.04)
  expect(errors).toEqual([])
  await close()
})

test('the Pen\'s slim line finds ↵ and ◇ in a font its stack names (no system fallback search on the first key)', async () => {
  const { page, errors, close } = await open()
  await page.evaluate((o) => window.__test!.loadOps(o), fixture('run-2').ops.slice(0, 6))
  await page.locator('#pen').click()
  await page.keyboard.type('For example n = 3')
  await expect(page.locator('#lands .ent')).toHaveText('Enter ↵')
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument', { depth: -1 })
  const fontsOf = async (sel: string) => {
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel })
    // the text node under the element
    const { node } = await cdp.send('DOM.describeNode', { nodeId, depth: 2 })
    const text = (node.children ?? []).find((c) => c.nodeType === 3)
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId: text ? (await cdp.send('DOM.pushNodesByBackendIdsToFrontend', { backendNodeIds: [text.backendNodeId] })).nodeIds[0] : nodeId })
    const family = (await page.evaluate((s) => getComputedStyle(document.querySelector(s)!).fontFamily, sel)).split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, '').toLowerCase())
    return { fonts: fonts.map((f) => f.familyName), family }
  }
  for (const sel of ['#lands .ent', '#lands .k']) {
    const { fonts, family } = await fontsOf(sel)
    console.log(sel, JSON.stringify(fonts), JSON.stringify(family))
    expect(fonts.length).toBeGreaterThan(0)
    // every glyph comes from a family the stack names (a system font the stack names counts; macOS: Lucida Grande)
    for (const f of fonts) expect(family.some((n) => f.toLowerCase().startsWith(n)), `${sel}: ${f} is named in ${family.join(', ')}`).toBe(true)
  }
  expect(errors).toEqual([])
  await close()
})
