/**
 * The red pen that runs (Plan 3 Task 3, amended by Eric 2026-11-08: "the red pen runs only the learner's own
 * examples"; app/living/wordle/DISCOVERY.md rules 3 and 6).
 *
 * A red pen here is never a test Flutter picks. It is one of the learner's own checks (an example, counter or check
 * card that writes a call of a function their code defines and what it should give: `checksFrom`, the same source as
 * the editor's run panel) that failed when their code ran:
 *  - `parseTest` takes only such a call, and only when it is runnable: one call on one line of at most 160 characters,
 *    its arguments plain literals (`LITARGS`, the audit build's runTest, app/lantern-audit/lantern.html L656-662), its
 *    function defined in the card;
 *  - after a run (a card's `▶ run`, the editor placing its code, a small fix), `redpenOps` gives one `redpen` op per
 *    check card that failed, de-duplicated against the red pens still live on that piece. The op stores what ran and
 *    what it gave (`{id, line, from, test, result}`), so a replay derives it and never runs anything;
 *  - it stays red until a later version of the piece passes that check: then one `redpen` op with `ok` says so in a
 *    plain note (never red: red only means wrong);
 *  - the underlined line is the line that defines the function (or the op's own `line`, when a later version still
 *    has it).
 * The coach's `redpen` move is text only (agents/coach.ts), as before.
 */
import type { BoardNode, BoardState, Op, Red } from '../../shared/types'
import { ellipsize } from '../../shared/text'
import { checksFrom, definedNames, harness, outputCut, type Check, type CheckResult } from '../pen/runcode'
import { codeName } from '../model/program'

const LIT = String.raw`(?:-?\d+(?:\.\d+)?|"[^"\\\n]*"|'[^'\\\n]*'|True|False|None|true|false|null|\[[^\[\]()\n]*\]|\{[^{}()\n]*\})`
/** a test's arguments: plain literals (numbers, strings, constants, flat lists and dicts; a list or dict body is only
 *  kept free of brackets and parentheses, so it can hold no call), comma-separated. The
 *  audit build's LITARGS, with the commas required between literals (optional commas let a long run of digits
 *  backtrack exponentially) */
export const LITARGS = new RegExp(String.raw`^\s*(?:${LIT}(?:\s*,\s*${LIT})*\s*,?)?\s*$`)
const CALL = /^([A-Za-z_]\w*)\((.*)\)$/
export const MAX_TEST = 160

export interface ParsedTest {
  fn: string
  /** the check card it was taken from */
  from: string
  check: Check
  /** the source the Runner gets: the code, then this one test (pen/runcode.ts harness) */
  harness: string
}

/**
 * A runnable red pen test, or null. `expr` must be one of the learner's own checks for `src` on this board (never a
 * call Flutter wrote), a single call on one line of at most 160 characters, with literal arguments, of a function
 * `src` defines.
 */
export function parseTest(expr: string, src: string, lang: 'py' | 'js', st: BoardState): ParsedTest | null {
  const r = runnable(expr, src, checksFrom(src, st))
  return r && { ...r, harness: harness(src, lang, [r.check]) }
}

/** parseTest's rule without the harness, against the checks already read from the board (for loops) */
function runnable(expr: string, src: string, checks: readonly Check[]): Omit<ParsedTest, 'harness'> | null {
  const e = String(expr ?? '').trim()
  const m = CALL.exec(e)
  if (!m || /\n/.test(e) || e.length > MAX_TEST || !LITARGS.test(m[2])) return null
  if (!definedNames(src).includes(m[1])) return null
  const check = checks.find((c) => c.call.trim() === e)
  if (!check) return null
  return { fn: m[1], from: check.from, check }
}

/** the learner's checks for `src` that a red pen may run (their own, and runnable) */
export function testsFor(src: string, st: BoardState): Check[] {
  const checks = checksFrom(src, st)
  return checks.filter((c) => runnable(c.call, src, checks))
}

/** the line of `src` that defines `fn` (trimmed), or null */
export function defLine(src: string, fn: string): string | null {
  const f = fn.replace(/\$/g, '\\$')
  const re = new RegExp(String.raw`^\s*(?:(?:async\s+)?def\s+${f}\s*\(|(?:async\s+)?function\s*\*?\s*${f}\s*\(|(?:const|let|var)\s+${f}\s*=)`)
  return src.split('\n').find((l) => re.test(l))?.trim() ?? null
}

const fnOf = (test: string): string => CALL.exec(test.trim())?.[1] ?? ''

/** what a test gave, as a note says it: the value, or `raises Error: …` */
const said = (got: string): string => (got.startsWith('!') ? 'raises ' + got.slice(1) : got)
const short = (s: string): string => ellipsize(s.replace(/\$/g, ''), 48)

/** the red note: it names the card the check came from and says both sides, never which is right (the check itself
 *  may be the mistake), e.g. `your counter: score('SPEED', 'ABIDE') gives '..YYY'; your card says '...Y.'` */
