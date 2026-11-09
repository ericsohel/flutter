/**
 * Running the editor's code before it is placed (Plan 3 Task 4a). The code runs on Task 1's Runner
 * (`window.flutter.run`) inside a small harness, so one run gives:
 *  - what the program printed (the card's output);
 *  - its error, with the line it happened on (the editor underlines it; the message is the plain one, never a fix:
 *    no "Did you mean", DISCOVERY.md rule 7);
 *  - the learner's own checks, each run against their code.
 *
 * Checks come only from the learner's cards (DISCOVERY.md rule 3): an example, counter or check card that writes a
 * call of a function this code defines and what it should give, e.g. `score('TRACE', 'CRANE') → '.GGYG'`. Never from
 * Flutter's notes or anything he picks.
 *
 * The harness reports on its own lines, each starting with \x1e (fields split by \x1f): Python writes them to stderr
 * after the program's output (the Runner puts stderr after stdout), JavaScript to its captured console. `parseRun`
 * takes them out again, so the output is exactly what the program printed.
 */
import type { RunResult } from '../../shared/api'
import type { BoardState } from '../../shared/types'

export interface Check {
  /** the call, as the learner wrote it: `score('TRACE', 'CRANE')` */
  call: string
  /** what they said it gives, a literal: `'.GGYG'` */
  want: string
  /** the card it came from, and that card's kind (example, counter or check) */
  from: string
  kind: string
}

export interface CheckResult extends Check {
  ok: boolean
  /** what the code gave (repr / JSON), or `!Error: …` */
  got: string
  /** the check could not be read in the code's language (a malformed call): it is shown as such, never as wrong,
   *  and never counts against the code */
  skipped?: boolean
}

export interface EditorRun {
  /** what the program printed (trailing blank space trimmed) */
  out: string
  /** the error line (`NameError: name 'x' is not defined`, `stopped: ran over 10 s`), when it failed */
  err?: string
  /** the line of the code the error happened on (1-based), when known */
  line?: number
  checks: CheckResult[]
  cancelled?: boolean
  /** the output hit the Runner's cap (`…output cut`) and the program was stopped: a failed run (`err` says so), whose
   *  checks that did report still count (the red pen still reads them) */
  cut?: boolean
}

/** the Runner's mark at the end of an output it stopped at the cap (main/runner.ts, main/runjs.ts) */
export const OUTPUT_CUT = '…output cut'
/** an output that ends with the Runner's cap mark: the program printed too much and was stopped */
export const outputCut = (out: string | undefined | null): boolean => /(?:^|\n)…output cut$/.test(String(out ?? '').replace(/\s+$/, ''))

/** at most this many checks per run */
const MAX_CHECKS = 8
const US = '\x1f'

/** the functions a piece of code defines (Python `def`, JavaScript `function` / `const f = (…) =>`) */
export function definedNames(src: string): string[] {
  const out = new Set<string>()
  for (const m of src.matchAll(/^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(/gm)) out.add(m[1])
  for (const m of src.matchAll(/\bfunction\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/g)) out.add(m[1])
  for (const m of src.matchAll(/^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/gm)) out.add(m[1])
  return [...out]
}

const OPEN: Record<string, string> = { '(': ')', '[': ']', '{': '}' }

/** the end (exclusive) of a balanced bracket or a quoted string starting at `i`, or -1 */
function spanEnd(s: string, i: number): number {
  const c = s[i]
  if (c === '"' || c === "'") {
    for (let j = i + 1; j < s.length; j++) {
      if (s[j] === '\\') { j++; continue }
      if (s[j] === c) return j + 1
      if (s[j] === '\n') return -1
    }
    return -1
  }
  if (!OPEN[c]) return -1
  const stack = [OPEN[c]]
  for (let j = i + 1; j < s.length; j++) {
    const d = s[j]
    if (d === '"' || d === "'") {
      const e = spanEnd(s, j)
      if (e < 0) return -1
      j = e - 1
    } else if (OPEN[d]) stack.push(OPEN[d])
    else if (d === stack[stack.length - 1]) {
      stack.pop()
      if (!stack.length) return j + 1
    } else if (d === ')' || d === ']' || d === '}') return -1
  }
  return -1
}

/** a literal at the start of `s` (a string, a number, a list / tuple / dict, a constant), or null */
function literalAt(s: string): string | null {
  if (/^["'([{]/.test(s)) {
    const e = spanEnd(s, 0)
    return e > 0 ? s.slice(0, e) : null
  }
  const m = /^(?:-?\d+(?:\.\d+)?(?:e-?\d+)?|True|False|None|true|false|null)(?![\w.])/.exec(s)
  return m ? m[0] : null
}

const SAYS = /^\s*(?:→|->|=>|==|=|gives|returns|is|should (?:be|give|return))\s*/i

/** the checks the learner wrote on their cards (example, counter or check) for the functions `src` defines */
export function checksFrom(src: string, st: BoardState): Check[] {
  const names = definedNames(src)
  if (!names.length) return []
  const out: Check[] = []
  const seen = new Set<string>()
  const re = new RegExp('(?<![\\w$.])(' + names.map((n) => n.replace(/\$/g, '\\$')).join('|') + ')\\s*\\(', 'g')
  for (const id of st.order) {
    const n = st.nodes.get(id)
    if (!n || n.type !== 'i' || !n.vis || n.struck || n.src != null) continue
    if (n.kind !== 'example' && n.kind !== 'counter' && n.kind !== 'check') continue
    const text = n.text.replace(/\$/g, '')
    for (const m of text.matchAll(re)) {
      const open = m.index! + m[0].length - 1
      const end = spanEnd(text, open)
      if (end < 0) continue
      const says = SAYS.exec(text.slice(end))
      if (!says) continue
      const want = literalAt(text.slice(end + says[0].length))
      if (!want) continue
      const call = text.slice(m.index!, end)
      const key = call + '\u0000' + want
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ call, want, from: n.id, kind: n.kind })
      if (out.length >= MAX_CHECKS) return out
    }
  }
  return out
}

