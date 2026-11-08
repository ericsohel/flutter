import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { launchApp } from './support/launch'

async function waitForRest(page: Page): Promise<void> {
  // two frames first: a change made just now has not yet cleared a data-rest="1" left from before it
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 15000 })
}

async function launch() {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForLoadState('domcontentloaded')
  // the window opens under the person's real pointer: their trackpad must not pan the board mid-test (keys stay live)
  await page.evaluate(() => {
    // (a test's own synthetic wheel still reaches the stage)
    for (const t of ['wheel', 'dblclick']) addEventListener(t, (e) => { if (e.isTrusted) e.stopImmediatePropagation() }, { capture: true })
  })
  // the Pen is ready once a board is open
  // the board list comes first: start a new problem
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  return { app, page, errors, close }
}

const pen = (page: Page) => page.locator('#pen')
/** click Edit › Undo / Redo the way the menu does (a script's click names no window: main uses the only one) */
const menu = (app: ElectronApplication, id: 'undo' | 'redo') =>
  app.evaluate(({ Menu }, id) => { Menu.getApplicationMenu()!.getMenuItemById(id)!.click() }, id)
const penHeight = (page: Page) => pen(page).evaluate((e) => (e as HTMLElement).offsetHeight)

/** the card's screen box is inside the visible area: clear of the top bar, the Pen and Flutter's margin */
const inView = (page: Page, id: string) =>
  page.evaluate((id) => {
    const area = { x0: 0, y0: 64, x1: innerWidth - (innerWidth > 760 ? 310 : 0), y1: innerHeight - 140 }
    const r = document.querySelector(`.n[data-id="${id}"]`)!.getBoundingClientRect()
    return r.left >= area.x0 && r.top >= area.y0 && r.right <= area.x1 && r.bottom <= area.y1
      ? 'in'
      : `out ${r.left.toFixed(0)},${r.top.toFixed(0)},${r.right.toFixed(0)},${r.bottom.toFixed(0)}`
  }, id)

async function write(page: Page, text: string): Promise<void> {
  await pen(page).click()
  await page.keyboard.type(text)
  await page.keyboard.press('Enter')
}

test('the Pen places a problem, then a question that becomes the target; Edit › Undo / Redo (⌘Z / ⇧⌘Z) undo and redo the step', async () => {
  const { app, page, errors, close } = await launch()
  await expect(page.locator('#kind')).toHaveText('problem')

  await write(page, 'Two sum: find two numbers in an array that add up to a target')
  await expect(page.locator('.n.problem')).toHaveCount(1)
  await expect(page.locator('.n.problem .tx')).toHaveText('Two sum: find two numbers in an array that add up to a target')
  await expect(pen(page)).toHaveValue('')
  await expect(page.locator('#on')).toHaveText('on the problem')

  await write(page, 'what am i asked?')
  const q = page.locator('.n.q')
  await expect(q).toHaveCount(1)
  await expect(q.locator('.qt')).toHaveText('What am I asked?')
  await expect(q).toHaveClass(/\bsel\b/)
  await expect(page.locator('#on')).toHaveText('on “What am I asked?”')
  const qid = await q.getAttribute('data-id')

  // the camera shows the new card, outside the keep-out zones
  await waitForRest(page)
  expect(await inView(page, qid!)).toBe('in')
  expect(await inView(page, 'P')).toBe('in')

  // the Pen has focus and is empty: Undo (the menu item ⌘Z fires) undoes the board's step, Redo redoes it
  await expect(pen(page)).toBeFocused()
  await menu(app, 'undo')
  await expect(page.locator('.n.q')).toHaveCount(0)
  await expect(page.locator('#on')).toHaveText('on the problem')
  await expect(page.locator('#hint')).toContainText('Undone.')
  await expect(pen(page)).toHaveValue('')
  await menu(app, 'redo')
  await expect(page.locator('.n.q')).toHaveCount(1)
  await expect(page.locator('#hint')).toHaveText('Redone.')

  // the Pen does not have focus: the board's undo too
  await pen(page).evaluate((e) => (e as HTMLElement).blur())
  await menu(app, 'undo')
  await expect(page.locator('.n.q')).toHaveCount(0)
  await menu(app, 'redo')
  await expect(page.locator('.n.q')).toHaveCount(1)

  expect(errors).toEqual([])
  await close()
})

