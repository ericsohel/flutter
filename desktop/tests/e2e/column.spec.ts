/**
 * The program column end to end (Plan 3 Task 4b), in quiet test mode:
 *  - code stays in the Pen's editor until the pieces make a program; the piece that makes one is flagged before it is
 *    placed, and placing it slides the column in carrying every piece;
 *  - on the board each piece's card is one line (name, version, run status); a click opens that piece in the column;
 *  - code typed in the Pen hands off to the column, which widens to half the screen while writing (never an editor in
 *    both places), and returns to 320 px when writing ends;
 *  - an edit that runs clean asks once: a small fix (in place) or a new idea (a new version, the older one folds);
 *  - closed, the column is a 48 px rail of piece names; a board with no code has nothing on the left.
 */
import { test, expect, type Page } from '@playwright/test'
import { launchApp, menuClick } from './support/launch'

test.setTimeout(120000)

const pen = (page: Page) => page.locator('#pen')
const W = 1440
const H = 900

async function write(page: Page, text: string): Promise<void> {
  await pen(page).click()
  await page.keyboard.type(text)
  await page.keyboard.press('Enter')
}

/** code typed into the open editor line by line (Enter keeps the indent; `<` is one Backspace: one level out) */
async function typeCode(page: Page, lines: string[]): Promise<void> {
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i]
    while (l.startsWith('<')) { await page.keyboard.press('Backspace'); l = l.slice(1) }
    await page.keyboard.type(l)
    if (i < lines.length - 1) await page.keyboard.press('Enter')
  }
}

/** a piece written in the Pen and placed unrun (⌘⇧↵) */
async function piece(page: Page, lines: string[]): Promise<void> {
  await pen(page).click()
  await page.keyboard.type(lines[0])
  await expect(page.locator('.codebox')).toBeVisible()
  await typeCode(page, ['', ...lines.slice(1)])
}

const colWidth = (page: Page) => page.evaluate(() => Math.round(document.getElementById('column')?.getBoundingClientRect().width ?? 0))
const areaX = (page: Page) => page.evaluate(() => window.__test!.camera().area.x)
/** the column's width once its glide is over */
const widthIs = (page: Page, w: number) =>
  expect.poll(() => colWidth(page), { timeout: 4000 }).toBe(w)

async function launch() {
  const { app, close } = await launchApp()
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }, [w, h]) => { BrowserWindow.getAllWindows()[0].setContentSize(w, h) }, [W, H])
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.waitForSelector('#root *')
  await page.click('#bNewBoard')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  return { app, page, errors, close }
}

const SCORE = ['def score(guess, secret):', "return ''.join('G' if g == s else '.' for g, s in zip(guess, secret))"]
const VALID = ['def valid(word):', 'return len(word) == 5']
const PLAY = ['def play(secret, guesses):', 'for g in guesses:', 'if valid(g) and score(g, secret) == "GGGGG":', 'return True']

/** a Wordle board with two independent pieces: no program yet */
async function twoPieces(page: Page): Promise<void> {
  await write(page, 'Build Wordle')
  await write(page, 'How do I score a guess?')
  await piece(page, SCORE)
  await expect(page.locator('#flag')).toHaveCount(0)
  await page.keyboard.press('Meta+Shift+Enter')
  await piece(page, VALID)
  // two independent pieces: no program, no flag, nothing on the left
  await expect(page.locator('#flag')).toHaveCount(0)
  await page.keyboard.press('Meta+Shift+Enter')
  await expect(page.locator('.n.card.code')).toHaveCount(2)
  await expect(page.locator('#column')).toHaveCount(0)
}