/** the Python harness: the code runs as `<pen>` in its own globals; errors and checks are reported on stderr */
function pyHarness(src: string, checks: Check[]): string {
  const cs = checks.map((c) => '(' + JSON.stringify(c.call) + ', ' + JSON.stringify(c.want) + ')').join(', ')
  return [
    'import sys as _fs, traceback as _ft',
    "_fg = {'__name__': '__main__', '__builtins__': __builtins__}",
    '_fok = True',
    'def _fm(*p):',
    '    _fs.stdout.flush()',
    "    _fs.stderr.write('\\n" + '\\x1e' + "' + '" + '\\x1f' + "'.join(str(x) for x in p) + '\\n')",
    '    _fs.stderr.flush()',
    'try:',
    '    exec(compile(' + JSON.stringify(src) + ", '<pen>', 'exec'), _fg)",
    'except SystemExit as _fe:',
    '    if _fe.code not in (None, 0):',
    '        _fok = False',
    "        _fm('E', 0, 'SystemExit: ' + str(_fe.code))",
    'except BaseException as _fe:',
    '    _fok = False',
    '    if isinstance(_fe, SyntaxError):',
    '        _fn, _fx = _fe.lineno or 0, _fe.msg',
    '    else:',
    "        _ff = [f for f in _ft.extract_tb(_fe.__traceback__) if f.filename == '<pen>']",
    '        _fn, _fx = (_ff[-1].lineno if _ff else 0), str(_fe)',
    "    _fm('E', _fn, type(_fe).__name__ + (': ' + _fx if _fx else ''))",
    'if _fok:',
    '    for _fi, (_fc, _fw) in enumerate([' + cs + ']):',
    '        try:',
    "            _fk = compile(_fc, '<check>', 'eval')",
    '        except BaseException:',
    "            _fm('S', _fi)",
    '            continue',
    '        try:',
    '            _fr = repr(eval(_fk, _fg))',
    '        except BaseException as _fe:',
    "            _fr = '!' + type(_fe).__name__ + (': ' + str(_fe) if str(_fe) else '')",
    '        try:',
    '            _fx = repr(eval(_fw, {}))',
    '        except BaseException:',
    '            _fx = _fw',
    "        _fm('C', _fi, _fr, _fx)",
    ''
  ].join('\n')
}

/** lines of the JavaScript harness before the code (runjs.ts wraps the source in one more line) */
const JS_PRE = 3
/** the JavaScript harness: the code, then each check, inside one try (its functions stay in scope) */
function jsHarness(src: string, checks: Check[]): string {
  const show = '(v) => { if (typeof v === "string") return JSON.stringify(v); try { const j = JSON.stringify(v); return j === undefined ? String(v) : j } catch { return String(v) } }'
  // each check runs from a string through a direct eval (it sees the code's functions), each in its own try: a check
  // that is not valid JavaScript is skipped, and nothing in a check can break the code's own run
  const cs = checks.map((c, i) => [
    '  {',
    '    let __w; try { __w = __show(eval(' + JSON.stringify('(' + c.want + ')') + ')) } catch { __w = ' + JSON.stringify(c.want) + ' }',
    '    let __c = null; try { __c = new Function("return async () => (" + ' + JSON.stringify(c.call) + ' + ")") } catch { __fm("S", ' + i + ') }',
    '    if (__c) { try { __fm("C", ' + i + ', __show(await eval(' + JSON.stringify('(' + c.call + ')') + ')), __w) } catch (__e) { __fm("C", ' + i + ', "!" + String(__e), __w) } }',
    '  }'
  ].join('\n')).join('\n')
  return [
    'const __fm = (...p) => console.log("' + '\\x1e' + '" + p.join("' + '\\x1f' + '"))',
    'const __show = ' + show,
    'try {',
    src,
    cs,
    '} catch (__e) {',
    '  const __m = /card\\.js:(\\d+)/.exec(String(__e && __e.stack))',
    '  __fm("E", __m ? Math.max(0, +__m[1] - ' + (JS_PRE + 1) + ') : 0, String(__e))',
    '}',
    ''
  ].join('\n')
}

