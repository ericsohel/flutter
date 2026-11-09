/**
 * Guards on what the models say. Pure. Ported from the prototype (app/lantern/lantern.html):
 * parseReply (L691), keepsMeaning (L902-904), boardNumbers/leakFree (L833-834), normFig/figIssues (L277-279),
 * worthDrawing (L854-856), leadIdea (L831). noteGuard is new: the prototype had no guard for ids, numbers or method names in notes.
 */
import type { BoardNode, BoardState, Fig } from '../../shared/types'
import { keepsMeaning } from '../pen/sniff'
import { plainText, problemText } from './board'
import { tidyLabelsLint, figObstacles, labelBox, segHitsBox } from './figlint'

/** accepts the Scribe's rewording only if it keeps every number and about the same length (already ported in pen/sniff) */
export { keepsMeaning }

/** L691: the first `[` or `{` to the last `]` or `}`; null when there is none or it does not parse. Never throws. */
export function parseReply(text: string): unknown | null {
  try {
    const m = String(text ?? '').match(/[\[{][\s\S]*[\]}]/)
    return m ? JSON.parse(m[0]) : null
  } catch {
    return null
  }
}

const boardWords = (st: BoardState): string => {
  const parts: string[] = []
  for (const n of st.nodes.values()) parts.push((n.text || '') + ' ' + (n.claim || '') + ' ' + (n.src || '') + ' ' + (n.out || ''))
  return parts.join(' ') + ' ' + problemText(st)
}

/** L833: every digit run written on the board (card text, claims, code, outputs, the problem) */
export function boardNumbers(st: BoardState): Set<string> {
  return new Set(boardWords(st).match(/\d+/g) || [])
}

/** L833-834: removes every figure text label with a number the board does not have (the input is not changed) */
export function leakFree(fig: Fig, st: BoardState): Fig {
  const have = boardNumbers(st)
  return { ...fig, els: fig.els.filter((e) => e.t !== 'text' || (String(e.s).match(/\d+/g) || []).every((x) => have.has(x))) }
}

/** a caption (or any text) keeps only its sentences whose numbers are all in `have` (leakFree covers the labels) */
export function captionFree(caption: string, have: Set<string>): string {
  const parts = caption.match(/[^.!?]+[.!?]*\s*/g) ?? []
  return parts.filter((s) => (s.match(/\d+/g) || []).every((x) => have.has(x))).join('').trim()
}

/** L277-278: labels over 32 characters move into the caption */
export function normFig(f: Fig): Fig {
  if (!f || !Array.isArray(f.els)) return f
  const long = f.els.filter((e) => e.t === 'text' && String(e.s ?? '').length > 32)
  if (!long.length) return f
  const extra = long.map((e) => String((e as { s: unknown }).s).trim().replace(/[.;,]?$/, '.')).join(' ')
  return { ...f, els: f.els.filter((e) => !long.includes(e)), caption: ((f.caption ? String(f.caption).trim().replace(/[.;,]?$/, '.') + ' ' : '') + extra).slice(0, 400) }
}

/** L279: how many labels still touch a shape or another label after tidying (0 is the only acceptable answer) */
export function figIssues(f: Fig): number {
  if (!f || !Array.isArray(f.els)) return 0
  const g = normFig(f)
  const els = tidyLabelsLint(g.els).filter((e) => !e._drop)
  const segs = figObstacles(els)
  const bs = els.filter((e) => e.t === 'text').map(labelBox)
  let n = 0
  bs.forEach((b, i) => {
    if (segs.some((s) => segHitsBox(s, b, 0)) || bs.some((c, j) => j !== i && b.x < c.x + c.w && b.x + b.w > c.x && b.y < c.y + c.h && b.y + b.h > c.y)) n++
  })
  return n
}

