/**
 * The empty-box Pen and the code editor end to end (Plan 3 Task 4a), on this Mac's own python3, in quiet test mode:
 *  - the Pen shows only the text box and, as you write, one slim line saying what the line lands as and where;
 *    "draw …" opens the sketch panel; no kind chip, no `on "…"` label, no hint line;
 *  - a line that reads as code grows the Pen into the editor (⌘E too): indent rules, ⌘↵ runs in place;
 *  - an error keeps the code in the Pen with its line underlined and one message; a clean run places one card with
 *    its output; ⌘⇧↵ places a failing one on purpose;
 *  - the run panel's checks come from the learner's own cards;
 *  - editing a card makes a new version on a clean run and folds the earlier one (`1 earlier version`);
 *  - Esc tucks the editor away under the Pen, a click opens it again; ⌘/ asks Flutter for a hint, and his prompt
 *    carries the failed runs (never a fix).
 */
import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { launchApp, menuClick } from './support/launch'

test.setTimeout(120000)

const pen = (page: Page) => page.locator('#pen')
const cm = (page: Page) => page.locator('.codebox .cm-content')
const editorText = (page: Page) => page.evaluate(() => {
  const v = (document.querySelector('.codebox .cm-content') as HTMLElement & { cmView?: { view: { state: { doc: { toString(): string } } } } })
  return [...v.querySelectorAll('.cm-line')].map((l) => l.textContent).join('\n')
})

async function write(page: Page, text: string): Promise<void> {
  await pen(page).click()
  await page.keyboard.type(text)
  await page.keyboard.press('Enter')
}

/** the code typed into the editor line by line, the way a person does (Enter keeps the indent: lines are given
 *  without their leading spaces, `<` dedents by one level) */
async function typeCode(page: Page, lines: string[]): Promise<void> {
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i]
    // a Backspace in the leading spaces takes one indent unit (4 spaces)
    while (l.startsWith('<')) {
      await page.keyboard.press('Backspace')
      l = l.slice(1)
    }
    await page.keyboard.type(l)
    if (i < lines.length - 1) await page.keyboard.press('Enter')
  }
}

async function launch(env: Record<string, string> = {}) {
  const { app, profile, close } = await launchApp({ env })
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForSelector('#root *')
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  return { app, page, profile, errors, close }
}

test('the Pen shows only the text box', async () => {
  const { page, errors, close } = await launch()
  // no kind chip, no `on "…"` label, no hint line: an empty box, and no slim line until there is something to say
  await expect(page.locator('#kind')).toHaveCount(0)
  await expect(page.locator('#on')).toHaveCount(0)
  await expect(page.locator('#hint')).toHaveCount(0)
  await expect(page.locator('#lands')).toHaveCount(0)
  await expect(pen(page)).toHaveAttribute('placeholder', 'Write what you want to understand or solve…')

  await pen(page).click()
  await page.keyboard.type('Score a Wordle guess')
  await expect(page.locator('#lands')).toHaveText('becomes the problemEnter ↵')
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.problem')).toHaveCount(1)
  await expect(page.locator('#lands')).toHaveCount(0)

  // as you write, the slim line says what it lands as and where, before Enter
  await pen(page).click()
  await page.keyboard.type('How do I score a guess?')
  await expect(page.locator('#lands')).toContainText('opens ○ a new question from the problem · your next lines go under it')
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.q')).toHaveCount(1)
  await page.keyboard.type('e.g. secret CRANE, guess TRACE = .GGYG')
  await expect(page.locator('#lands')).toContainText('lands as ◇ example under How do I score a guess?')
  await expect(page.locator('#lands .k')).toHaveText('◇ example')
  await expect(page.locator('#lands .q')).toHaveText('How do I score a guess?')
  // words get the full width and no side panel
  await expect(page.locator('.pen .side, #drawp, #runp')).toHaveCount(0)
  // "Enter ↵" on the line places it, as Enter does
  await page.locator('#lands .ent').click()
  await expect(page.locator('.n.card.example')).toHaveCount(1)

  // "draw …": a side panel sketches from the learner's words
  await pen(page).click()
  await page.keyboard.type('draw the array [3, 1, 2]')
  await expect(page.locator('#drawp')).toBeVisible()
  await expect(page.locator('#drawp .lb')).toHaveText('lands as')
  await expect(page.locator('#drawp svg.ink')).toHaveCount(1)
  await expect(page.locator('#lands')).toContainText('lands as ◫ diagram under How do I score a guess?')
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.card.diagram')).toHaveCount(1)
  await expect(page.locator('#drawp')).toHaveCount(0)

  // Shift+Enter breaks a line of words; it stays words (no editor)
  await pen(page).click()
  await page.keyboard.type('greens first')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('then yellows')
  await expect(page.locator('.penwrap')).toHaveAttribute('data-mode', 'words')
  await expect(page.locator('#lands')).toContainText('observation')
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.card.observation')).toHaveCount(1)

  expect(errors).toEqual([])
  await close()
})

