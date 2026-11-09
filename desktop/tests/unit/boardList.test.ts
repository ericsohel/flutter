import { describe, it, expect } from 'vitest'
import { updatedLabel, shownTitle, lastTarget, backFromDemo, listTitle } from '../../src/renderer/ui/boards'
import { derive } from '../../src/shared/derive'

describe('the board list', () => {
  const now = new Date(2026, 10, 8, 15, 30).getTime()
  const at = (d: number, h: number, m: number, y = 2026, mo = 10) => new Date(y, mo, d, h, m).getTime()
  it('says when a board last changed: a time today, "Yesterday", a day this year, a full date before', () => {
    expect(updatedLabel(at(8, 9, 5), now)).toMatch(/^Today, 0?9:05/)
    expect(updatedLabel(at(7, 23, 59), now)).toMatch(/^Yesterday, 23:59|^Yesterday, 11:59/)
    expect(updatedLabel(at(2, 12, 0), now)).toMatch(/2 Nov|Nov 2/)
    expect(updatedLabel(at(2, 12, 0, 2025), now)).toMatch(/2025/)
  })
  it('shows the problem as plain text: no $ around math, one line; untitled boards say so', () => {
    expect(shownTitle('Solve $x^2 = 2$\n  over the rationals')).toBe('Solve x^2 = 2 over the rationals')
    expect(shownTitle('   ')).toBe('Untitled problem')
  })
  it('the Pen resumes where the last card went: its question, or the newest open question', () => {
    const st = derive([
      { t: 0, op: 'problem', text: 'p' },
      { t: 1, op: 'question', id: 'q', parent: 'P', text: 'q?' },
      { t: 2, op: 'idea', id: 'a', on: 'q', kind: 'example', text: 'x' }
    ])
    expect(lastTarget(st)).toBe('q')
    expect(lastTarget(derive([{ t: 0, op: 'problem', text: 'p' }, { t: 1, op: 'question', id: 'q', parent: 'P', text: 'q?' }]))).toBe('q')
    expect(lastTarget(derive([{ t: 0, op: 'problem', text: 'p' }, { t: 1, op: 'idea', id: 'a', on: 'P', kind: 'example', text: 'x' }]))).toBe('P')
    expect(lastTarget(derive([]))).toBe('P')
  })
})

describe('"My board" after the demo', () => {
  it('goes back to the stored board it was started from', () => {
    expect(backFromDemo('b1', ['b0', 'b1'])).toBe('open')
  })
  it('My board after a demo from an unsaved board opens a fresh board, not the list (P1 L132)', () => {
    expect(backFromDemo('new-unsaved', ['b0'])).toBe('new')
  })
  it('a demo started from the list goes back to the list', () => {
    expect(backFromDemo(null, ['b0'])).toBe('list')
  })
})

describe('the trash', () => {
  const DAY = 86400000
  it('says how long a deleted board has left', async () => {
    const { daysLeft } = await import('../../src/renderer/ui/boards')
    const now = 1_800_000_000_000
    expect(daysLeft(now, now)).toBe('30 days left')
    expect(daysLeft(now - 29.5 * DAY, now)).toBe('1 day left')
    expect(daysLeft(now - 30 * DAY, now)).toBe('goes today')
    expect(daysLeft(now - 10 * DAY - 1, now)).toBe('20 days left')
  })
})

describe('the top bar\'s title', () => {
  it('the TopBar title shows the board title (its problem, on one line), not "Flutter" (P1 L136)', async () => {
    const { topTitle } = await import('../../src/renderer/ui/boards')
    expect(topTitle('off', 'Two Sum demo', 'Why is the  sky\nblue, and $x^2$?')).toBe('Why is the sky blue, and x^2?')
    // a new board with no problem yet
    expect(topTitle('off', 'Two Sum demo', null)).toBe('Flutter')
    expect(topTitle('off', 'Two Sum demo', '   ')).toBe('Flutter')
    // the demo and a played recording say what plays
    expect(topTitle('playing', 'Two Sum demo', 'Given an array…')).toBe('Flutter · Two Sum demo')
    expect(topTitle('done', 'Two Sum demo', null)).toBe('Flutter · Two Sum demo')
  })
})

describe('listTitle (a board stored before its problem was placed)', () => {
  it('the problem when there is one, else the Pen\'s first words on one line, cut at a word', () => {
    expect(listTitle('Two sum', 'other words')).toBe('Two sum')
    expect(listTitle('', '  Why is the\n sky blue? ')).toBe('Why is the sky blue?')
    expect(listTitle('', '')).toBe('')
    const long = listTitle('', 'word '.repeat(40))
    expect(long.length).toBeLessThanOrEqual(120)
    expect(long.endsWith('word…')).toBe(true)
  })
})