/** L854-856: no picture for the problem, an import/setup line, fewer than 4 words, or code with fewer than 2 real lines */
export function worthDrawing(n: BoardNode | undefined | null): boolean {
  if (!n || n.type === 'P') return false
  const t = String(n.src || n.claim || n.text || '').trim()
  if (n.src) {
    const lines = t.split('\n').filter((l) => l.trim() && !/^\s*(from\s+\S+\s+import|import\s|#|@)/.test(l))
    return lines.length >= 2
  }
  return plainText(t).split(/\s+/).length >= 4 && !/^(from\s+\S+\s+)?import\s/.test(t)
}

/**
 * L831: the newest card worth a picture that is not the problem, struck, refuted, a counterexample, a check, an open question or red-penned.
 * `hasPicture` is the prototype's figOf (built-in picture or a stored live one); the default looks at the live pictures the board holds.
 */
export function leadIdea(st: BoardState, hasPicture?: (n: BoardNode) => boolean): BoardNode | null {
  const has = hasPicture ?? ((n: BoardNode) => worthDrawing(n) && !!(n.fig || st.liveFigs['i:' + n.id + ':' + (n.claim || n.text || '')]))
  const all = st.order.map((id) => st.nodes.get(id)).filter((n): n is BoardNode => !!n)
  for (const n of all.reverse()) {
    if (n.type === 'P' || n.struck || n.refuted || n.kind === 'counter' || n.kind === 'check') continue
    if (n.type === 'q' && n.open) continue
    if (n.type === 'i' && n.redpen) continue
    if (has(n)) return n
  }
  return null
}

/** The method and technique names a note may not use unless the board already says them (OWN_WORDS, enforced). */
export const METHOD_WORDS: readonly string[] = [
  'sliding window', 'two pointers', 'hash map', 'dynamic programming', 'DP', 'binary search', 'induction',
  'recursion', 'memoization', 'greedy', 'backtracking', 'BFS', 'DFS', 'modular arithmetic', 'pigeonhole', 'contradiction', 'descent'
]
const methodRe = (w: string): RegExp => new RegExp('(?<![A-Za-z0-9])' + w.replace(/ /g, '[\\s-]+') + '(?![A-Za-z0-9])', 'i')
const METHOD_RES = METHOD_WORDS.map((w) => [w, methodRe(w)] as const)

/** "try n = 4": a single-letter variable, `=` or ` is `, and a whole number 0 to 12 is a small case to try, not a result: not counted as off-board */
const CASE_PARAM = /(?<![A-Za-z0-9])[A-Za-z]\s*(?:=|\s+is\s+)\s*(\d{1,2})(?!\d|\.\d)/g
const withoutCaseParams = (s: string): string => s.replace(CASE_PARAM, (m, d: string) => (+d <= 12 ? ' ' : m))

/** True when the text holds an internal id (`#u6`, `#P`, a board card's `#id`, or a standalone `u6`). */
export function hasInternalId(text: string, st: BoardState): boolean {
  const s = String(text ?? '')
  // an internal id is never shown, on the board or not (an undone or deleted card's id is still internal)
  if (/(?<![A-Za-z0-9])#(?:P|[A-Za-z]+\d+)(?![A-Za-z0-9])/.test(s)) return true
  for (const id of st.nodes.keys()) if (new RegExp('(?<![A-Za-z0-9])#' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9])').test(s)) return true
  return /(?<![A-Za-z0-9#])u\d+(?![A-Za-z0-9])/.test(s)
}

/**
 * True when a sentence of Flutter's may be shown. It fails (false) on:
 * an internal id (`#u6`, `#P`, or a standalone `u6`), a number that is not on the board (except a small case parameter such as `n=4`), or a method name the board has not said.
 * Numbers the board has include the learner's own, so a sentence that only repeats them passes.
 */
export function noteGuard(sentence: string, st: BoardState): boolean {
  const s = String(sentence ?? '')
  if (hasInternalId(s, st)) return false
  const have = boardNumbers(st)
  for (const d of withoutCaseParams(s).match(/\d+/g) || []) if (!have.has(d)) return false
  const board = boardWords(st)
  for (const [, re] of METHOD_RES) if (re.test(s) && !re.test(board)) return false
  return true
}
