/** The Pen's short labels: `on “…”` (its target), question names cut at whole graphemes, and the slim line. */
import type { BoardState, Kind } from '../../shared/types'
import { ellipsize } from '../../shared/text'
import { GLYPH } from '../render/glyphs'
import { localPlace, type PenKind } from './sniff'

/** at most k graphemes (an emoji, a flag or a letter with its marks is never split) */
export const trim = ellipsize
/** a card's text on one line, with $…$ math shown as its source */
export const plain = (s: string): string => String(s).replace(/\$([^$]*)\$/g, '$1').replace(/\s+/g, ' ').trim()

export function onLabel(st: BoardState, target: string): string {
  const n = st.nodes.get(target)
  if (!n || n.type === 'P') return 'on the problem'
  return 'on “' + trim(plain(n.text || n.kind || ''), 28) + '”'
}

/** a piece of the slim line: plain words, the kind (`k`; `r` when red), a question's name (`q`) or a card's (`m`) */
export interface Part { t: string; c?: 'k' | 'r' | 'q' | 'm' }

const nameOf = (st: BoardState, id: string): Part => {
  const n = st.nodes.get(id)
  return !n || n.type === 'P' ? { t: 'the problem' } : { t: trim(plain(n.text || ''), 48), c: 'q' }
}

/**
 * The Pen's slim line (Plan 3 Task 4a, sheet app/living/pen/words-states.png): what the line will land as and where,
 * said before Enter, as place() will do it: "lands as ◇ example under How do I score a guess?". A question opens
 * from the target, a claim closes it, a counter names what it refutes when the Pen decides that (without Claude;
 * with him the Scribe decides, so the line only says where), and a line on the problem goes to the open question it
 * shares the most words with (the local Placer).
 */
export function landsAs(st: BoardState, target: string, text: string, kind: PenKind, scribe: boolean): Part[] {
  if (!st.nodes.has('P') || kind === 'problem') return [{ t: 'becomes the problem' }]
  const from = st.nodes.has(target) ? target : 'P'
  const fq = st.nodes.get(from)!
  if (kind === 'restate') return [{ t: 'rewrites the problem' }]
  if (kind === 'question') return [{ t: 'opens ' }, { t: '○ a new question', c: 'k' }, { t: ' from ' }, nameOf(st, from), { t: ' · your next lines go under it' }]
  if (kind === 'claim') {
    if (fq.type === 'q' && fq.open) return [{ t: 'closes ' }, { t: '● ', c: 'k' }, nameOf(st, from), { t: ' with your claim' }]
    if (fq.type === 'P') return [{ t: 'lands as ' }, { t: '● your answer', c: 'k' }, { t: ' to the problem' }]
    kind = 'observation'
  }
  const k = kind as Kind
  const at = localPlace(text, from, st)
  const glyph = { t: GLYPH[k] + ' ' + k, c: k === 'counter' ? 'r' : 'k' } as Part
  if (k === 'counter' && !scribe) {
    const v = st.order.map((id) => st.nodes.get(id)!).filter((n) => n.parent === at && n.vis && (n.kind === 'conjecture' || n.kind === 'attempt')).pop()
    if (v) return [{ t: 'lands as ' }, glyph, { t: ', refuting ' }, { t: trim(plain(v.src ? v.src.split('\n')[0] : v.text), 40), c: 'm' }]
  }
  return [{ t: 'lands as ' }, glyph, { t: ' under ' }, nameOf(st, at)]
}
