/**
 * Flutter by the Pen, the dock (Plan 3 Task 0): the current note is one line just above the Pen, earlier notes open
 * upward from it (at most 6), red-pen notes, a streamed note growing sentence by sentence, the sketch thumbnail, the
 * `ago()` wording and the header state. There is no margin column. Rendered with react-dom/server (the unit tests run
 * in node, no DOM).
 */
import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { derive } from '../../src/shared/derive'
import type { BoardState, Fig, Op } from '../../src/shared/types'
import { DockView, ago, headerState, liveStream, dockNotes, noteMeta, type LiveStream, type DockStream, type ShownNote } from '../../src/renderer/ui/Dock'

const NOW = 1_800_000_000_000
const P: Op = { t: NOW - 60_000, op: 'problem', text: 'Count the ways to climb n stairs, 1 or 2 at a time.' }
const think = (k: number, at = 'P', extra: Partial<Extract<Op, { op: 'think' }>> = {}): Op =>
  ({ t: NOW - 1000 * (20 - k), op: 'think', at, text: `Note number ${k}.`, tone: 'plain', ...extra }) as Op
const FIG: Fig = { w: 120, h: 40, els: [{ t: 'rect', x: 4, y: 4, w: 40, h: 30 }, { t: 'line', x1: 60, y1: 20, x2: 110, y2: 20 }], caption: 'Which step comes last?' }

function view(st: BoardState, o: Partial<Parameters<typeof DockView>[0]> = {}): string {
  return renderToStaticMarkup(createElement(DockView, {
    st, stream: null, now: NOW, thinking: false, showOld: false, full: false, sketch: false,
    onToggle() {}, onPick() {}, onSketch() {}, ...o
  }))
}
/** the text of every element with class `cls` in the markup, in order */
const texts = (html: string, cls: string): string[] =>
  [...html.matchAll(new RegExp(`<[^>]+class="${cls}"[^>]*>(.*?)</`, 'g'))].map((m) => m[1])
/** the markup inside the element with id `id` (up to its first child's end is enough for these checks) */
const part = (html: string, id: string): string => {
  const i = html.indexOf(`id="${id}"`)
  return i < 0 ? '' : html.slice(i)
}
const line = (html: string): string => part(html, 'fline')
const fold = (html: string): string => {
  const f = part(html, 'fold')
  const end = f.indexOf('id="sketch"') >= 0 ? f.indexOf('id="sketch"') : f.indexOf('id="fline"')
  return end >= 0 ? f.slice(0, end) : f
}

