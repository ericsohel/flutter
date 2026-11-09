/**
 * The code editor (Plan 3 Task 4a): its keys as StateCommands on an EditorState (no DOM), the run harness on this
 * Mac's own python3 and the forked JavaScript runner (the Runner, Task 1), the learner's own checks, code versions in
 * derive and place, failed runs in the coach's board text, and the Pen's slim "lands as" line.
 */
import { describe, it, expect, afterEach } from 'vitest'
import { fork } from 'node:child_process'
import path from 'node:path'
import { EditorSelection, EditorState } from '@codemirror/state'
import { Runner, type JsChild } from '../../src/main/runner'
import { makeResolveBin } from '../../src/main/brain/path'
import { atEmptyLastLine, insertTab, newlineIndent, nextIndent, pieceName } from '../../src/renderer/pen/editor'
import { checksFrom, definedNames, errorText, forLang, harness, parseRun, runOut, type Check } from '../../src/renderer/pen/runcode'
import { derive } from '../../src/shared/derive'
import { nextId, placeCode, placeVersion, type PlaceSession } from '../../src/renderer/pen/place'
import { boardText } from '../../src/renderer/agents/board'
import { coachRequest } from '../../src/renderer/agents/coach'
import { landsAs } from '../../src/renderer/pen/label'
import type { Op } from '../../src/shared/types'

// ---------- keys ----------

/** run a StateCommand on `doc` with the caret at `|`; the new doc with the caret marked */
function press(doc: string, cmd: typeof insertTab): string {
  const at = doc.indexOf('|')
  let st = EditorState.create({ doc: doc.replace('|', ''), selection: EditorSelection.cursor(at) })
  cmd({ state: st, dispatch: (tr) => { st = tr.state } })
  const h = st.selection.main.head
  const s = st.doc.toString()
  return s.slice(0, h) + '|' + s.slice(h)
}

describe('the editor keys', () => {
  it('indent rules', () => {
    expect(nextIndent('def f(a):')).toBe('    ')
    expect(nextIndent('    for x in a:   ')).toBe('        ')
    expect(nextIndent('    return a')).toBe('    ')
    expect(nextIndent('function f(a) {')).toBe('    ')
    expect(nextIndent('x = 1')).toBe('')
    // Enter keeps the indent, adding 4 spaces after a colon
    expect(press('def f(a):|', newlineIndent)).toBe('def f(a):\n    |')
    expect(press('def f(a):\n    s = 0|', newlineIndent)).toBe('def f(a):\n    s = 0\n    |')
    expect(press('def f(a):\n    for x in a:|', newlineIndent)).toBe('def f(a):\n    for x in a:\n        |')
    // only what is before the caret counts
    expect(press('if x:| y', newlineIndent)).toBe('if x:\n    | y')
    // Tab inserts 4 spaces
    expect(press('def f(a):\n|', insertTab)).toBe('def f(a):\n    |')
    expect(press('x|y', insertTab)).toBe('x    |y')
  })

  it('Enter on an empty last line places; anywhere else it is a new line', () => {
    const at = (doc: string) => {
      const i = doc.indexOf('|')
      return atEmptyLastLine(EditorState.create({ doc: doc.replace('|', ''), selection: EditorSelection.cursor(i) }))
    }
    expect(at('def f(a):\n    return a\n|')).toBe(true)
    expect(at('def f(a):\n    return a\n    |')).toBe(true)
    expect(at('def f(a):\n|\n    return a')).toBe(false) // not the last line
    expect(at('def f(a):\n    return a|')).toBe(false) // the line has code
    expect(at('|')).toBe(false) // nothing written
    expect(at('\n\n|')).toBe(false)
  })

  it('a piece is named from its first definition', () => {
    expect(pieceName('def score(guess, secret):\n    pass')).toBe('score')
    expect(pieceName('import math\n\ndef area(r):\n    return r')).toBe('area')
    expect(pieceName('function play(w) {}')).toBe('play')
    expect(pieceName('const valid = (w) => w.length === 5')).toBe('valid')
    expect(pieceName('for k in range(3):\n    print(k)')).toBe('code')
  })
})

// ---------- running ----------