test('⌘Z while the Pen has text undoes the text, not the board (native keys and Edit › Undo)', async () => {
  const { app, page, errors, close } = await launch()
  await write(page, 'a problem')
  await write(page, 'why?')
  await expect(page.locator('.n.q')).toHaveCount(1)

  await pen(page).click()
  await page.keyboard.type('abc')
  await expect(pen(page)).toHaveValue('abc')
  await page.keyboard.press('Meta+z')
  await expect(pen(page)).not.toHaveValue('abc')
  await page.waitForTimeout(300)
  await expect(page.locator('.n.q')).toHaveCount(1)
  await expect(page.locator('.n.problem')).toHaveCount(1)

  // Edit › Undo (what ⌘Z fires) with text in the Pen undoes the text, never the board; Redo brings the text back
  await pen(page).fill('')
  await page.keyboard.type('xyz')
  await expect(pen(page)).toHaveValue('xyz')
  await menu(app, 'undo')
  await expect(pen(page)).not.toHaveValue('xyz')
  await page.waitForTimeout(300)
  await expect(page.locator('.n.q')).toHaveCount(1)
  await menu(app, 'redo')
  await expect(pen(page)).toHaveValue('xyz')
  await expect(page.locator('.n.q')).toHaveCount(1)

  expect(errors).toEqual([])
  await close()
})

test('the Pen: the chip cycles, Shift+Enter breaks a line, code takes Enter and ⌘Enter places, Tab indents, height stays calm', async () => {
  const { page, errors, close } = await launch()
  await write(page, 'a problem')
  const h0 = await penHeight(page)
  expect(h0).toBeLessThanOrEqual(30)

  // the kind chip follows the line and cycles on click
  await pen(page).click()
  await page.keyboard.type('the sum grows')
  await expect(page.locator('#kind')).toHaveText('observation')
  await page.locator('#kind').click()
  await expect(page.locator('#kind')).toHaveText('conjecture')
  await pen(page).click()
  await page.keyboard.press('Enter')
  await expect(page.locator('.n.card.conjecture')).toHaveCount(1)
  await expect(page.locator('.n.card.conjecture .tx')).toHaveText('The sum grows')

  // Shift+Enter makes a new line (more than one line reads as code, as in the prototype); the Pen grows, at most
  // 180 px; after placing it is one line again
  await pen(page).click()
  for (let i = 0; i < 12; i++) {
    await page.keyboard.type('line ' + i)
    await page.keyboard.press('Shift+Enter')
  }
  await page.keyboard.type('end')
  expect(await penHeight(page)).toBeGreaterThan(h0)
  expect(await penHeight(page)).toBeLessThanOrEqual(180)
  await expect(page.locator('#kind')).toHaveText('attempt')
  await page.keyboard.press('Meta+Enter')
  await expect(pen(page)).toHaveValue('')
  expect(await penHeight(page)).toBe(h0)

  // emptied by hand: one line again, never tall
  await page.keyboard.type('abc')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('def')
  expect(await penHeight(page)).toBeGreaterThan(h0)
  await page.keyboard.press('Meta+a')
  await page.keyboard.press('Backspace')
  expect(await penHeight(page)).toBe(h0)

  // code: Enter makes a new line (indented after a colon), Tab inserts 4 spaces, ⌘Enter places it
  await page.keyboard.type('def f(a):')
  await expect(page.locator('#kind')).toHaveText('attempt')
  await expect(pen(page)).toHaveClass(/\bcode\b/)
  await page.keyboard.press('Enter')
  await page.keyboard.type('return a')
  await expect(pen(page)).toHaveValue('def f(a):\n    return a')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.type('# x')
  await expect(pen(page)).toHaveValue('def f(a):\n    return a\n        # x')
  await expect(page.locator('.n.card.attempt')).toHaveCount(1) // only the lines placed above
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('.n.card.attempt.code')).toHaveCount(2)
  await expect(page.locator('.n.card.attempt.code pre').last()).toHaveText(/def f\(a\):\s*return a\s*# x/)
  await expect(pen(page)).toHaveValue('')
  expect(await penHeight(page)).toBe(h0)

  expect(errors).toEqual([])
  await close()
})