test('indent rules, ⌘↵ runs in place, and an error keeps the code in the Pen with the line underlined', async () => {
  const { page, errors, close } = await launch()
  await write(page, 'Make a lookup table')
  await write(page, 'How do I fill it?')

  // a line that reads as code: the Pen grows into the editor, carrying it
  await pen(page).click()
  await page.keyboard.type('def f(a):')
  await expect(page.locator('.penwrap')).toHaveAttribute('data-mode', 'code')
  await expect(page.locator('.codebox')).toBeVisible()
  await expect(cm(page)).toBeFocused()
  await expect(page.locator('.codebox .bar .piece')).toHaveText('f')
  await expect(page.locator('#runp')).toContainText('not run yet')
  // Enter keeps the indent (4 more after a colon); Tab inserts 4 spaces
  await page.keyboard.press('Enter')
  await page.keyboard.type('seen = {}')
  await page.keyboard.press('Enter')
  await page.keyboard.type('for x in a:')
  await page.keyboard.press('Enter')
  await page.keyboard.type('sen[x] = 1')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Backspace') // one indent unit
  await page.keyboard.type('return seen')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('print(f([1]))')
  expect(await editorText(page)).toBe('def f(a):\n    seen = {}\n    for x in a:\n        sen[x] = 1\n    return seen\nprint(f([1]))')

  // ⌘↵ runs it in place: the plain error on its line, nothing more; no card
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('#runerr')).toHaveText("line 4 · NameError: name 'sen' is not defined", { timeout: 10000 })
  await expect(page.locator('#runp')).toContainText('fix it here; it goes on the board once it runs')
  await expect(page.locator('#runp')).not.toContainText('Did you mean')
  await expect(page.locator('.codebox .cm-errline')).toHaveCount(1)
  await expect(page.locator('.codebox .cm-errline')).toHaveText('        sen[x] = 1')
  await expect(page.locator('.n.card.code')).toHaveCount(0)
  // Enter on an empty last line runs it again: still an error, still no card
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(1500)
  await expect(page.locator('#runerr')).toBeVisible()
  await expect(page.locator('.n.card.code')).toHaveCount(0)
  await expect(page.locator('.penwrap')).toHaveAttribute('data-mode', 'code')

  // fix it: the underline goes as soon as the code changes; Enter on the empty last line runs and places it
  await page.locator('.codebox .cm-errline').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('End')
  await page.keyboard.press('Shift+Home')
  await page.keyboard.type('seen[x] = 1')
  await expect(page.locator('.codebox .cm-errline')).toHaveCount(0)
  await page.keyboard.press('Meta+End')
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.card.code')).toHaveCount(1, { timeout: 10000 })
  await expect(page.locator('.n.card.code .out')).toHaveText('{1: 1}')
  await expect(page.locator('.penwrap')).toHaveAttribute('data-mode', 'words')
  await expect(pen(page)).toBeFocused()

  expect(errors).toEqual([])
  await close()
})