describe('Flutter by the Pen (the dock)', () => {
  it('the dock renders one current note on its line above the Pen; there is no margin column', () => {
    const html = view(derive([P, think(1), think(2)]))
    expect(html).toContain('id="dock"')
    // the line holds the current note only
    expect(texts(line(html), 's')).toEqual(['Note number 2.'])
    expect(html.match(/class="thought[^"]*"/g)).toHaveLength(1)
    // gone: the margin column, its header, the idea picture
    expect(html).not.toContain('id="notes"')
    expect(html).not.toContain('id="picture"')
    expect(html).not.toContain('as it stands')
    expect(html).not.toContain('id="fhead"')
    // the sprite rests at the start of the note line
    expect(line(html).indexOf('id="fl"')).toBeLessThan(line(html).indexOf('id="fnow"'))
  })

  it('empty board shows the empty copy and the header state', () => {
    const html = view(derive([]))
    expect(html).toContain('He speaks when there is something worth saying.')
    expect(html).toContain('listening')
    expect(html).not.toContain('earlier note')
    expect(view(derive([P]))).toContain('He speaks when there is something worth saying.')
    expect(view(derive([P]), { thinking: true })).toContain('thinking…')
  })

  it('the earlier fold holds at most 6 notes, opening upward (the newest nearest the line)', () => {
    const st = derive([P, ...[1, 2, 3, 4, 5, 6, 7, 8].map((k) => think(k))])
    const m = dockNotes(st.notes, null)
    expect(m.current?.sentences).toEqual(['Note number 8.'])
    expect(m.earlier).toHaveLength(6)
    expect(m.earlier.map((n: ShownNote) => n.sentences[0])).toEqual([7, 6, 5, 4, 3, 2].map((k) => `Note number ${k}.`))
    const closed = view(st)
    expect(closed).toContain('6 earlier notes')
    expect(fold(closed)).not.toContain('class="thought')
    const open = view(st, { showOld: true })
    expect(open).toContain('hide earlier notes')
    expect(open).toContain('class="dock showold open"')
    // oldest at the top, newest at the bottom by the line
    expect(texts(fold(open), 's')).toEqual([2, 3, 4, 5, 6, 7].map((k) => `Note number ${k}.`))
    // each earlier note keeps its meta line
    expect(texts(fold(open), 'meta')).toHaveLength(6)
    expect(view(derive([P, think(1), think(2)]))).toContain('1 earlier note<')
  })

  it('a long note is shown whole in the upward fold when clicked (full)', () => {
    const st = derive([P, think(1), think(2, 'P', { text: 'A long note. '.repeat(8) })])
    expect(fold(view(st))).not.toContain('class="thought')
    const html = view(st, { full: true })
    // the fold holds the whole current note (with its meta), the earlier notes stay folded
    expect(texts(fold(html), 's')).toHaveLength(8)
    expect(fold(html)).toContain('thought full')
    expect(fold(html)).not.toContain('Note number 1.')
  })

  it('a red-pen note is red with its label', () => {
    const st = derive([
      P,
      { t: NOW - 5000, op: 'idea', id: 'u1', on: 'P', kind: 'attempt', text: 'def ways(n):\n    return n' },
      { t: NOW - 2000, op: 'redpen', id: 'u1', line: 'return n', text: 'Try $n = 3$: count the ways by hand.' }
    ])
    const html = view(st)
    expect(line(html)).toMatch(/class="thought red"/)
    expect(texts(html, 'tone')).toEqual(['red pen'])
    expect(html).toContain('<math')
    // a plain note has no label; warmer does; only red-pen notes are red
    const t2 = view(derive([P, think(1, 'P', { tone: 'plain' }), think(2, 'P', { tone: 'warmer' })]), { showOld: true })
    expect(texts(t2, 'tone')).toEqual(['warmer'])
    expect(t2).not.toContain('thought red')
  })

  it('streamed sentences append in order, and the landed note takes the same slot', () => {
    const st = derive([P, think(1)])
    const s1: LiveStream = { base: 1, at: 'P', tone: 'warmer', sentences: ['Try the smallest case.'], since: NOW }
    const a = dockNotes(st.notes, s1)
    expect(a.current?.sentences).toEqual(['Try the smallest case.'])
    expect(a.earlier.map((n: ShownNote) => n.sentences[0])).toEqual(['Note number 1.'])
    const s2 = { ...s1, sentences: [...s1.sentences, 'What is $n = 1$?', 'And two?'] }
    const html = view(st, { stream: s2 })
    const shown = texts(line(html), 's')
    expect(shown[0]).toBe('Try the smallest case.')
    expect(shown[1]).toContain('<math')
    expect(shown[2]).toBe('And two?')
    expect(texts(html, 'tone')).toEqual(['warmer'])
    const landed = derive([P, think(1), { t: NOW, op: 'think', at: 'P', text: 'Try the smallest case. What is $n = 1$? And two?', tone: 'warmer' }])
    const b = dockNotes(landed.notes, s2)
    expect(b.current?.key).toBe(dockNotes(st.notes, s2).current?.key)
    expect(b.current?.sentences).toEqual(['Try the smallest case.', 'What is $n = 1$?', 'And two?'])
    expect(dockNotes(st.notes, { ...s1, sentences: [] }).current?.sentences).toEqual(['Note number 1.'])
  })

  it('a board switch clears the streamed note', () => {
    const old: DockStream = { id: 'coach:7', board: 'b1', base: 1, at: 'u3', tone: 'warmer', sentences: ['On the old board.'], since: NOW }
    expect(liveStream(old, 'b1', 1)).toBe(old)
    expect(liveStream(old, 'b1', 2)).toBeNull()
    expect(liveStream(old, 'b2', 1)).toBeNull()
    const st = derive([P, think(1)])
    expect(view(st, { stream: liveStream(old, 'b2', st.notes.length) })).not.toContain('On the old board.')
  })

  it('a note with a sketch: a thumbnail where the butterfly sits, which opens larger above the line and closes', () => {
    const st = derive([P, think(1, 'P', { fig: FIG })])
    const html = view(st)
    // the thumbnail takes the perch at the start of the line; the sketch is not open
    expect(line(html)).toContain('id="thumb"')
    expect(line(html).indexOf('id="thumb"')).toBeLessThan(line(html).indexOf('id="fnow"'))
    expect(line(html)).not.toContain('id="fl"')
    expect(html).not.toContain('id="sketch"')
    // the figure is not drawn inside the note text any more
    expect(part(html, 'fnow')).not.toContain('class="dg"')
    // open: the same figure larger, above the line
    const open = view(st, { sketch: true })
    expect(open).toContain('id="sketch"')
    expect(open.indexOf('id="sketch"')).toBeLessThan(open.indexOf('id="fline"'))
    expect(part(open, 'sketch')).toContain('Which step comes last?')
    expect(open).toContain('aria-expanded="true"')
    // closed again
    expect(view(st, { sketch: false })).not.toContain('id="sketch"')
    // thinking: the butterfly is back on his perch (he flaps), the thumbnail waits
    const busy = view(st, { thinking: true })
    expect(line(busy)).toContain('id="fl"')
    expect(line(busy)).toContain('class="busy"')
    // a note without a sketch: no thumbnail
    expect(view(derive([P, think(1)]))).not.toContain('id="thumb"')
  })

  it('ago() wording and the meta line', () => {
    expect(ago(NOW - 30_000, NOW)).toBe('just now')
    expect(ago(NOW - 60_000, NOW)).toBe('a minute ago')
    expect(ago(NOW - 5 * 60_000, NOW)).toBe('5 minutes ago')
    expect(ago(NOW - 2 * 3600_000, NOW)).toBe('a while ago')
    const st = derive([P, { t: NOW, op: 'question', id: 'u1', parent: 'P', text: 'How many ways are there to reach the top step?' }])
    expect(noteMeta(st, 'u1', NOW - 1000, NOW)).toBe('about “How many ways are there to re…” · just now')
    expect(noteMeta(st, 'P', NOW - 120_000, NOW)).toBe('2 minutes ago')
  })

  it('header: thinking… while a coach call runs, now with a note under 10 s old, else listening', () => {
    const st = derive([P, think(1)])
    const cur = dockNotes(st.notes, null).current
    expect(headerState(cur, true, NOW)).toBe('thinking…')
    expect(headerState({ ...cur!, since: NOW - 4000 }, false, NOW)).toBe('now')
    expect(headerState({ ...cur!, since: NOW - 12_000 }, false, NOW)).toBe('listening')
    expect(headerState(null, false, NOW)).toBe('listening')
  })
})
