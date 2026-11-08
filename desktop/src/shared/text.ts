/**
 * Cutting text for labels and titles at whole graphemes (what a reader sees as one character): an emoji with a
 * skin tone or a ZWJ sequence, a flag, a letter with its combining marks (Arabic harakat, Hebrew niqqud, accents)
 * is kept or dropped whole, never split into a lone surrogate or a bare mark.
 */
const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

/** the graphemes of `s` (code points where Intl.Segmenter is missing) */
export function graphemes(s: string): string[] {
  return seg ? Array.from(seg.segment(s), (g) => g.segment) : Array.from(s)
}

/** `s` if it has at most `k` graphemes, else its first k − 1 and an ellipsis */
export function ellipsize(s: string, k: number): string {
  if (s.length <= k) return s // k UTF-16 units are at most k graphemes
  const g = graphemes(s)
  return g.length > k ? g.slice(0, Math.max(0, k - 1)).join('') + '…' : s
}

/** the longest prefix of `s` made of whole graphemes and at most `max` UTF-16 units (a store limit) */
export function cutUnits(s: string, max: number): string {
  if (s.length <= max) return s
  let out = ''
  for (const g of graphemes(s)) {
    if (out.length + g.length > max) break
    out += g
  }
  return out
}