export function redText(kind: string, test: string, result: string, want: string): string {
  return 'your ' + kind + ': ' + short(test) + ' gives ' + short(said(result)) + '; your card says ' + short(want)
}

/** the plain note when a later version passes it */
export function passText(kind: string, test: string, result: string): string {
  return 'your ' + kind + ': ' + short(test) + ' now gives ' + short(result) + ', as it says'
}

/** the cards of `n`'s piece (every code card with its name, folded versions too), in board order; a card with no
 *  name is a piece of its own */
function pieceCards(st: BoardState, n: BoardNode): BoardNode[] {
  const name = n.src != null ? codeName(n.src) : null
  if (!name) return [n]
  const out: BoardNode[] = []
  for (const id of st.order) {
    const k = st.nodes.get(id)
    if (k && k.type === 'i' && k.src != null && codeName(k.src) === name) out.push(k)
  }
  return out
}

/** a check card still stands: on the board and not struck (as checksFrom reads them) */
const stands = (st: BoardState, from: string): boolean => {
  const c = st.nodes.get(from)
  return !!c && c.vis && !c.struck
}

/**
 * The red pens still live on `n`'s piece, as `n` sees them: every check red pen on the piece's cards up to `n`, in
 * time order, a later pass taking it back. Keyed by the check card; one whose card was struck or is gone is dropped.
 */
export function liveReds(st: BoardState, n: BoardNode): Map<string, Red> {
  // a board with no check red pen at all (most boards): nothing to scan
  if (!st.reds) return new Map()
  const cards = pieceCards(st, n)
  const upTo = cards.indexOf(n)
  const all = (upTo < 0 ? [n] : cards.slice(0, upTo + 1)).flatMap((k) => k.reds ?? [])
  all.sort((a, b) => a.t - b.t)
  const live = new Map<string, Red>()
  for (const r of all) {
    if (r.ok) live.delete(r.from)
    else live.set(r.from, r)
  }
  for (const from of [...live.keys()]) if (!stands(st, from)) live.delete(from)
  return live
}

/** the lines of a code card the red pen underlines: the coach's old red pens' lines, then each live check's (its own
 *  line when the card still has it, else the line that defines its function) */
export function redLines(st: BoardState, n: BoardNode): string[] {
  if (n.src == null) return []
  const out = [...(n.redl ?? [])]
  for (const r of liveReds(st, n).values()) {
    const has = r.line.trim() && n.src.split('\n').some((l) => l.trim() === r.line.trim())
    const l = has ? r.line.trim() : defLine(n.src, fnOf(r.test))
    if (l && !out.includes(l)) out.push(l)
  }
  return out
}

/** which of `lines` (a card's code lines) each red line underlines: the first non-blank line that contains it, or
 *  that it contains (the prototype's redpen, lantern.html L512) */
export function redIndexes(lines: string[], red: string[]): Set<number> {
  const out = new Set<number>()
  for (const want0 of red) {
    const want = String(want0).trim()
    if (!want) continue
    const i = lines.findIndex((l) => l.trim() && (l.includes(want) || want.includes(l.trim())))
    if (i >= 0) out.add(i)
  }
  return out
}

/**
 * The red pen after a run of card `id` (`st`: the board with that run's `out` applied): one `redpen` op for each
 * check card whose runnable checks failed, unless that card is already red on this piece; one `ok` op for each card
 * that was red and now passes. A skipped check, or one that is not a runnable test of the learner's own, gives
 * nothing. Nothing at all when the run failed (a run whose output was cut at the cap still reads the checks that
 * reported).
 */
export function redpenOps(st: BoardState, id: string, results: readonly CheckResult[], t: number): Op[] {
  const n = st.nodes.get(id)
  if (!n || n.type !== 'i' || n.src == null || (n.err && !outputCut(n.out)) || !results.length) return []
  const src = n.src
  const checks = checksFrom(src, st)
  const by = new Map<string, CheckResult[]>()
  for (const r of results) {
    if (r.skipped || !runnable(r.call, src, checks)) continue
    const a = by.get(r.from)
    if (a) a.push(r)
    else by.set(r.from, [r])
  }
  const live = liveReds(st, n)
  const out: Op[] = []
  for (const [from, rs] of by) {
    const card = st.nodes.get(from)
    const kind = card?.kind ?? 'check'
    const bad = rs.find((r) => !r.ok)
    if (bad) {
      if (live.has(from)) continue
      out.push({
        t, op: 'redpen', id, line: defLine(src, fnOf(bad.call)) ?? '', text: redText(kind, bad.call, bad.got, bad.want),
        from, test: bad.call, result: bad.got, want: bad.want
      })
    } else if (live.has(from)) {
      const r = rs[0]
      out.push({ t, op: 'redpen', id, line: '', text: passText(kind, r.call, r.got), from, test: r.call, result: r.got, want: r.want, ok: true })
    }
  }
  return out
}