test('a clean run places one card with its output; its checks come from the learner\'s own cards', async () => {
  const { page, errors, close } = await launch()
  await write(page, 'Square numbers')
  await write(page, 'What does sq give?')
  // the learner's own example writes a check
  await write(page, 'e.g. sq(3) = 9')
  await write(page, 'but sq(4) = 15 surely')
  await expect(page.locator('.n.card')).toHaveCount(2)

  await pen(page).click()
  await page.keyboard.press('Meta+e') // ⌘E opens the editor
  await expect(page.locator('.codebox')).toBeVisible()
  await typeCode(page, ['def sq(x):', 'return x * x', '<for k in range(3):', 'print(sq(k))'])
  // before a run: the checks from their cards, named as theirs
  await expect(page.locator('#runp .checks')).toContainText('checks from your cards')
  await expect(page.locator('#runp .chk')).toHaveCount(2)
  await expect(page.locator('#runp .chk').first()).toContainText('sq(3) → 9your example')
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('#runp pre.out')).toHaveText('0\n1\n4', { timeout: 10000 })
  await expect(page.locator('#runp .chk.ok')).toContainText('✓ sq(3) → 9')
  // the counter's check fails: shown red, with what their card says; it is not a reason to keep the code
  await expect(page.locator('#runp .chk.no')).toContainText('✗ sq(4) → 16your counter says 15')
  await expect(page.locator('#runp .put')).toHaveText('Put sq on the board ↵')
  await expect(page.locator('.n.card.code')).toHaveCount(0)
  // Enter on the empty last line places it: one card, with its output, and the run is not repeated
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.card.code')).toHaveCount(1)
  await expect(page.locator('.n.card.code .out')).toHaveText('0\n1\n4')
  await expect(page.locator('.n.card.code pre b.c-kw').first()).toHaveText('def')
  // their counter's check failed on their code: the red pen (Plan 3 Task 3) underlines the line that defines sq and
  // names the card it came from
  await expect(page.locator('.n.card.code pre span.redl')).toHaveCount(1)
  await expect(page.locator('.n.card.code pre span.redl')).toHaveText('def sq(x):')
  await expect(page.locator('#fnow .thought.red')).toContainText('your counter: sq(4) gives 16; your card says 15')
  // stored: idea, run, out and the red pen on one step, with what ran and what it gave
  const ops = await page.evaluate(async () => {
    const [b] = await window.flutter.store.listBoards()
    return (await window.flutter.store.loadBoard(b.id)).map((s) => ({ step: s.step, op: s.op }))
  })
  const last = ops.slice(-4)
  expect(last.map((o) => o.op.op)).toEqual(['idea', 'run', 'out', 'redpen'])
  expect(new Set(last.map((o) => o.step)).size).toBe(1)
  expect(last[3].op).toMatchObject({ test: 'sq(4)', result: '16', want: '15', line: 'def sq(x):' })
  expect(errors).toEqual([])
  await close()
})

