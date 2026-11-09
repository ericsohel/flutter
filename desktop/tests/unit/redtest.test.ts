/**
 * The red pen that runs (Plan 3 Task 3, amended: only the learner's own checks). parseTest takes only a check from
 * the learner's cards that is a runnable test; a failing one gives one red pen naming its card, stored with what ran
 * and what it gave; it stays red until a later version passes; a replay derives it and never runs it.
 */
import { describe, it, expect, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fork } from 'node:child_process'
import { Runner, type JsChild } from '../../src/main/runner'
import { makeResolveBin } from '../../src/main/brain/path'
import { LITARGS, defLine, liveReds, parseTest, redLines, redpenOps, testsFor } from '../../src/renderer/agents/redtest'
import { harness, parseRun, type CheckResult } from '../../src/renderer/pen/runcode'
import { placeCode, placeFix, placeVersion, place, type PlaceSession } from '../../src/renderer/pen/place'
import { markup } from '../../src/renderer/render/cards'
import { derive } from '../../src/shared/derive'
import { BoardSession } from '../../src/renderer/model/session'
import { CodeRuns } from '../../src/renderer/model/runs'
import { playOps } from '../../src/renderer/replay/player'
import type { FlutterRunApi, FlutterStoreApi, RunResult } from '../../src/shared/api'
import type { BoardState, Op, StoredOp } from '../../src/shared/types'

const TWO_SUM = [
  'def two_sum(nums, target):',
  '    for i in range(len(nums)):',
  '        for j in range(len(nums)):',
  '            if nums[i] + nums[j] == target:',
  '                return [i, j]',
  '    return None'
].join('\n')

const SCORE = [
  'def score(guess, secret):',
  '    out = []',
  '    for g, s in zip(guess, secret):',
  "        if g == s: out.append('G')",
  "        elif g in secret: out.append('Y')",
  "        else: out.append('.')",
  "    return ''.join(out)"
].join('\n')
const SCORE_OK = SCORE.replace("        elif g in secret: out.append('Y')", "        elif g in secret and guess.count(g) <= secret.count(g): out.append('Y')")

const base = (cards: Op[]): Op[] => [
  { t: 1, op: 'problem', text: 'Score a guess' },
  { t: 2, op: 'question', id: 'u1', parent: 'P', text: 'How do I score a guess?' },
  ...cards
]
const card = (id: string, kind: 'example' | 'counter' | 'check' | 'observation', text: string, t = 3): Op => ({ t, op: 'idea', id, on: 'u1', kind, text })
const code = (id: string, src: string, t = 5): Op => ({ t, op: 'idea', id, on: 'u1', kind: 'attempt', text: src })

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

const fail = (call: string, want: string, got: string, from: string, kind = 'counter'): CheckResult => ({ call, want, got, from, kind, ok: false })
const pass = (call: string, want: string, from: string, kind = 'counter'): CheckResult => ({ call, want, got: want, from, kind, ok: true })
const SPEED = "score('SPEED', 'ABIDE')"

// ---------- the real Runner ----------

const RUNJS = join(__dirname, '../../src/main/runjs.ts')
const forkJs = (): JsChild => {
  const c = fork(RUNJS, ['--flutter-runjs'], { silent: true, execArgv: [] })
  return {
    send: (m) => { c.send(m) },
    onMessage: (fn) => { c.on('message', fn) },
    onExit: (fn) => { c.on('exit', (code) => fn(code)) },
    kill: () => { c.kill('SIGKILL') }
  }
}
const resolveBin = makeResolveBin()
let runners: Runner[] = []
afterEach(() => {
  for (const r of runners) r.shutdown()
  runners = []
})