test('typeInto types into the Pen (the replay hook) and can be cancelled', async () => {
  const { page, errors, close } = await launch()
  await write(page, 'a problem')
  const t0 = Date.now()
  await page.evaluate(() => (window as any).__test.typeInto('what is x?', 'question'))
  expect(Date.now() - t0).toBeGreaterThan(10 * 22 + 450 - 50)
  await expect(pen(page)).toHaveValue('what is x?')
  await expect(page.locator('#kind')).toHaveText('question')
  const cancelled = await page.evaluate(async () => {
    const ac = new AbortController()
    const p = (window as any).__test.typeInto('a long line that will be cancelled part way through', 'observation', ac.signal)
    setTimeout(() => ac.abort(), 60)
    try { await p; return 'finished' } catch (e) { return (e as Error).name }
  })
  expect(cancelled).toBe('AbortError')
  expect(errors).toEqual([])
  await close()
})

test('a question asked right after a counter hangs from that counter', async () => {
  const { page, errors, close } = await launch()
  await write(page, 'Two sum: find two numbers in an array that add up to a target')
  await write(page, 'maybe sort the array first')
  await write(page, 'but sorting loses the original indices')
  await expect(page.locator('.n.card.counter')).toHaveCount(1)
  await write(page, 'how do I keep track of the indices?')
  await expect(page.locator('.n.q')).toHaveCount(1)
  const counter = await page.locator('.n.card.counter').getAttribute('data-id')
  const q = await page.locator('.n.q').getAttribute('data-id')
  // stored: the question grew from the counter, in the question's step
  const ops = await page.evaluate(async () => {
    const [b] = await window.flutter.store.listBoards()
    return (await window.flutter.store.loadBoard(b.id)).map((s) => ({ step: s.step, op: s.op }))
  })
  const qOp = ops.find((o) => o.op.op === 'question')!
  const fromOp = ops.find((o) => o.op.op === 'from')!
  expect(fromOp.op).toMatchObject({ q, from: counter })
  expect(fromOp.step).toBe(qOp.step)
  // the layout hangs it beside the counter: nearer the counter than any other card, a short gap away
  await waitForRest(page)
  const near = await page.evaluate(([q, c]) => {
    const scale = Number(document.querySelector('#stage')?.getAttribute('data-scale') ?? 1)
    const box = (id: string) => document.querySelector(`.n[data-id="${id}"]`)!.getBoundingClientRect()
    const gap = (a: DOMRect, b: DOMRect) =>
      Math.hypot(Math.max(0, b.left - a.right, a.left - b.right), Math.max(0, b.top - a.bottom, a.top - b.bottom)) / scale
    const qb = box(q!)
    const others = [...document.querySelectorAll<HTMLElement>('.n')].map((e) => e.dataset.id!).filter((id) => id !== q)
    const gaps = Object.fromEntries(others.map((id) => [id, Math.round(gap(qb, box(id)))]))
    const nearest = others.reduce((m, id) => (gaps[id] < gaps[m] ? id : m))
    return { nearest, gap: gaps[c!], gaps }
  }, [q, counter])
  expect(near.nearest, JSON.stringify(near.gaps)).toBe(counter)
  expect(near.gap).toBeLessThan(120)
  expect(errors).toEqual([])
  await close()
})