const RUNJS = path.join(__dirname, '../../src/main/runjs.ts')
const forkJs = (): JsChild => {
  const c = fork(RUNJS, ['--flutter-runjs'], { silent: true, execArgv: [] })
  return {
    send: (m) => { c.send(m) },
    onMessage: (fn) => { c.on('message', fn) },
    onExit: (fn) => { c.on('exit', (code) => fn(code)) },
    kill: () => { c.kill('SIGKILL') }
  }
}
const resolve = makeResolveBin()
let runners: Runner[] = []
afterEach(() => {
  for (const r of runners) r.shutdown()
  runners = []
})
async function run(src: string, lang: 'py' | 'js' = 'py', checks: Check[] = []) {
  const r = new Runner({ python: () => resolve('python3'), forkJs })
  runners.push(r)
  return parseRun(await r.run('b1', 'pen', harness(src, lang, checks), lang), checks)
}

const SCORE = [
  'def score(guess, secret):',
  "    out = []",
  '    for g, s in zip(guess, secret):',
  "        if g == s: out.append('G')",
  "        elif g in secret: out.append('Y')",
  "        else: out.append('.')",
  "    return ''.join(out)"
].join('\n')

describe('running the editor code', () => {
  it('a clean run gives exactly what the program printed', async () => {
    const r = await run('for k in range(3):\n    print(k * k)')
    expect(r).toEqual({ out: '0\n1\n4', checks: [] })
    expect(runOut(r)).toEqual({ out: '0\n1\n4', err: false })
    expect(runOut(await run('x = 1'))).toEqual({ out: '(no output)', err: false })
    // output without a final newline, and on stderr, is kept as it is
    expect((await run("import sys\nsys.stdout.write('ab')")).out).toBe('ab')
  }, 20000)

  it('an error names its line and the plain message, never a fix', async () => {
    const r = await run("def f(a):\n    seen = {}\n    for x in a:\n        sen[x] = 1\n    return seen\nprint('before')\nf([1])")
    expect(r.out).toBe('before')
    expect(r.err).toBe("NameError: name 'sen' is not defined")
    expect(r.line).toBe(4)
    expect(errorText(r)).toBe("line 4 · NameError: name 'sen' is not defined")
    expect(runOut(r)).toEqual({ out: "before\nNameError: name 'sen' is not defined", err: true })
    // a syntax error: its line, its message
    const s = await run('def f(a):\n    return a +\nprint(1)')
    expect(s.line).toBe(2)
    expect(s.err).toMatch(/^SyntaxError: /)
    expect(s.out).toBe('')
    // sys.exit(0) is clean; another code is not
    expect((await run('import sys\nprint(1)\nsys.exit(0)')).err).toBeUndefined()
    expect((await run('import sys\nsys.exit(3)')).err).toBe('SystemExit: 3')
  }, 20000)

  it('the learner\'s checks run against their code: right or wrong, never graded by anything else', async () => {
    const checks: Check[] = [
      { call: "score('TRACE', 'CRANE')", want: "'.GGYG'", from: 'u3', kind: 'example' },
      { call: "score('SPEED', 'ABIDE')", want: "'..Y.Y'", from: 'u5', kind: 'counter' },
      { call: 'score(1, 2)', want: "'x'", from: 'u6', kind: 'check' }
    ]
    const r = await run(SCORE, 'py', checks)
    expect(r.err).toBeUndefined()
    expect(r.out).toBe('')
    expect(r.checks.map((c) => [c.from, c.ok, c.got])).toEqual([
      ['u3', true, "'.GGYG'"],
      ['u5', false, "'..YYY'"],
      ['u6', false, "!TypeError: 'int' object is not iterable"]
    ])
    const ok = await run(SCORE, 'py', [{ call: "score('AB', 'AB')", want: "'GG'", from: 'u3', kind: 'example' }])
    expect(ok.checks[0]).toMatchObject({ ok: true, got: "'GG'" })
    // no checks when the code itself fails
    expect((await run(SCORE + '\nprint(x)', 'py', checks)).checks).toEqual([])
  }, 20000)

  it('JavaScript runs too: its output, its checks and its error line', async () => {
    const js = 'function sq(x) {\n  return x * x\n}\nconsole.log(sq(3))'
    const r = await run(js, 'js', [{ call: 'sq(4)', want: '16', from: 'u2', kind: 'example' }])
    expect(r.out).toBe('9')
    expect(r.checks[0]).toMatchObject({ ok: true, got: '16' })
    const e = await run('const a = 1\nconsole.log(a)\nconsole.log(b)', 'js')
    expect(e.out).toBe('1')
    expect(e.err).toBe('ReferenceError: b is not defined')
    expect(e.line).toBe(3)
  }, 20000)

  it('a check in the other language\'s spelling, or one that cannot be read, never makes correct code fail', async () => {
    // JavaScript code, a check written with Python's True: spelled the code's way, and it passes
    const js = 'function ok(x) {\n  return x > 0\n}\nconsole.log(ok(2))'
    const a = await run(js, 'js', [
      { call: 'ok(1)', want: 'True', from: 'u2', kind: 'example' },
      { call: 'ok(1 2)', want: 'true', from: 'u3', kind: 'check' },
      { call: 'ok(-1)', want: 'None', from: 'u4', kind: 'counter' }
    ])
    expect(a.err).toBeUndefined()
    expect(a.out).toBe('true')
    expect(a.checks.map((c) => [c.from, c.ok, !!c.skipped, c.got])).toEqual([
      ['u2', true, false, 'true'],
      ['u3', false, true, ''],
      ['u4', false, false, 'false']
    ])
    // the same in Python: true / null are Python's True / None, a malformed call is skipped
    const py = 'def ok(x):\n    return x > 0\nprint(ok(2))'
    const b = await run(py, 'py', [
      { call: 'ok(1)', want: 'true', from: 'u2', kind: 'example' },
      { call: 'ok(1 2)', want: 'True', from: 'u3', kind: 'check' },
      { call: "ok(-1) or 'null'", want: "'null'", from: 'u4', kind: 'check' }
    ])
    expect(b.err).toBeUndefined()
    expect(b.out).toBe('True')
    expect(b.checks.map((c) => [c.from, c.ok, !!c.skipped])).toEqual([['u2', true, false], ['u3', false, true], ['u4', true, false]])
    // the translation leaves strings and attributes alone
    expect(forLang("f(True, 'True', x.None) == None", 'js')).toBe("f(true, 'True', x.None) == null")
    expect(forLang('g(true, "null", null)', 'py')).toBe('g(True, "null", None)')
  }, 20000)

  it('a run stopped by the Runner keeps its message', () => {
    const r = parseRun({ out: 'partial', err: 'stopped: ran over 10 s' })
    expect(r).toEqual({ out: 'partial', err: 'stopped: ran over 10 s', checks: [] })
    expect(errorText(r)).toBe('stopped: ran over 10 s')
  })

  it('a flooding run (output cut at the cap) is a failed run, never a clean one; the checks that reported still count (final review)', () => {
    const checks: Check[] = [{ call: 'f(1)', want: '2', from: 'u2', kind: 'example' }]
    // the checks' marks came before the cut (JavaScript's console), so they are read
    const r = parseRun({ out: '1\n1\n\x1eC\x1f0\x1f2\x1f2\n1\n…output cut' }, checks)
    expect(r.err).toBe('…output cut')
    expect(r.cut).toBe(true)
    expect(r.out).toBe('1\n1\n1')
    expect(r.checks).toMatchObject([{ call: 'f(1)', ok: true }])
    expect(runOut(r)).toEqual({ out: '1\n1\n1\n…output cut', err: true })
    // a real error is the error, never the cut
    const e = parseRun({ out: 'x\n…output cut', err: 'stopped: ran over 10 s' })
    expect(e.err).toBe('stopped: ran over 10 s')
    expect(e.cut).toBeUndefined()
    // printing the words "output cut" mid-output is not the cap
    expect(parseRun({ out: 'output cut\nok' }).err).toBeUndefined()
  })
})