describe('parseTest: only the learner\'s own runnable checks', () => {
  const st = derive(base([card('u2', 'example', 'two_sum([3, 3], 6) → [0, 1]'), code('u3', TWO_SUM)]))

  it('takes a check from an example card', () => {
    const p = parseTest('two_sum([3, 3], 6)', TWO_SUM, 'py', st)!
    expect(p).toMatchObject({ fn: 'two_sum', from: 'u2', check: { call: 'two_sum([3, 3], 6)', want: '[0, 1]' } })
    expect(p.harness).toContain(TWO_SUM.split('\n')[0])
  })

  it('a test not taken from the learner\'s cards is dropped', () => {
    expect(parseTest('two_sum([1, 2], 3)', TWO_SUM, 'py', st)).toBeNull()
    // Flutter's own words are never a source: a note, and the coach's text red pen
    const s2 = derive(base([
      code('u3', TWO_SUM),
      { t: 6, op: 'think', at: 'u3', text: 'two_sum([3, 3], 6) → [0, 1]' },
      { t: 7, op: 'redpen', id: 'u3', line: 'return [i, j]', text: 'two_sum([3, 3], 6) → [0, 1]' }
    ]))
    expect(parseTest('two_sum([3, 3], 6)', TWO_SUM, 'py', s2)).toBeNull()
    expect(testsFor(TWO_SUM, s2)).toEqual([])
    // an observation card is not a check, and neither is a struck counter
    const s3 = derive(base([card('u2', 'observation', 'two_sum([3, 3], 6) → [0, 1]'), card('u4', 'counter', 'two_sum([1, 1], 2) → [0, 1]'), { t: 4, op: 'strike', id: 'u4' }, code('u3', TWO_SUM)]))
    expect(parseTest('two_sum([3, 3], 6)', TWO_SUM, 'py', s3)).toBeNull()
    expect(parseTest('two_sum([1, 1], 2)', TWO_SUM, 'py', s3)).toBeNull()
  })

  it('a test calling an undefined function is dropped', () => {
    const s = derive(base([card('u2', 'example', 'three_sum([3, 3], 6) → [0, 1]'), code('u3', TWO_SUM)]))
    expect(parseTest('three_sum([3, 3], 6)', TWO_SUM, 'py', s)).toBeNull()
  })

  it('os.system("x") is not LITARGS → dropped, even from the learner\'s own card', () => {
    const s = derive(base([card('u2', 'counter', 'two_sum(os.system("x"), 6) → 0'), code('u3', TWO_SUM)]))
    expect(parseTest('two_sum(os.system("x"), 6)', TWO_SUM, 'py', s)).toBeNull()
    expect(testsFor(TWO_SUM, s)).toEqual([])
    expect(LITARGS.test('os.system("x")')).toBe(false)
    expect(LITARGS.test("[3, 3], 6, 'ab', True, None, {'a': 1}, -2.5")).toBe(true)
    // not one call on one line of at most 160 characters
    expect(parseTest('two_sum([3, 3], 6); two_sum([1], 1)', TWO_SUM, 'py', st)).toBeNull()
    expect(parseTest('two_sum([' + '1, '.repeat(60) + '1], 6)', TWO_SUM, 'py', st)).toBeNull()
    // a long run of digits is refused at once (no exponential backtracking)
    const t0 = Date.now()
    expect(LITARGS.test('1'.repeat(40) + ' x')).toBe(false)
    expect(Date.now() - t0).toBeLessThan(50)
  })

  it('the underlined line is the one that defines the function', () => {
    expect(defLine(TWO_SUM, 'two_sum')).toBe('def two_sum(nums, target):')
    expect(defLine('const f = (a) => a\nconsole.log(f(1))', 'f')).toBe('const f = (a) => a')
    expect(defLine('function g(x) {\n  return x\n}', 'g')).toBe('function g(x) {')
  })
})