test('a card written after an undo gets a new id, and the camera treats it as new: pan away, write, it comes into view', async () => {
  const { app, page, errors, close } = await launch()
  await write(page, 'Two sum: find two numbers in an array that add up to a target')
  await write(page, 'what am i asked?')
  await expect(page.locator('.n.q')).toHaveCount(1)
  const first = await page.locator('.n.q').getAttribute('data-id')
  await waitForRest(page)
  await menu(app, 'undo')
  await expect(page.locator('.n.q')).toHaveCount(0)
  await waitForRest(page)
  // the person pans far away: the camera holds their view
  await page.evaluate(() => {
    document.querySelector('#stage')!.dispatchEvent(new WheelEvent('wheel', { deltaX: 3000, deltaY: 2000, bubbles: true, cancelable: true }))
  })
  await waitForRest(page)
  expect(await inView(page, 'P')).not.toBe('in')
  await write(page, 'what is given?')
  await expect(page.locator('.n.q')).toHaveCount(1)
  const second = await page.locator('.n.q').getAttribute('data-id')
  // a new card that would land off-screen breaks the hold, once
  await waitForRest(page)
  expect(await inView(page, second!)).toBe('in')
  expect(second).not.toBe(first)
  expect(errors).toEqual([])
  await close()
})

test('switching boards resets the Pen: the draft, a chosen kind and the hint do not carry over', async () => {
  const { app, page, errors, close } = await launch()
  await write(page, 'Two sum: find two numbers in an array that add up to a target')
  await write(page, 'what am i asked?')
  await expect(page.locator('.n.q')).toHaveCount(1)
  await menu(app, 'undo')
  await expect(page.locator('#hint')).toContainText('Undone.')
  await pen(page).click()
  await page.keyboard.type('half a thought')
  await page.click('#kind') // a kind chosen by hand
  const chosen = await page.locator('#kind').textContent()
  expect(chosen).not.toBe('observation')
  // "Your own problem": another board, the Pen stays shown
  await page.click('#bNew')
  await expect(page.locator('.n.problem')).toHaveCount(0)
  await expect(pen(page)).toHaveValue('')
  await expect(page.locator('#kind')).toHaveText('problem')
  await expect(page.locator('#hint')).toHaveText('Write what you want to understand or solve, then press Enter.')
  // typing on the new board reads the line afresh (no hand-chosen kind left over)
  await page.keyboard.type('x')
  await expect(page.locator('#kind')).toHaveText('problem')
  expect(errors).toEqual([])
  await close()
})

/** pairs of shown cards overlapping by more than 20 layout px, from their DOM boxes */
const overlaps = (page: Page) =>
  page.evaluate(() => {
    const scale = Number(document.querySelector('#stage')?.getAttribute('data-scale') ?? 1)
    const b = [...document.querySelectorAll<HTMLElement>('.n')].map((e) => ({ id: e.dataset.id!, r: e.getBoundingClientRect() }))
    const bad: string[] = []
    for (let i = 0; i < b.length; i++)
      for (let j = i + 1; j < b.length; j++) {
        const x = Math.min(b[i].r.right, b[j].r.right) - Math.max(b[i].r.left, b[j].r.left)
        const y = Math.min(b[i].r.bottom, b[j].r.bottom) - Math.max(b[i].r.top, b[j].r.top)
        if (Math.min(x, y) / scale > 20) bad.push(`${b[i].id}/${b[j].id}`)
      }
    return bad
  })