test('the flag before placing; the column slides in with every piece; board cards fold to one line and a click opens the piece', async () => {
  const { page, errors, close } = await launch()
  await twoPieces(page)
  expect(await areaX(page)).toBe(0)
  // the third piece calls the others: flagged before it is placed
  await piece(page, PLAY)
  await expect(page.locator('#flag')).toHaveText('play uses score and valid: placing it makes a program; its code moves to the left')
  await expect(page.locator('#column')).toHaveCount(0)
  await page.keyboard.press('Meta+Shift+Enter')
  // the column slides in carrying every piece; the Pen goes back to its one line
  await expect(page.locator('#column')).toBeVisible()
  await expect(page.locator('#column')).toHaveClass(/slide/)
  await expect(page.locator('#column .pc')).toHaveCount(3)
  expect(await page.locator('#column .pc').evaluateAll((es) => es.map((e) => (e as HTMLElement).dataset.piece))).toEqual(['score', 'valid', 'play'])
  await expect(page.locator('#column .hd i')).toHaveText('play')
  await expect(page.locator('.penwrap .codebox')).toHaveCount(0)
  await expect(page.locator('.penwrap')).toHaveAttribute('data-mode', 'words')
  await widthIs(page, 320)
  expect(await areaX(page)).toBe(320)
  // the newest piece is open, read-only with syntax colours; the others fold to their first line
  await expect(page.locator('#column .pc.open')).toHaveCount(1)
  await expect(page.locator('#column .pc.open')).toHaveAttribute('data-piece', 'play')
  await expect(page.locator('#column .pc.open pre.code b.c-kw').first()).toHaveText('def')
  await expect(page.locator('#column .pc[data-piece="score"] .fold')).toContainText('def score(guess, secret):')
  await expect(page.locator('#column .pc[data-piece="score"] .fold')).toContainText('· 2 lines')

  // on the board: one line per piece, its name, version and run status; no code, no run or edit there
  await expect(page.locator('.n.card.code.line')).toHaveCount(3)
  await expect(page.locator('.n.card.code pre')).toHaveCount(0)
  const scoreCard = page.locator('.n.card.code.line').filter({ hasText: 'score' })
  await expect(scoreCard.locator('button.piece')).toHaveText('score v1: not run')
  // every card clear of the column, once the board is at rest
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('data-rest') === '1', null, { timeout: 15000 })
  const left = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.n')].map((e) => e.getBoundingClientRect().left)))
  expect(left).toBeGreaterThanOrEqual(320)
  // a click on the line opens that piece in the column
  await scoreCard.locator('button.piece').click()
  await expect(page.locator('#column .pc.open')).toHaveAttribute('data-piece', 'score')
  await expect(page.locator('#column .pc.open pre.code')).toContainText("return ''.join")
  // its older versions are one click away (none yet): v1 only, underlined
  await expect(page.locator('#column .pc.open .vs button')).toHaveText(['v1'])
  // ▶ play it runs the program: play with the newest score and valid before it; its output is the last run
  await expect(page.locator('#play')).toHaveText('▶ play it')
  await page.locator('#play').click()
  await expect(page.locator('#lastrun .lb')).toHaveText('last run · play v1', { timeout: 10000 })
  await expect(page.locator('#lastrun pre.out')).toHaveText('(no output)')
  await expect(page.locator('.n.card.code.line').filter({ hasText: 'play' }).locator('button.piece')).toHaveText('play v1: runs clean')
  expect(errors).toEqual([])
  await close()
})

