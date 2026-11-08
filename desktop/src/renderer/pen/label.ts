/** The Pen's short labels: `on “…”` (its target) and the hint's question names, cut at whole graphemes. */
import type { BoardState } from '../../shared/types'
import { ellipsize } from '../../shared/text'

/** at most k graphemes (an emoji, a flag or a letter with its marks is never split) */
export const trim = ellipsize
/** a card's text on one line, with $…$ math shown as its source */
export const plain = (s: string): string => String(s).replace(/\$([^$]*)\$/g, '$1').replace(/\s+/g, ' ').trim()

export function onLabel(st: BoardState, target: string): string {
  const n = st.nodes.get(target)
  if (!n || n.type === 'P') return 'on the problem'
  return 'on “' + trim(plain(n.text || n.kind || ''), 28) + '”'
}