describe('the red pen after a run', () => {
  it('two_sum([3, 3], 6) runs and stores the result (the real python3)', async () => {
    const st = derive(base([card('u2', 'example', 'two_sum([3, 3], 6) → [0, 1]'), code('u3', TWO_SUM)]))
    const tests = testsFor(TWO_SUM, st)
    expect(tests.map((c) => c.call)).toEqual(['two_sum([3, 3], 6)'])
    const r = new Runner({ python: () => resolveBin('python3'), forkJs })
    runners.push(r)
    const run = parseRun(await r.run('b1', 'u3', harness(TWO_SUM, 'py', tests), 'py'), tests)
    expect(run.checks).toMatchObject([{ call: 'two_sum([3, 3], 6)', got: '[0, 0]', ok: false }])
    const s = fake(base([card('u2', 'example', 'two_sum([3, 3], 6) → [0, 1]')]))
    placeCode(s, TWO_SUM, 'u1', { out: '(no output)', err: false, checks: run.checks }, 10)
    const red = s.ops.filter((o) => o.op === 'redpen')
    expect(red).toEqual([{
      t: 10, op: 'redpen', id: 'u3', line: 'def two_sum(nums, target):', from: 'u2', test: 'two_sum([3, 3], 6)', result: '[0, 0]', want: '[0, 1]',
      text: 'your example: two_sum([3, 3], 6) gives [0, 0]; your card says [0, 1]'
    }])
  }, 20000)

  it('a run whose output was cut is failed, and its checks that reported still red-pen (final review)', () => {
    const s = fake(base([card('u2', 'counter', SPEED + " → '..GYG'")]))
    placeCode(s, SCORE, 'u1', { out: 'x\n…output cut', err: true, cut: true, checks: [fail(SPEED, "'..GYG'", "'..GYY'", 'u2')] }, 10)
    expect(s.state.nodes.get('u3')!.err).toBe(true)
    expect(s.ops.filter((o) => o.op === 'redpen')).toHaveLength(1)
    // any other error: no red pen
    const s2 = fake(base([card('u2', 'counter', SPEED + " → '..GYG'")]))
    placeCode(s2, SCORE, 'u1', { out: 'NameError: x', err: true, checks: [fail(SPEED, "'..GYG'", "'..GYY'", 'u2')] }, 10)
    expect(s2.ops.filter((o) => o.op === 'redpen')).toHaveLength(0)
  })

  it('a failing check from a counter card gives a red pen naming that card', () => {
    const s = fake(base([card('u2', 'counter', SPEED + " → '..GYG'")]))
    placeCode(s, SCORE, 'u1', { out: '(no output)', err: false, checks: [fail(SPEED, "'..GYG'", "'..GYY'", 'u2')] }, 10)
    const st = s.state
    const n = st.nodes.get('u3')!
    expect(n.redpen).toBe(true)
    expect(n.reds).toEqual([{ from: 'u2', test: SPEED, result: "'..GYY'", want: "'..GYG'", line: 'def score(guess, secret):', t: 10 }])
    const note = st.notes.at(-1)!
    expect(note).toMatchObject({ at: 'u3', red: true, tone: 'red pen', text: "your counter: score('SPEED', 'ABIDE') gives '..GYY'; your card says '..GYG'" })
    // the run, its output and the red pen are one step: placeCode's
    expect(s.ops.slice(-3).map((o) => o.op)).toEqual(['run', 'out', 'redpen'])
    // the card underlines the line that defines score
    const html = markup(n, st, []).html
    expect(html).toMatch(/<span class="redl"><b class="c-kw">def<\/b> score\(guess, secret\):<\/span>/)
    expect(html.match(/class="redl"/g)).toHaveLength(1)
  })

  it('one red pen per failing check card, de-duplicated against red pens still on the board', () => {
    const s = fake(base([card('u2', 'counter', SPEED + " → '..GYG'\nand score('EERIE', 'ABIDE') → '...Y.G'"), card('u4', 'example', "score('CRANE', 'CRANE') → 'GGGGG'")]))
    const checks = [fail(SPEED, "'..GYG'", "'..GYY'", 'u2'), fail("score('EERIE', 'ABIDE')", "'...Y.G'", 'x', 'u2'), pass("score('CRANE', 'CRANE')", "'GGGGG'", 'u4', 'example')]
    placeCode(s, SCORE, 'u1', { out: '', err: false, checks }, 10)
    expect(s.ops.filter((o) => o.op === 'redpen')).toHaveLength(1)
    // the same failing run again, on a fix of the card or a new version: no second red pen
    placeFix(s, SCORE + '\n', 'u5', { out: '', err: false, checks }, 11)
    expect(s.ops.filter((o) => o.op === 'redpen')).toHaveLength(1)
    placeVersion(s, SCORE.replace('out = []', 'out = list()'), 'u5', { out: '', err: false, checks }, 12)
    expect(s.ops.filter((o) => o.op === 'redpen')).toHaveLength(1)
  })

  it('it stays red until a later version passes that check', () => {
    const s = fake(base([card('u2', 'counter', SPEED + " → '..GYG'")]))
    placeCode(s, SCORE, 'u1', { out: '', err: false, checks: [fail(SPEED, "'..GYG'", "'..GYY'", 'u2')] }, 10)
    // a version placed without a run (⌘⇧↵) is still red: its def line is underlined
    placeVersion(s, SCORE.replace('out = []', 'out = list()'), 'u3', null, 11)
    let st = s.state
    expect(redLines(st, st.nodes.get('u4')!)).toEqual(['def score(guess, secret):'])
    expect(markup(st.nodes.get('u4')!, st, []).html).toContain('class="redl"')
    // a later version that passes: a plain note, and no red on it
    placeVersion(s, SCORE_OK, 'u4', { out: '', err: false, checks: [pass(SPEED, "'..GYG'", 'u2')] }, 12)
    st = s.state
    const ok = s.ops.at(-1)!
    expect(ok).toMatchObject({ op: 'redpen', id: 'u5', from: 'u2', ok: true })
    expect(st.notes.at(-1)).toEqual({ at: 'u5', text: "your counter: score('SPEED', 'ABIDE') now gives '..GYG', as it says", t: 12 })
    expect(st.nodes.get('u5')!.redpen).toBeFalsy()
    expect(redLines(st, st.nodes.get('u5')!)).toEqual([])
    expect(markup(st.nodes.get('u5')!, st, []).html).not.toContain('redl')
    expect(liveReds(st, st.nodes.get('u5')!).size).toBe(0)
    // the version that was wrong keeps its red (it is folded behind the newest)
    expect(redLines(st, st.nodes.get('u3')!)).toEqual(['def score(guess, secret):'])
    // passing again gives nothing more
    expect(redpenOps(st, 'u5', [pass(SPEED, "'..GYG'", 'u2')], 13)).toEqual([])
  })

  it('a passing check gives no red', () => {
    const s = fake(base([card('u2', 'counter', SPEED + " → '..GYG'")]))
    placeCode(s, SCORE_OK, 'u1', { out: '', err: false, checks: [pass(SPEED, "'..GYG'", 'u2')] }, 10)
    expect(s.ops.some((o) => o.op === 'redpen')).toBe(false)
    expect(s.state.notes).toEqual([])
    // and a run that failed (an error) never red-pens a check
    const e = fake(base([card('u2', 'counter', SPEED + " → '..GYG'")]))
    placeCode(e, SCORE, 'u1', { out: 'NameError: x', err: true, checks: [fail(SPEED, "'..GYG'", "'..GYY'", 'u2')] }, 10)
    expect(e.ops.some((o) => o.op === 'redpen')).toBe(false)
    // a skipped check (could not be read) is never red
    const k = fake(base([card('u2', 'counter', SPEED + " → '..GYG'")]))
    placeCode(k, SCORE, 'u1', { out: '', err: false, checks: [{ ...fail(SPEED, "'..GYG'", '', 'u2'), skipped: true }] }, 10)
    expect(k.ops.some((o) => o.op === 'redpen')).toBe(false)
  })

  it('a red pen for a check whose card was struck is taken back', () => {
    const s = fake(base([card('u2', 'counter', SPEED + " → '..GYG'")]))
    placeCode(s, SCORE, 'u1', { out: '', err: false, checks: [fail(SPEED, "'..GYG'", "'..GYY'", 'u2')] }, 10)
    s.apply({ t: 11, op: 'strike', id: 'u2' })
    expect(redLines(s.state, s.state.nodes.get('u3')!)).toEqual([])
  })

  it('the correction of a red-penned attempt never strikes another piece', () => {
    const s = fake(base([card('u2', 'counter', SPEED + " → '..GYG'")]))
    placeCode(s, SCORE, 'u1', { out: '', err: false, checks: [fail(SPEED, "'..GYG'", "'..GYY'", 'u2')] }, 10)
    place(s, 'def valid(word):\n    return len(word) == 5', 'attempt', 'u1', 11)
    expect(s.state.nodes.get('u3')!.struck).toBeFalsy()
  })
})

