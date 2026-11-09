/**
 * The Pen's local intelligence, ported from the prototype (app/lantern/lantern.html): what kind a line is (`sniff`),
 * whether it is code (`isCode`, trial 8's shape test), a light tidy that never changes meaning (`tidy`, guarded by
 * `keepsMeaning`), and the local Placer (`localPlace`): a line written on the problem goes to the open question it
 * shares the most content words with (at least 2). Pure functions.
 */
import type { BoardState, Kind } from '../../shared/types'
import { isCode } from '../../shared/derive'

export { isCode }

export type PenKind = Kind | 'question' | 'problem' | 'claim' | 'restate'

/** the kinds the chip cycles through, in order */
export const KINDS: readonly PenKind[] = [
  'question', 'example', 'observation', 'conjecture', 'attempt', 'check', 'counter', 'reframing', 'diagram', 'claim', 'restate'
]

export function sniff(s: string, hasProblem: boolean): PenKind {
  if (!hasProblem) return 'problem'
  if (/^(draw|sketch|diagram|picture)\b/i.test(s)) return 'diagram'
  if (/^(claim|answer)\s*:/i.test(s)) return 'claim'
  if (/\?\s*$/.test(s)) return 'question'
  if (isCode(s)) return 'attempt'
  if (/^(but|counter)|✗|wrong|fails|breaks/i.test(s)) return 'counter'
  if (/✓|works|passes/i.test(s)) return 'check'
  if (/^(maybe|perhaps|i think|i bet|what if|guess|conjecture)/i.test(s)) return 'conjecture'
  if (/^(really|so it's|it's really|it’s really|reframe|in other words)/i.test(s)) return 'reframing'
  if (/\[.*\]|=\s*-?\d|e\.g\./.test(s)) return 'example'
  return 'observation'
}