// ---------- checks come only from the learner's cards ----------

describe('checks from the learner\'s cards', () => {
  const st = derive([
    { t: 1, op: 'problem', text: 'Score a Wordle guess' },
    { t: 2, op: 'question', id: 'u1', parent: 'P', text: 'How do I score a guess?' },
    { t: 3, op: 'idea', id: 'u2', on: 'u1', kind: 'example', text: "score('TRACE', 'CRANE') → '.GGYG' (secret CRANE)" },
    { t: 4, op: 'idea', id: 'u3', on: 'u1', kind: 'counter', text: "but score('SPEED','ABIDE') should be '..Y.Y'" },
    { t: 5, op: 'idea', id: 'u4', on: 'u1', kind: 'check', text: 'valid("crane") == True and score([1, 2], (3,)) = [0, {"a": 1}]' },
    { t: 6, op: 'idea', id: 'u5', on: 'u1', kind: 'observation', text: "score('AAAAA', 'AAAAA') → 'GGGGG'" },
    { t: 7, op: 'idea', id: 'u6', on: 'u1', kind: 'example', text: 'TRACE vs CRANE → .GGYG' },
    { t: 8, op: 'idea', id: 'u7', on: 'u1', kind: 'example', text: "rescore('A', 'B') → 'x'" },
    { t: 9, op: 'think', at: 'u1', text: "Try score('SPEED', 'ABIDE') = 'xx'" }
  ])
  it('only example, counter and check cards; only calls of functions the code defines; only a literal answer', () => {
    expect(definedNames(SCORE + '\nconst valid = (w) => true')).toEqual(['score', 'valid'])
    const cs = checksFrom(SCORE, st)
    expect(cs).toEqual([
      { call: "score('TRACE', 'CRANE')", want: "'.GGYG'", from: 'u2', kind: 'example' },
      { call: "score('SPEED','ABIDE')", want: "'..Y.Y'", from: 'u3', kind: 'counter' },
      { call: 'score([1, 2], (3,))', want: '[0, {"a": 1}]', from: 'u4', kind: 'check' }
    ])
    // Flutter's note, an observation, a sentence without a call, another function: none of them is a check
    expect(cs.some((c) => c.want === "'xx'" || c.from === 'u5' || c.from === 'u6' || c.from === 'u7')).toBe(false)
    expect(checksFrom('print(1)', st)).toEqual([])
  })
  it('a struck card is not a check', () => {
    const s2 = derive([...[
      { t: 1, op: 'problem', text: 'p' },
      { t: 3, op: 'idea', id: 'u2', on: 'P', kind: 'example', text: "score('A', 'A') → 'G'" },
      { t: 4, op: 'strike', id: 'u2' }
    ] as Op[]])
    expect(checksFrom(SCORE, s2)).toEqual([])
  })
})