test('code typed in the Pen hands off to the column at half the screen; Esc and placing bring it back to 320 px; a clean edit asks small fix or new idea', async () => {
  const { page, errors, close } = await launch()
  await twoPieces(page)
  await piece(page, PLAY)
  await page.keyboard.press('Meta+Shift+Enter')
  await widthIs(page, 320)

  // a line of code in the Pen goes straight to the column: it widens to half the screen; the Pen stays one line
  await pen(page).click()
  await page.keyboard.type('def best(words):')
  await expect(page.locator('#column .codebox')).toBeVisible()
  await expect(page.locator('.penwrap .codebox')).toHaveCount(0)
  await expect(page.locator('.codebox')).toHaveCount(1)
  await widthIs(page, W / 2)
  expect(await areaX(page)).toBe(W / 2)
  await expect(page.locator('#column .pc.new .nm')).toHaveText('best')
  await expect(page.locator('#lands')).toHaveText('→ writing best in the program on the left')
  expect(await pen(page).inputValue()).toBe('')
  // the code went on in the column's editor (the caret is there)
  await typeCode(page, ['', 'return words[0]'])
  await expect(page.locator('#column .cm-content')).toContainText('return words[0]')
  // Esc: writing ends, 320 px again in one glide; the draft is kept in the column
  await page.keyboard.press('Escape')
  await widthIs(page, 320)
  await expect(page.locator('#ctucked')).toContainText('best')
  await expect(page.locator('.codebox')).toHaveCount(0)
  // open it again and place it: a fourth piece, written in the column, on the board as one line
  await page.locator('#ctucked').click()
  await widthIs(page, W / 2)
  await page.keyboard.press('Meta+Shift+Enter')
  await widthIs(page, 320)
  await expect(page.locator('#column .pc')).toHaveCount(4)
  await expect(page.locator('.n.card.code.line')).toHaveCount(4)

  // editing a piece happens only in the column: `edit` there, at half the screen
  await page.locator('#column .pc[data-piece="valid"] button.ed').click()
  await widthIs(page, W / 2)
  await expect(page.locator('#column .pc[data-piece="valid"].editing .codebox')).toBeVisible()
  await page.keyboard.press('Meta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('print(valid("CRANE"))')
  // Enter on an empty last line runs it; clean, it asks once
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(page.locator('#choice')).toBeVisible({ timeout: 10000 })
  await expect(page.locator('#fix')).toHaveText('Small fix · update v1')
  await expect(page.locator('#newv')).toHaveText('New idea · v2 ↵')
  const validId = await page.locator('.n.card.code.line').filter({ hasText: 'valid' }).getAttribute('data-id')
  // a small fix: the same card, updated in place with its run; no new card, nothing folds
  await page.locator('#fix').click()
  await widthIs(page, 320)
  await expect(page.locator('.n.card.code.line')).toHaveCount(4)
  await expect(page.locator(`.n[data-id="${validId}"] button.piece`)).toHaveText('valid v1: runs → True')
  await expect(page.locator('#column .pc[data-piece="valid"] .vs button')).toHaveText(['v1'])
  // the last run, in the column
  await expect(page.locator('#lastrun')).toContainText('last run · valid v1')
  await expect(page.locator('#lastrun pre.out')).toHaveText('True')

  // again, and Enter takes the new idea: v2, the older one folds behind it
  await page.locator('#column .pc[data-piece="valid"] button.ed').click()
  await page.keyboard.press('Meta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('print(valid("NO"))')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(page.locator('#choice')).toBeVisible({ timeout: 10000 })
  await page.keyboard.press('Enter')
  await widthIs(page, 320)
  await expect(page.locator(`.n[data-id="${validId}"]`)).toHaveCount(0)
  await expect(page.locator('.n.card.code.line').filter({ hasText: 'valid' }).locator('button.piece')).toHaveText('valid v2: runs → True')
  await expect(page.locator('#column .pc[data-piece="valid"] .vs button')).toHaveText(['v1', 'v2'])
  // the older version, one click away
  await page.locator('#column .pc[data-piece="valid"] .vs button', { hasText: 'v1' }).click()
  await expect(page.locator('#column .pc[data-piece="valid"] pre.code.old')).toBeVisible()
  await expect(page.locator('#column .pc[data-piece="valid"] .note')).toHaveText('v1 · v2 is the newest')
  expect(errors).toEqual([])
  await close()
})

test('the red pen in the column: a check from the learner\'s counter fails on a piece; its line is underlined and the card named', async () => {
  const { page, errors, close } = await launch()
  await twoPieces(page)
  await piece(page, PLAY)
  await page.keyboard.press('Meta+Shift+Enter')
  await widthIs(page, 320)
  // their own counter writes a check of score (real Wordle marks the second E and the D yellow)
  await write(page, "but score('SPEED', 'ABIDE') = '..Y.Y' surely")
  await expect(page.locator('.n.card.counter, .n.card.example')).toHaveCount(1)
  // edit score in the column and run it: the check fails in the panel
  await page.locator('#column .pc[data-piece="score"] .ed').click()
  await expect(page.locator('#column .codebox')).toBeVisible()
  await page.keyboard.press('Meta+Enter')
  await expect(page.locator('#runp .chk.no')).toContainText("score('SPEED', 'ABIDE')", { timeout: 10000 })
  // placed as it is (a real attempt): the red pen underlines the line that defines score and names the card
  await page.keyboard.press('Meta+Shift+Enter')
  await expect(page.locator('#column .codebox')).toHaveCount(0)
  const open = page.locator('#column .pc[data-piece="score"]')
  await expect(open).toHaveClass(/open/)
  await expect(open.locator('pre.code span.redl')).toHaveText('def score(guess, secret):')
  await expect(open.locator('.redn')).toHaveText(/^your (counter|example): score\('SPEED', 'ABIDE'\) gives '\.\.\.\.\.'; your card says '\.\.Y\.Y'$/)
  await expect(page.locator('#fnow .thought.red')).toContainText("score('SPEED', 'ABIDE') gives '.....'")
  const reds = await page.evaluate(async () => {
    const [b] = await window.flutter.store.listBoards()
    return (await window.flutter.store.loadBoard(b.id)).filter((x) => x.op.op === 'redpen').map((x) => x.op)
  })
  expect(reds).toHaveLength(1)
  expect(reds[0]).toMatchObject({ test: "score('SPEED', 'ABIDE')", result: "'.....'", line: 'def score(guess, secret):' })
  expect(errors).toEqual([])
  await close()
})

test('closing the column makes the rail of piece names; a click reopens it at that piece; a board with no code has no rail', async () => {
  const { app, page, errors, close } = await launch()
  await twoPieces(page)
  await piece(page, PLAY)
  await page.keyboard.press('Meta+Shift+Enter')
  await widthIs(page, 320)
  await page.locator('#column .hd .close').click()
  await expect(page.locator('#rail')).toBeVisible()
  await widthIs(page, 48)
  expect(await areaX(page)).toBe(48)
  await expect(page.locator('#rail .rn')).toHaveText(['score', 'valid', 'play'])
  await page.locator('#rail .rn', { hasText: 'valid' }).click()
  await expect(page.locator('#rail')).toHaveCount(0)
  await widthIs(page, 320)
  await expect(page.locator('#column .pc.open')).toHaveAttribute('data-piece', 'valid')
  // closed is this board's own: kept while another board is open, in memory
  await page.locator('#column .hd .close').click()
  await widthIs(page, 48)
  const board = await page.evaluate(() => document.title)

  // a board with no code: nothing on the left, the full width for the board
  await menuClick(app, 'new-problem')
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await write(page, 'Why does a ball take as long to rise as to fall?')
  await write(page, 'The speed going up mirrors the speed coming down')
  await expect(page.locator('#column')).toHaveCount(0)
  await expect(page.locator('#rail')).toHaveCount(0)
  expect(await areaX(page)).toBe(0)
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.penwrap')!).getPropertyValue('--colw').trim())).toBe('0px')
  // back to the Wordle board: its rail, as it was left
  await menuClick(app, 'boards')
  await page.locator('button.board').filter({ hasText: 'Build Wordle' }).click()
  await page.waitForSelector('.penwrap[data-ready="1"]')
  await expect(page.locator('#rail')).toBeVisible()
  expect(board).toBeTruthy()
  expect(errors).toEqual([])
  await close()
})

const menu = (app: import('@playwright/test').ElectronApplication, id: 'undo' | 'redo') =>
  app.evaluate(({ Menu }, id) => { Menu.getApplicationMenu()!.getMenuItemById(id)!.click() }, id)
const blur = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
const colText = (page: Page) => page.evaluate(() => [...document.querySelectorAll('#column .codebox .cm-line')].map((l) => l.textContent).join('\n'))

test('never an editor in both places: a program formed by redo or undo while the Pen\'s editor is open takes its draft to the column, same code, same caret', async () => {
  const { app, page, errors, close } = await launch()
  await write(page, 'Build Wordle')
  await write(page, 'How do I score a guess?')
  await piece(page, SCORE)
  await page.keyboard.press('Meta+Shift+Enter')
  // play calls score: a program
  await piece(page, ['def play(secret, g):', 'return score(g, secret)'])
  await expect(page.locator('#flag')).toBeVisible()
  await page.keyboard.press('Meta+Shift+Enter')
  await expect(page.locator('#column')).toBeVisible()

  // undo: no program, no column; the Pen's own editor opens on new code
  await blur(page)
  await menu(app, 'undo')
  await expect(page.locator('#column')).toHaveCount(0)
  await pen(page).click()
  await page.keyboard.type('def gap(a):')
  await expect(page.locator('.penwrap .codebox')).toBeVisible()
  await typeCode(page, ['', 'return a'])
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('End')
  await blur(page)
  // redo brings the program back: the draft moves to the column at once
  await menu(app, 'redo')
  await expect(page.locator('#column .codebox')).toBeVisible()
  await expect(page.locator('.penwrap .codebox')).toHaveCount(0)
  await expect(page.locator('.codebox')).toHaveCount(1)
  expect(await colText(page)).toBe('def gap(a):\n    return a')
  // the caret is where it was (the end of the first line)
  await page.keyboard.type('Z')
  expect(await colText(page)).toBe('def gap(a):Z\n    return a')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Escape')
  await widthIs(page, 320)

  // a small fix takes play's call away: no program, the column goes
  await page.locator('#column .pc[data-piece="play"] button.ed').click()
  await page.keyboard.press('Meta+a')
  await typeCode(page, ['def play(secret, g):', 'return 0', ''])
  await page.keyboard.press('Enter')
  await expect(page.locator('#choice')).toBeVisible({ timeout: 10000 })
  await page.locator('#fix').click()
  await expect(page.locator('#column')).toHaveCount(0)
  // the Pen's editor again; undo of the fix makes the program again: the draft goes to the column
  await pen(page).click()
  await page.keyboard.type('def h(x):')
  await expect(page.locator('.penwrap .codebox')).toBeVisible()
  await blur(page)
  await menu(app, 'undo')
  await expect(page.locator('#column .codebox')).toBeVisible()
  await expect(page.locator('.codebox')).toHaveCount(1)
  expect(await colText(page)).toBe('def h(x):')
  expect(errors).toEqual([])
  await close()
})
