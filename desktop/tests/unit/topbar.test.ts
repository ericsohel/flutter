import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TopBar, type DemoState } from '../../src/renderer/ui/TopBar'
import { claimEsc, closeClaim, escAction, escClaimed, type EscState } from '../../src/renderer/ui/esc'

const bar = (demo: DemoState, online = true) =>
  renderToStaticMarkup(createElement(TopBar, {
    demo, demoTitle: 'Two Sum demo', boardTitle: 'Why is the sky blue?', online, onReplay() {}, onToggle() {}, onBack() {}
  }))

describe('the top bar', () => {
  it("on the person's own board: only the board's title, no buttons", () => {
    const h = bar('off')
    expect(h).toContain('id="title"')
    expect(h).toContain('Why is the sky blue?')
    expect(h).not.toContain('<button')
    for (const gone of ['Boards', 'Dark', 'Light', 'Replay', 'Your own problem', '?']) expect(h).not.toContain('>' + gone + '<')
  })
  it('the offline status stays (it is information, not an option)', () => {
    expect(bar('off', false)).toContain('Flutter is offline · local rules')
    expect(bar('off', false)).not.toContain('<button')
  })
  it('the demo keeps its own few controls: Pause, Replay, My board', () => {
    const h = bar('playing')
    expect(h).toContain('id="bPlay"')
    expect(h).toContain('>Replay<')
    expect(h).toContain('>My board<')
    expect(h).not.toContain('Boards')
    expect(h).not.toContain('id="bTheme"')
    expect(bar('done')).not.toContain('id="bPlay"')
  })
})

describe('Esc', () => {
  const s = (o: Partial<EscState> = {}): EscState =>
    ({ board: true, demo: false, editor: false, claimed: false, overview: false, typing: false, words: false, unsaved: false, ...o })
  it('on an empty board with nothing open: the board list', () => {
    expect(escAction(s())).toBe('list')
  })
  it('closes what is open first, innermost first: an editor, then a claim (sketch, fold), then the overview', () => {
    expect(escAction(s({ editor: true, claimed: true, overview: true, typing: true, words: true }))).toBe('editor')
    expect(escAction(s({ claimed: true, overview: true, typing: true, words: true }))).toBe('claim')
    expect(escAction(s({ overview: true, typing: true, words: true }))).toBe('overview')
  })
  it('words being typed: the first Esc only takes the caret out of the Pen (the words stay); the next one leaves', () => {
    expect(escAction(s({ typing: true, words: true }))).toBe('blur')
    expect(escAction(s({ words: true }))).toBe('list')
  })
  it('words and tucked code are kept with the board, so they never block Esc', () => {
    expect(escAction(s({ words: true }))).toBe('list')
  })
  it('a new board not stored yet keeps nothing: its words keep it open', () => {
    expect(escAction(s({ unsaved: true, words: true }))).toBe('stay-words')
    expect(escAction(s({ unsaved: true, typing: true, words: true }))).toBe('blur')
    expect(escAction(s({ unsaved: true }))).toBe('list')
  })
  it("on the demo the Pen's text is the replay's: it leaves", () => {
    expect(escAction(s({ demo: true, typing: true, words: true, unsaved: true }))).toBe('list')
  })
  it('does nothing on the list', () => {
    expect(escAction(s({ board: false }))).toBe('none')
  })
  it('claims close newest first, and a released claim is gone', () => {
    const closed: string[] = []
    const offA = claimEsc(() => closed.push('fold'))
    const offB = claimEsc(() => closed.push('sketch'))
    expect(escClaimed()).toBe(true)
    closeClaim()
    offB()
    closeClaim()
    offA()
    expect(closed).toEqual(['sketch', 'fold'])
    expect(escClaimed()).toBe(false)
    expect(closeClaim()).toBe(false)
  })
})