describe('the old {id, line, text} red pen', () => {
  const fixture = (name: string): Op[] => (JSON.parse(readFileSync(join(__dirname, '../fixtures/' + name + '.json'), 'utf8')) as { ops: Op[] }).ops

  it('the old {id,line,text} redpen still derives and renders (run-1, run-7)', () => {
    for (const [name, id, line] of [['run-1', 'u11', 'best = max(best, right - left)'], ['run-7', 'u5', 'F = m*g*math.sin(th)   # pull along the swing']] as const) {
      const st: BoardState = derive(fixture(name))
      const n = st.nodes.get(id)!
      expect(n.redpen).toBe(true)
      expect(n.reds).toBeUndefined()
      expect(st.notes.some((x) => x.at === id && x.red && x.tone === 'red pen')).toBe(true)
      const html = markup(n, st, []).html
      const at = n.src!.split('\n').findIndex((l) => l.includes(line))
      const spans = [...html.matchAll(/<span( class="redl")?>/g)].filter((m) => html.indexOf('<pre>') < (m.index ?? 0))
      expect(spans.map((m, i) => (m[1] ? i : -1)).filter((i) => i >= 0)).toEqual([at])
    }
  })
})

// ---------- runs and replays ----------

function memStore(): FlutterStoreApi {
  return {
    openBoard: async () => ({ ops: [] as StoredOp[], snapshot: null, title: '' }),
    renameBoard: async () => {},
    createBoard: async (title: string, id?: string) => ({ id: id ?? 'x', title, created: 0, updated: 0 }),
    appendOps: async () => {},
    setFlags: async () => {}
  } as unknown as FlutterStoreApi
}
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve() }