// ---------- versions ----------

function fake(ops: Op[] = []) {
  const all = [...ops]
  const s = {
    get state() { return derive(all) },
    beginStep() {},
    apply(op: Op) { all.push(op) },
    ops: all
  }
  return s satisfies PlaceSession
}

describe('code versions', () => {
  const base: Op[] = [
    { t: 1, op: 'problem', text: 'Score a guess' },
    { t: 2, op: 'question', id: 'u1', parent: 'P', text: 'How do I score a guess?' }
  ]

  it('a clean run places one card with its output', () => {
    const s = fake(base)
    const r = placeCode(s, 'for k in range(3):\n    print(k * k)\n\n', 'u1', { out: '0\n1\n4', err: false }, 10)
    expect(r.id).toBe('u2')
    expect(s.ops.slice(base.length)).toEqual([
      { t: 10, op: 'idea', id: 'u2', on: 'u1', kind: 'attempt', text: 'for k in range(3):\n    print(k * k)', fig: null },
      { t: 10, op: 'run', id: 'u2' },
      { t: 10, op: 'out', id: 'u2', out: '0\n1\n4', err: false }
    ])
    const n = s.state.nodes.get('u2')!
    expect(n).toMatchObject({ src: 'for k in range(3):\n    print(k * k)', out: '0\n1\n4', err: false, vis: true })
    // placed without a run (⌘⇧↵ before running): no output yet
    const s2 = fake(base)
    placeCode(s2, 'def f(a):\n    return a', 'u1', null, 11)
    expect(s2.ops.slice(base.length).map((o) => o.op)).toEqual(['idea'])
  })

  it('editing makes a version and folds 1 earlier', () => {
    const s = fake(base)
    placeCode(s, 'def f(a):\n    return a', 'u1', { out: '(no output)', err: false }, 10)
    const v2 = placeVersion(s, 'def f(a):\n    return a + 1', 'u2', { out: '(no output)', err: false }, 20)
    expect(v2.id).toBe('u3')
    expect(s.ops.slice(-4)).toEqual([
      { t: 20, op: 'idea', id: 'u3', on: 'u1', kind: 'attempt', text: 'def f(a):\n    return a + 1', fig: null },
      { t: 20, op: 'rel', a: 'u3', b: 'u2', t2: 'corrects' },
      { t: 20, op: 'run', id: 'u3' },
      { t: 20, op: 'out', id: 'u3', out: '(no output)', err: false }
    ])
    let st = s.state
    expect(st.nodes.get('u2')).toMatchObject({ vis: false, versionOf: 'u3' })
    expect(st.nodes.get('u3')).toMatchObject({ vis: true, versions: ['u2'] })
    // a third version: both earlier ones fold behind it, oldest first
    placeVersion(s, 'def f(a):\n    return a + 2', 'u3', null, 30)
    st = s.state
    expect(st.nodes.get('u4')!.versions).toEqual(['u2', 'u3'])
    expect([...st.nodes.values()].filter((n) => n.vis && n.src).map((n) => n.id)).toEqual(['u4'])
    // the new version lands where the old one was, whatever the Pen's target
    expect(st.nodes.get('u4')!.parent).toBe('u1')
    expect(nextId(st)).toBe('u5')
  })

  it('the red pen\'s correction of an attempt stays struck and shown, as recorded (run-1)', () => {
    const st = derive([
      ...base,
      { t: 3, op: 'idea', id: 'u2', on: 'u1', kind: 'attempt', text: 'def f(a):\n    return a' },
      { t: 4, op: 'redpen', id: 'u2', line: 'return a', text: 'f(1)?' },
      { t: 5, op: 'idea', id: 'u3', on: 'u1', kind: 'attempt', text: 'def f(a):\n    return a + 1' },
      { t: 5, op: 'rel', a: 'u3', b: 'u2', t2: 'corrects' },
      { t: 5, op: 'strike', id: 'u2' }
    ])
    expect(st.nodes.get('u2')).toMatchObject({ vis: true, struck: true, corrected: true })
    expect(st.nodes.get('u2')!.versionOf).toBeUndefined()
    expect(st.nodes.get('u3')!.versions).toBeUndefined()
  })

  it('a correction that is not code to code folds nothing', () => {
    const st = derive([
      ...base,
      { t: 3, op: 'idea', id: 'u2', on: 'u1', kind: 'conjecture', text: 'always G' },
      { t: 4, op: 'idea', id: 'u3', on: 'u1', kind: 'conjecture', text: 'G only in place' },
      { t: 4, op: 'rel', a: 'u3', b: 'u2', t2: 'corrects' }
    ])
    expect(st.nodes.get('u2')!.vis).toBe(true)
  })
})

