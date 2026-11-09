/**
 * Flutter's margin (Task 9): the current note, the earlier fold, red-pen notes, a streamed note growing sentence by
 * sentence, the `ago()` wording, the header state and the idea picture. Rendered with react-dom/server (the unit tests
 * run in node, no DOM).
 */
import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { derive } from '../../src/shared/derive'
import type { BoardState, Fig, Op } from '../../src/shared/types'
import { MarginView, ago, headerState, liveStream, marginNotes, noteMeta, pictureOf, type LiveStream, type MarginStream, type ShownNote } from '../../src/renderer/ui/Margin'

const NOW = 1_800_000_000_000
const P: Op = { t: NOW - 60_000, op: 'problem', text: 'Count the ways to climb n stairs, 1 or 2 at a time.' }
const think = (k: number, at = 'P', extra: Partial<Extract<Op, { op: 'think' }>> = {}): Op =>
  ({ t: NOW - 1000 * (20 - k), op: 'think', at, text: `Note number ${k}.`, tone: 'plain', ...extra }) as Op

function view(st: BoardState, o: Partial<Parameters<typeof MarginView>[0]> = {}): string {
  return renderToStaticMarkup(createElement(MarginView, { st, stream: null, now: NOW, thinking: false, showOld: false, onToggle() {}, onPick() {}, ...o }))
}
/** the text of every element with class `cls` in the markup, in order */
const texts = (html: string, cls: string): string[] =>
  [...html.matchAll(new RegExp(`<[^>]+class="${cls}"[^>]*>(.*?)</`, 'g'))].map((m) => m[1])