test('⌘⇧↵ places a failing card; editing makes a version and folds 1 earlier', async () => {
  const { page, errors, close } = await launch()
  await write(page, 'Double a number')
  await pen(page).click()
  await page.keyboard.type('def dbl(x):')
  await expect(page.locator('.codebox')).toBeVisible()
  await typeCode(page, ['', 'return x + y', '<print(dbl(2))'])
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('#runerr')).toHaveText("line 2 · NameError: name 'y' is not defined", { timeout: 10000 })
  await expect(page.locator('#runp .keys')).toHaveText('⌘⇧↵ places it anyway')
  // placed on purpose: the card carries its failing run, red
  await page.keyboard.press('Meta+Shift+Enter')
  await expect(page.locator('.n.card.code')).toHaveCount(1)
  const v1 = (await page.locator('.n.card.code').getAttribute('data-id'))!
  await expect(page.locator('.n.card.code .out.err')).toHaveText("NameError: name 'y' is not defined")

  // edit it: the editor opens on its code, as its next version
  await page.locator(`.n[data-id="${v1}"] button.edit`).click()
  await expect(page.locator('.codebox')).toBeVisible()
  await expect(page.locator('.codebox .bar .ver')).toHaveText('v2')
  expect(await editorText(page)).toBe('def dbl(x):\n    return x + y\nprint(dbl(2))')
  // a run that still fails keeps v1 on the board
  await page.locator('.codebox .cm-line').nth(1).click()
  await page.keyboard.press('End')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('z')
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('#runerr')).toContainText('NameError', { timeout: 10000 })
  await expect(page.locator('#runp')).toContainText('the board keeps v1 until this runs')
  await expect(page.locator('.n.card.code')).toHaveCount(1)
  // fixed: a clean run, then Enter on an empty last line places v2; v1 folds behind it
  await page.keyboard.press('Backspace')
  await page.keyboard.type('x')
  await page.keyboard.press('Meta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  // a clean edit asks once (Plan 3 Task 4b): a small fix or a new idea; Enter takes the new idea
  await expect(page.locator('#choice')).toBeVisible({ timeout: 10000 })
  await expect(page.locator('.codebox .bar .ver')).toHaveText('v1 → ?')
  await page.keyboard.press('Enter')
  await expect(page.locator(`.n[data-id="${v1}"]`)).toHaveCount(0, { timeout: 10000 })
  await expect(page.locator('.n.card.code')).toHaveCount(1)
  const v2 = page.locator('.n.card.code')
  await expect(v2.locator('.out')).toHaveText('4')
  await expect(v2.locator('button.vers')).toHaveText('1 earlier version')
  // the earlier versions open inside the card, one line each, and fold again
  const h0 = await v2.evaluate((e) => e.getBoundingClientRect().height)
  await v2.locator('button.vers').click()
  await expect(v2.locator('.vlist .v')).toHaveCount(1)
  await expect(v2.locator('.vlist .v')).toContainText('v1def dbl(x):')
  await expect(v2.locator('.vlist .vo.err')).toHaveText("NameError: name 'y' is not defined")
  await expect.poll(() => v2.evaluate((e) => e.getBoundingClientRect().height)).toBeGreaterThan(h0)
  await v2.locator('button.vers').click()
  await expect(v2.locator('.vlist')).toHaveCount(0)
  // one more version: 2 earlier versions
  await v2.locator('button.edit').click()
  await page.keyboard.press('Meta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('print(dbl(5))')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(page.locator('#choice')).toBeVisible({ timeout: 10000 })
  await page.locator('#newv').click()
  await expect(page.locator('.n.card.code button.vers')).toHaveText('2 earlier versions', { timeout: 10000 })
  await expect(page.locator('.n.card.code .out')).toHaveText('4\n10')
  expect(errors).toEqual([])
  await close()
})