const TO_JS: Record<string, string> = { True: 'true', False: 'false', None: 'null' }
const TO_PY: Record<string, string> = { true: 'True', false: 'False', null: 'None' }

/** a check's text in the code's language: True / False / None and true / false / null are the same constants, so
 *  they are spelled the code's way (outside quoted strings only); nothing else is changed */
export function forLang(expr: string, lang: 'py' | 'js'): string {
  const map = lang === 'js' ? TO_JS : TO_PY
  let out = ''
  let i = 0
  while (i < expr.length) {
    const c = expr[i]
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1
      while (j < expr.length && expr[j] !== c) j += expr[j] === '\\' ? 2 : 1
      out += expr.slice(i, j + 1)
      i = j + 1
      continue
    }
    const m = /^[A-Za-z_$][\w$]*/.exec(expr.slice(i))
    if (m) {
      const prev = out.trimEnd().slice(-1)
      out += prev === '.' ? m[0] : map[m[0]] ?? m[0]
      i += m[0].length
      continue
    }
    out += c
    i++
  }
  return out
}

/** the source the Runner gets for the editor's code and its checks (each check spelled in the code's language) */
export function harness(src: string, lang: 'py' | 'js', checks: Check[] = []): string {
  const cs = checks.map((c) => ({ ...c, call: forLang(c.call, lang), want: forLang(c.want, lang) }))
  return lang === 'js' ? jsHarness(src, cs) : pyHarness(src, cs)
}

/** the Runner's result for a harness run: the program's output, its error and line, and the checks */
export function parseRun(r: RunResult, checks: Check[] = []): EditorRun {
  const marks: string[][] = []
  const text = String(r.out ?? '').replace(/\n?\x1e([^\n]*)/g, (_, m: string) => {
    marks.push(m.split(US))
    return ''
  }).replace(/\s+$/, '')
  const run: EditorRun = { out: text, checks: [] }
  if (r.cancelled) run.cancelled = true
  const e = marks.find((m) => m[0] === 'E')
  if (e) {
    run.err = e.slice(2).join(US)
    const n = Number(e[1])
    if (n > 0) run.line = n
  } else if (r.err) run.err = r.err
  else if (outputCut(text)) {
    // a flooding run is a failed run, never a clean one: the cap's mark becomes its error line (the card reads the same)
    run.out = text.slice(0, -OUTPUT_CUT.length).replace(/\s+$/, '')
    run.err = OUTPUT_CUT
    run.cut = true
  }
  for (const m of marks) {
    if (m[0] === 'S') {
      const c = checks[Number(m[1])]
      if (c) run.checks.push({ ...c, got: '', ok: false, skipped: true })
      continue
    }
    if (m[0] !== 'C') continue
    const c = checks[Number(m[1])]
    if (!c) continue
    const got = m[2] ?? ''
    const want = m[3] ?? c.want
    run.checks.push({ ...c, got, ok: !got.startsWith('!') && got === want })
  }
  return run
}

/** the card's `out` op for a run: the output, then the error line; `(no output)` when both are empty (as runs.ts) */
export function runOut(r: EditorRun): { out: string; err: boolean } {
  const text = (r.out ? r.out : '') + (r.err ? (r.out ? '\n' : '') + r.err : '')
  return { out: text || '(no output)', err: !!r.err }
}

/** the one line the editor shows for an error: `line 4 · NameError: …` */
export const errorText = (r: EditorRun): string => (r.line ? 'line ' + r.line + ' · ' : '') + (r.err ?? '')

/** a run of the editor's code (`id` is the Runner's card id for it) */
export async function runEditor(
  api: { run(id: string, src: string, lang: 'py' | 'js', board: string): Promise<RunResult> },
  id: string, src: string, lang: 'py' | 'js', board: string, checks: Check[]
): Promise<EditorRun> {
  let r: RunResult
  try {
    r = await api.run(id, harness(src, lang, checks), lang, board)
  } catch (e) {
    r = { out: '', err: String((e as Error)?.message ?? e) }
  }
  return parseRun(r, checks)
}