// ---------- Flutter sees failed runs ----------

describe('failed runs are context for Flutter, never a fix', () => {
  const st = derive([{ t: 1, op: 'problem', text: 'p' }])
  const failed = [{ src: 'def f(a):\n    return sen', err: "NameError: name 'sen' is not defined", line: 2 }]
  it('boardText lists them after the board', () => {
    expect(boardText(st)).toBe('#P problem: p')
    expect(boardText(st, failed)).toBe(
      '#P problem: p\n' +
      'Runs in the editor that failed (not on the board; the learner is fixing them: never write, name or hint the fix):\n' +
      "- line 2 · NameError: name 'sen' is not defined, in:\n   def f(a):\n       return sen"
    )
  })
  it('the coach prompt has them', () => {
    expect(coachRequest({ type: 'hint' }, st, [], failed)).toContain("- line 2 · NameError: name 'sen' is not defined, in:")
    expect(coachRequest({ type: 'hint' }, st, [])).not.toContain('Runs in the editor')
  })
})

// ---------- the slim line ----------

describe('the slim "lands as" line', () => {
  const st = derive([
    { t: 1, op: 'problem', text: 'Score a guess' },
    { t: 2, op: 'question', id: 'u1', parent: 'P', text: 'How do I score a guess?' },
    { t: 3, op: 'idea', id: 'u2', on: 'u1', kind: 'conjecture', text: 'greens first' }
  ])
  const flat = (s: ReturnType<typeof landsAs>) => s && s.map((p) => p.t).join('')
  it('says what the line lands as and where, before Enter', () => {
    expect(flat(landsAs(st, 'u1', 'secret CRANE, guess TRACE: e.g. [R,A,E] in place', 'example', false))).toBe('lands as ◇ example under How do I score a guess?')
    expect(flat(landsAs(st, 'u1', 'What if a letter repeats?', 'question', false))).toBe('opens ○ a new question from How do I score a guess? · your next lines go under it')
    expect(flat(landsAs(st, 'P', 'What if a letter repeats?', 'question', false))).toBe('opens ○ a new question from the problem · your next lines go under it')
    expect(flat(landsAs(st, 'u1', 'claim: greens first', 'claim', false))).toBe('closes ● How do I score a guess? with your claim')
    expect(flat(landsAs(st, 'P', 'claim: it is 5', 'claim', false))).toBe('lands as ● your answer to the problem')
    // a counter: without Claude it refutes the latest guess there, in red; with him, the Scribe decides
    expect(flat(landsAs(st, 'u1', 'but SPEED breaks it', 'counter', false))).toBe('lands as × counter, refuting greens first')
    expect(flat(landsAs(st, 'u1', 'but SPEED breaks it', 'counter', true))).toBe('lands as × counter under How do I score a guess?')
    // a line on the problem that shares words with a question goes there (the local Placer)
    expect(flat(landsAs(st, 'P', 'to score a guess, look at greens', 'observation', false))).toBe('lands as – observation under How do I score a guess?')
    // the first line is the problem
    expect(flat(landsAs(derive([]), 'P', 'anything', 'problem', false))).toBe('becomes the problem')
  })
})