describe('a card\'s ▶ run with the learner\'s checks', () => {
  it('runs them with the code and red-pens the one that fails, on the run\'s step', async () => {
    const s = new BoardSession(memStore())
    await s.open('b1')
    for (const o of base([card('u2', 'example', 'two_sum([3, 3], 6) → [0, 1]'), code('u3', TWO_SUM)])) {
      if (o.op !== 'redpen') s.beginStep()
      s.apply(o)
    }
    const calls: Array<{ src: string; resolve(r: RunResult): void }> = []
    const api: FlutterRunApi = { run: (_id, src) => new Promise((resolve) => { calls.push({ src, resolve }) }), cancelRun: () => {} }
    const runs = new CodeRuns(s, api, { now: () => 99 })
    expect(runs.run('u3')).toBe(true)
    expect(calls[0].src).toBe(harness(TWO_SUM, 'py', testsFor(TWO_SUM, s.state)))
    calls[0].resolve({ out: '\n\x1eC\x1f0\x1f[0, 0]\x1f[0, 1]\n' })
    await settle()
    const n = s.state.nodes.get('u3')!
    expect(n).toMatchObject({ out: '(no output)', err: false, redpen: true })
    const ops = (s as unknown as { history: { all(): StoredOp[] } }).history.all().filter((o) => !o.undone)
    const tail = ops.slice(-3)
    expect(tail.map((o) => o.op.op)).toEqual(['run', 'out', 'redpen'])
    expect(new Set(tail.map((o) => o.step)).size).toBe(1)
    expect(tail[2].op).toMatchObject({ from: 'u2', test: 'two_sum([3, 3], 6)', result: '[0, 0]' })
    // undo takes the red pen back with the run
    s.undo()
    expect(s.state.nodes.get('u3')!.redpen).toBeFalsy()
    runs.dispose()
  })

  it('a card with no checks runs its source as it is', async () => {
    const s = new BoardSession(memStore())
    await s.open('b1')
    for (const o of base([code('u3', TWO_SUM)])) { s.beginStep(); s.apply(o) }
    const srcs: string[] = []
    const runs = new CodeRuns(s, { run: async (_id, src) => { srcs.push(src); return { out: '' } }, cancelRun: () => {} })
    runs.run('u3')
    await settle()
    expect(srcs).toEqual([TWO_SUM])
    runs.dispose()
  })
})

describe('replay', () => {
  it('replay never runs a red pen test', async () => {
    const rec: Op[] = [
      ...base([card('u2', 'counter', SPEED + " → '..GYG'"), code('u3', SCORE, 4)]),
      { t: 5, op: 'run', id: 'u3' },
      { t: 6, op: 'out', id: 'u3', out: '(no output)', err: false },
      { t: 6, op: 'redpen', id: 'u3', line: 'def score(guess, secret):', text: "your counter: score('SPEED', 'ABIDE') gives '..GYY', not '..GYG'", from: 'u2', test: SPEED, result: "'..GYY'", want: "'..GYG'" }
    ]
    const s = new BoardSession(memStore())
    await s.open('b1')
    let ran = 0
    const runs = new CodeRuns(s, { run: async () => { ran++; return { out: '' } }, cancelRun: () => {} })
    // a click on ▶ run while it plays does nothing either
    const tried: boolean[] = []
    const off = s.onChange(() => { if (s.playing && s.state.nodes.get('u3')) tried.push(runs.run('u3')) })
    await playOps(s, rec, { speed: 1e6, signal: new AbortController().signal, type: async () => {}, clear: () => {}, sleep: async () => {} })
    off()
    expect(tried.length).toBeGreaterThan(0)
    expect(tried.every((x) => x === false)).toBe(true)
    expect(ran).toBe(0)
    const n = s.state.nodes.get('u3')!
    expect(n.redpen).toBe(true)
    expect(n.reds).toEqual([{ from: 'u2', test: SPEED, result: "'..GYY'", want: "'..GYG'", line: 'def score(guess, secret):', t: 6 }])
    expect(redLines(s.state, n)).toEqual(['def score(guess, secret):'])
    // the same as deriving the recording
    expect(derive(rec).nodes.get('u3')!.reds).toEqual(n.reds)
    runs.dispose()
  })
})