test('awkward lines in the real DOM: RTL and emoji text, a 60-line code card and LaTeX that fails, capped and overlap-free', async () => {
  const { page, errors, close } = await launch()
  const ARABIC = 'ما هو مجموع العددين اللذين يساويان الهدف المطلوب في المصفوفة'
  const HEBREW = 'מצא שני מספרים במערך שסכומם שווה למטרה הנתונה'
  const EMOJI = 'pairs 👨‍👩‍👧‍👦 and flags 🇯🇵🇫🇷 and 👍🏽 all fit in one pass'
  const TEX = 'the share is $\\frac{1}{$ of the total'
  const LONG_LINE = '    total = ' + Array.from({ length: 40 }, (_, i) => `nums[${i}]`).join(' + ')
  const CODE = ['def two_sum(nums, target):', '    seen = {}', LONG_LINE,
    ...Array.from({ length: 56 }, (_, i) => `    x${i} = nums[${i % 4}] + ${i}`), '    return seen'].join('\n')
  expect(CODE.split('\n').length).toBe(60)
  await write(page, 'Two sum, in any script: find two numbers that add up to a target 🎯')
  for (const l of [ARABIC, HEBREW, EMOJI, TEX]) {
    const n = await page.locator('.n.card').count()
    await write(page, l)
    await expect(page.locator('.n.card')).toHaveCount(n + 1)
  }
  // the code block goes in as one paste; ⌘Enter places it
  await pen(page).click()
  await page.keyboard.insertText(CODE)
  await expect(page.locator('#kind')).toHaveText('attempt')
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('.n.card.code')).toHaveCount(1)
  await waitForRest(page)

  const got = await page.evaluate(() => {
    const cards = [...document.querySelectorAll<HTMLElement>('.n.card')]
    const byText = (s: string) => cards.find((c) => c.querySelector('.tx')?.textContent?.includes(s))
    const info = (c: HTMLElement | undefined) => c && {
      text: c.querySelector('.tx')!.textContent,
      dir: getComputedStyle(c.querySelector('.tx')!).direction,
      w: c.offsetWidth
    }
    const code = document.querySelector<HTMLElement>('.n.card.code')!
    const pre = code.querySelector('pre')!
    const i = byText('of the total')?.querySelector('.tx i') as HTMLElement | null
    return {
      arabic: info(byText('العددين')),
      hebrew: info(byText('מספרים')),
      emoji: info(byText('flags')),
      tex: i && { text: i.textContent, style: getComputedStyle(i).fontStyle },
      code: { w: code.offsetWidth, lines: pre.querySelectorAll('span').length, scrollW: pre.scrollWidth, clientW: pre.clientWidth },
      problem: document.querySelector('.n.problem .tx')?.textContent,
      replacement: document.body.textContent!.includes('�')
    }
  })
  // RTL lines read right to left, every letter kept; emoji and flags whole
  expect(got.arabic).toMatchObject({ text: ARABIC, dir: 'rtl' })
  expect(got.hebrew).toMatchObject({ text: HEBREW, dir: 'rtl' })
  expect(got.emoji).toMatchObject({ text: 'Pairs 👨‍👩‍👧‍👦 and flags 🇯🇵🇫🇷 and 👍🏽 all fit in one pass', dir: 'ltr' })
  for (const c of [got.arabic, got.hebrew, got.emoji]) expect(c!.w).toBeLessThanOrEqual(262)
  expect(got.problem).toContain('🎯')
  expect(got.replacement).toBe(false)
  // KaTeX's failure falls back to the raw TeX, in italics
  expect(got.tex).toEqual({ text: '\\frac{1}{', style: 'italic' })
  // the code card: all 60 lines, capped at its max width, its long line wrapped inside the card (nothing cut off)
  expect(got.code.lines).toBe(60)
  expect(got.code.w).toBeLessThanOrEqual(680)
  expect(got.code.w).toBeGreaterThan(400)
  expect(got.code.scrollW).toBeLessThanOrEqual(got.code.clientW + 1)
  expect(await overlaps(page)).toEqual([])
  // the board's title is the problem, emoji and all
  const title = await page.evaluate(async () => (await window.flutter.store.listBoards())[0]?.title)
  expect(title).toBe('Two sum, in any script: find two numbers that add up to a target 🎯')
  expect(errors).toEqual([])
  await close()
})