test('Esc tucks the editor away and a click opens it again; ⌘/ asks Flutter for a hint, and he sees the failed runs', async () => {
  const { app, page, profile, errors, close } = await launch()
  await write(page, 'Count the letters of a word')
  await pen(page).click()
  await page.keyboard.type('def count(w):')
  await typeCode(page, ['', 'return len(wrd)', '<print(count("abc"))'])
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('#runerr')).toHaveText("line 2 · NameError: name 'wrd' is not defined", { timeout: 10000 })
  // Esc: the editor folds to one line under the Pen, keeping its code and its run
  await page.keyboard.press('Escape')
  await expect(page.locator('.codebox')).toHaveCount(0)
  await expect(page.locator('#tucked')).toContainText('count · 3 lines · an error')
  await expect(pen(page)).toBeFocused()
  // ⌘/ asks Flutter for a hint: his prompt has the failed run, as context, never to fix
  await page.keyboard.press('Meta+/')
  await expect.poll(() => {
    try {
      const log = readFileSync(path.join(profile, 'logs', 'calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { role: string; prompt: string })
      return log.some((c) => c.role === 'coach' && c.prompt.includes('asked for ONE hint') &&
        c.prompt.includes("Runs in the editor that failed (not on the board; the learner is fixing them: never write, name or hint the fix):\n- line 2 · NameError: name 'wrd' is not defined, in:"))
    } catch { return false }
  }, { timeout: 10000 }).toBe(true)
  // the tucked line opens it again, where it was, the error still underlined
  await page.locator('#tucked').click()
  await expect(page.locator('.codebox')).toBeVisible()
  expect(await editorText(page)).toBe('def count(w):\n    return len(wrd)\nprint(count("abc"))')
  await expect(page.locator('.codebox .cm-errline')).toHaveCount(1)
  // ⌘E tucks it too, and opens it again
  await page.keyboard.press('Meta+e')
  await expect(page.locator('#tucked')).toBeVisible()
  await page.keyboard.press('Meta+e')
  await expect(page.locator('.codebox')).toBeVisible()
  // undo inside the editor undoes the code, not the board
  await page.keyboard.type('x')
  await page.keyboard.press('Meta+z')
  await page.waitForTimeout(200)
  expect(await editorText(page)).toBe('def count(w):\n    return len(wrd)\nprint(count("abc"))')
  await expect(page.locator('.n.problem')).toHaveCount(1)
  // another board starts the Pen afresh: no editor, nothing tucked
  await menuClick(app, 'new-problem')
  await expect(page.locator('.codebox')).toHaveCount(0)
  await expect(page.locator('#tucked')).toHaveCount(0)
  expect(errors).toEqual([])
  await close()
})

test('typeInto still types into the editor during replays', async () => {
  const { page, errors, close } = await launch()
  await write(page, 'a problem')
  await page.evaluate(() => (window as any).__test.typeInto('def f(a):\n    return a', 'attempt', undefined, () => Promise.resolve()))
  await expect(page.locator('.codebox')).toBeVisible()
  expect(await editorText(page)).toBe('def f(a):\n    return a')
  await page.evaluate(() => (window as any).__test.typeInto('why?', 'question', undefined, () => Promise.resolve()))
  await expect(page.locator('.codebox')).toHaveCount(0)
  await expect(pen(page)).toHaveValue('why?')
  expect(errors).toEqual([])
  await close()
})

test('opening the editor on a card low in the view: one glide brings it clear above the grown editor', async () => {
  const { page, errors, close } = await launch()
  await write(page, 'Square numbers')
  await pen(page).click()
  await page.keyboard.type('def sq(x):')
  await typeCode(page, ['', 'return x * x', '<print(sq(3))'])
  await page.keyboard.press('Meta+Shift+Enter')
  await expect(page.locator('.n.card.code')).toHaveCount(1)
  const id = (await page.locator('.n.card.code').getAttribute('data-id'))!
  const rest = async () => {
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 15000 })
  }
  const where = () => page.evaluate((id) => {
    const c = document.querySelector(`.n[data-id="${id}"]`)!.getBoundingClientRect()
    return { top: c.top, bottom: c.bottom, pen: document.querySelector('.penwrap')!.getBoundingClientRect().top }
  }, id)
  await rest()
  // the person pans the card down until it sits just above the (one-line) Pen: in view now, but the editor would cover it
  const a = await where()
  await page.evaluate((dy) => {
    document.querySelector('#stage')!.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, bubbles: true, cancelable: true }))
  }, -(a.pen - 12 - a.bottom))
  await rest()
  const b = await where()
  expect(b.bottom).toBeLessThanOrEqual(b.pen)
  expect(b.bottom).toBeGreaterThan(b.pen - 60)
  // edit: the editor grows the Pen; the camera glides once so the card is whole and clear above it
  await page.locator(`.n[data-id="${id}"] button.edit`).click()
  await expect(page.locator('.codebox')).toBeVisible()
  await page.waitForTimeout(500)
  await rest()
  const c = await where()
  expect(c.pen).toBeLessThan(b.pen - 60) // the editor is taller than the Pen was
  expect(c.bottom).toBeLessThanOrEqual(c.pen)
  expect(c.top).toBeGreaterThanOrEqual(48)
  expect(await page.evaluate(() => window.__test!.camera().subject)).toBe(id)
  expect(errors).toEqual([])
  await close()
})