/** spacing, arrows and relations, a lone "i", a first capital — never a word or a number more or less */
export function tidy(t0: string): string {
  const t = String(t0).replace(/[ \t]+/g, ' ').trim()
    .replace(/\s*->\s*/g, ' → ').replace(/\s*!=\s*/g, ' ≠ ').replace(/\s*<=\s*/g, ' ≤ ').replace(/\s*>=\s*/g, ' ≥ ')
    .replace(/(^|\s)i(?=['’](m|ve|d|ll)\b)/g, '$1I')
    .replace(/\b(can|do|did|should|could|would|will|may|must|have|am|if|so|then|when|maybe)\s+i(?=\s+[a-z]{2,})/gi, '$1 I')
    .replace(/(^|[.!?]\s+)i(?=\s+(am|have|had|think|want|need|keep|see|know|can|will|should|could|tried|try|use|get|just|only|also|guess)\b)/g, '$1I')
    .replace(/\s+([,.;:!?])(?=\s|$)/g, '$1')
  return /^[a-z]{2,}\s+(?![=([])/.test(t) && !/^(nums|arr|def|let|const|for|while|if|return|print)\b/.test(t)
    ? t.charAt(0).toUpperCase() + t.slice(1)
    : t
}

const nums = (t: string): string => (String(t).match(/\d+(?:\.\d+)?/g) ?? []).sort().join(',')

/** a rewording keeps the meaning when it keeps every number and about the same length */
export function keepsMeaning(orig: string, next: unknown): boolean {
  if (!next || typeof next !== 'string') return false
  const n = next.trim()
  return !!n && nums(orig) === nums(n) && n.length <= orig.length * 1.6 + 30 && n.length >= orig.length * 0.5
}

export const STOP: ReadonlySet<string> = new Set(
  'the a an and or but of to in on for is are be it this that i my we can do does how what why when where which with as at by from if so not into than then there these those was were will would should could have has had me you your its about'.split(' ')
)

/** content words: lower case, no maths, no stop words, longer than 2 letters */
export const words = (t: string): Set<string> =>
  new Set(String(t).toLowerCase().replace(/\$[^$]*\$/g, ' ').match(/[a-z][a-z0-9]+/g)?.filter((w) => !STOP.has(w) && w.length > 2) ?? [])

/** a line written on the problem goes to the open, shown question sharing the most content words (≥ 2) */
export function localPlace(text: string, on: string, state: BoardState): string {
  const q = state.nodes.get(on)
  if (!q || q.type !== 'P') return on
  const ws = words(text)
  let best = on
  let bs = 1
  for (const id of state.order) {
    const c = state.nodes.get(id)
    if (!c || c.type !== 'q' || !c.open || !c.vis) continue
    const cw = words(c.text)
    let s = 0
    ws.forEach((w) => { if (cw.has(w)) s++ })
    if (s > bs) {
      bs = s
      best = c.id
    }
  }
  return best
}

/** a first line that reads as code the moment it is typed (stricter than `isCode`: "for example" is words). `if …:`,
 *  `while …:`, `import …` and `@…` are read more closely (`codeLine`): they begin sentences too */
const CODE_LINE =
  /^(?:(?:async\s+)?def \w|class \w+\s*[:(]|from [\w.]+ import |print\(|function[\s*]|(?:const|let|var) \w+\s*=|console\.\w|for \w+(?:\s*,\s*\w+)* in .*:)/
/** `import x`, `import x.y as z, w`: the whole line, nothing else */
const IMPORT_LINE = /^import\s+[A-Za-z_][\w.]*(?:\s+as\s+[A-Za-z_]\w*)?(?:\s*,\s*[A-Za-z_][\w.]*(?:\s+as\s+[A-Za-z_]\w*)?)*\s*;?\s*$/
/** a decorator: `@name`, `@a.b`, `@name(…)`, alone on its line */
const DECORATOR = /^@[A-Za-z_][\w.]*(?:\(.*\))?\s*$/
/** `if …:` / `while …:` (the condition) */
const BLOCK = /^(?:if|elif|while)\s+(.+?)\s*:\s*$/
/** a condition shaped like code: an operator, a call, an index, a number, a literal, or one name (`if done:`) */
const CODE_COND = /[()[\]=<>!%+\-*/.]|\d|^(?:not\s+)?[A-Za-z_]\w*$|\b(?:True|False|None)\b|^\w+\s+(?:is|in)\s+(?:not\s+)?(?:None|True|False)$/

/** line `i` of `raw` (its lines, untrimmed) reads as code: a block opener (`if`, `while`) counts only with a code-shaped
 *  condition or an indented line after it; `import` only as a whole import line; `@` only as a decorator */
function codeLine(raw: string[], i: number): boolean {
  const l = raw[i].trim()
  if (CODE_LINE.test(l)) return true
  const b = BLOCK.exec(l)
  if (b) {
    if (CODE_COND.test(b[1])) return true
    // an indented line after it: its body ("if n is odd:\n    n = 3*n + 1")
    const ind = (s: string) => s.length - s.trimStart().length
    const next = raw.slice(i + 1).find((s) => s.trim())
    return next != null && ind(next) > ind(raw[i])
  }
  if (/^import\s/.test(l)) return IMPORT_LINE.test(l)
  if (l.startsWith('@')) return DECORATOR.test(l)
  return false
}

/** the Pen grows into the code editor (Plan 3 Task 4a): the line starts as code, or a line of a pasted block does.
 *  Words stay words: "if n is odd: it halves", "while it runs: …", "import the data" and "@bob" never open it */
export function looksLikeCode(s: string): boolean {
  const raw = s.split('\n')
  const at = raw.map((l, i) => (l.trim() ? i : -1)).filter((i) => i >= 0)
  if (!at.length) return false
  return codeLine(raw, at[0]) || (at.length > 1 && at.some((i) => codeLine(raw, i) || /^return\b/.test(raw[i].trim())))
}

/** the kind of a line of words (code goes to the editor): line breaks read as spaces, and a line `sniff` would call
 *  code but `looksLikeCode` does not ("for each guess…") is an observation */
export function wordsKind(s: string, hasProblem: boolean): PenKind {
  const k = sniff(s.replace(/\s*\n\s*/g, ' '), hasProblem)
  return k === 'attempt' ? 'observation' : k
}