describe('Flutter\'s margin', () => {
  it('empty board shows the empty copy', () => {
    const html = view(derive([]))
    expect(html).toContain('He speaks when there is something worth saying.')
    expect(html).toContain('>Flutter<')
    expect(html).toContain('listening')
    expect(html).not.toContain('earlier note')
    // a problem with no note yet: still the empty copy
    expect(view(derive([P]))).toContain('He speaks when there is something worth saying.')
  })

  it('7 notes → 1 current + 6 earlier', () => {
    const st = derive([P, ...[1, 2, 3, 4, 5, 6, 7].map((k) => think(k))])
    const m = marginNotes(st.notes, null)
    expect(m.current?.sentences).toEqual(['Note number 7.'])
    // newest first, as retired
    expect(m.earlier.map((n: ShownNote) => n.sentences[0])).toEqual([6, 5, 4, 3, 2, 1].map((k) => `Note number ${k}.`))
    const html = view(st)
    expect(html).toContain('6 earlier notes')
    expect(html).not.toContain('He speaks when')
    expect(view(st, { showOld: true })).toContain('hide earlier notes')
    expect(view(st, { showOld: true })).toContain('id="notes" class="showold"')
    // an eighth note retires the oldest out of the fold: still 6
    const st8 = derive([P, ...[1, 2, 3, 4, 5, 6, 7, 8].map((k) => think(k))])
    const m8 = marginNotes(st8.notes, null)
    expect(m8.earlier).toHaveLength(6)
    expect(m8.earlier.at(-1)?.sentences[0]).toBe('Note number 2.')
    // one earlier note: singular
    expect(view(derive([P, think(1), think(2)]))).toContain('1 earlier note<')
  })

  it('red pen note is red with label', () => {
    const st = derive([
      P,
      { t: NOW - 5000, op: 'idea', id: 'u1', on: 'P', kind: 'attempt', text: 'def ways(n):\n    return n' },
      { t: NOW - 2000, op: 'redpen', id: 'u1', line: 'return n', text: 'Try $n = 3$: count the ways by hand.' }
    ])
    const html = view(st)
    expect(html).toMatch(/class="thought red"/)
    expect(texts(html, 'tone')).toEqual(['red pen'])
    // KaTeX for the maths
    expect(html).toContain('<math')
    // a plain note has no label; warmer, colder and hint do; and only red-pen notes are red
    const tones = derive([P, think(1, 'P', { tone: 'plain' }), think(2, 'P', { tone: 'warmer' })])
    const t2 = view(tones, { showOld: true })
    expect(texts(t2, 'tone')).toEqual(['warmer'])
    expect(t2).not.toContain('thought red')
  })

  it('streamed sentences append in order', () => {
    const st = derive([P, think(1)])
    const s1: LiveStream = { base: 1, at: 'P', tone: 'warmer', sentences: ['Try the smallest case.'], since: NOW }
    const a = marginNotes(st.notes, s1)
    // the stream is the new current note; the older note is retired to the fold
    expect(a.current?.sentences).toEqual(['Try the smallest case.'])
    expect(a.earlier.map((n: ShownNote) => n.sentences[0])).toEqual(['Note number 1.'])
    const s2 = { ...s1, sentences: [...s1.sentences, 'What is $n = 1$?', 'And two?'] }
    const html = view(st, { stream: s2 })
    const shown = texts(html, 's')
    expect(shown[0]).toBe('Try the smallest case.')
    expect(shown[1]).toContain('<math')
    expect(shown[2]).toBe('And two?')
    expect(texts(html, 'tone')).toEqual(['warmer'])
    // the reply lands as a think op: the same slot (key) takes over, with the same sentences, and the stream is ignored
    const landed = derive([P, think(1), { t: NOW, op: 'think', at: 'P', text: 'Try the smallest case. What is $n = 1$? And two?', tone: 'warmer' }])
    const b = marginNotes(landed.notes, s2)
    expect(b.current?.key).toBe(marginNotes(st.notes, s2).current?.key)
    expect(b.current?.sentences).toEqual(['Try the smallest case.', 'What is $n = 1$?', 'And two?'])
    expect(b.earlier).toHaveLength(1)
    // a stream with no sentence yet shows nothing new
    expect(marginNotes(st.notes, { ...s1, sentences: [] }).current?.sentences).toEqual(['Note number 1.'])
  })

  it('a board switch clears the streamed note: an old board\'s sentence never shows on the new board', () => {
    const old: MarginStream = { id: 'coach:7', board: 'b1', base: 1, at: 'u3', tone: 'warmer', sentences: ['On the old board.'], since: NOW }
    // on its own board, for the slot it fills
    expect(liveStream(old, 'b1', 1)).toBe(old)
    expect(liveStream(old, 'b1', 2)).toBeNull() // its reply landed
    // the new board happens to have as many notes as the old stream's base: still not shown
    expect(liveStream(old, 'b2', 1)).toBeNull()
    expect(liveStream(old, null, 1)).toBeNull()
    const st = derive([P, think(1)])
    const html = view(st, { stream: liveStream(old, 'b2', st.notes.length) })
    expect(html).not.toContain('On the old board.')
    expect(texts(html, 's')).toEqual(['Note number 1.'])
  })

  it('ago() wording at 30 s, 60 s, 5 min, 2 h', () => {
    expect(ago(NOW - 30_000, NOW)).toBe('just now')
    expect(ago(NOW - 60_000, NOW)).toBe('a minute ago')
    expect(ago(NOW - 5 * 60_000, NOW)).toBe('5 minutes ago')
    expect(ago(NOW - 2 * 3600_000, NOW)).toBe('a while ago')
  })

  it('the meta line names the card in 30 characters, never the problem', () => {
    const st = derive([
      P,
      { t: NOW, op: 'question', id: 'u1', parent: 'P', text: 'How many ways are there to reach the top step?' },
      { t: NOW, op: 'idea', id: 'u2', on: 'u1', kind: 'attempt', text: 'def ways(n):\n    return n' }
    ])
    expect(noteMeta(st, 'u1', NOW - 1000, NOW)).toBe('about “How many ways are there to re…” · just now')
    expect(noteMeta(st, 'u2', NOW - 1000, NOW)).toBe('about “attempt” · just now')
    expect(noteMeta(st, 'P', NOW - 120_000, NOW)).toBe('2 minutes ago')
    const html = view(derive([P, { t: NOW, op: 'question', id: 'u1', parent: 'P', text: 'Why?' }, think(1, 'u1')]))
    expect(texts(html, 'meta')[0]).toBe('about “Why?” · just now')
  })

  it('header: thinking… while a coach call runs, now with a note under 10 s old, else listening', () => {
    const st = derive([P, think(1)])
    const cur = marginNotes(st.notes, null).current
    expect(headerState(cur, true, NOW)).toBe('thinking…')
    expect(headerState({ ...cur!, since: NOW - 4000 }, false, NOW)).toBe('now')
    expect(headerState({ ...cur!, since: NOW - 12_000 }, false, NOW)).toBe('listening')
    expect(headerState(null, false, NOW)).toBe('listening')
    expect(view(st, { thinking: true })).toContain('thinking…')
  })

  it('a note with a figure shows it; the idea picture is the newest valid live picture of the lead idea', () => {
    const fig: Fig = { w: 120, h: 40, els: [{ t: 'rect', x: 4, y: 4, w: 40, h: 30 }, { t: 'line', x1: 60, y1: 20, x2: 110, y2: 20 }], caption: 'Two steps.' }
    const text = 'Each way ends with a 1-step or a 2-step move'
    const st = derive([
      P,
      { t: NOW, op: 'idea', id: 'u1', on: 'P', kind: 'observation', text },
      { t: NOW, op: 'livefig', key: 'i:u1:' + text, fig },
      think(1, 'u1', { fig })
    ])
    expect(pictureOf(st)?.id).toBe('u1')
    const html = view(st)
    expect(html).toContain('id="picture"')
    expect(html.match(/class="dg"/g)).toHaveLength(2)
    // no live picture: no picture section
    expect(view(derive([P, think(1)]))).not.toContain('id="picture"')
  })
})
