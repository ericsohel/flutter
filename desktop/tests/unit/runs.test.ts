/**
 * Running code cards in the page (Plan 3 Task 1): the `▶ run` link, `running…`, the `run` and `out` ops of one
 * step, cancelling on a board switch or an undo, and never during a replay. The Runner itself is runner.test.ts.
 */
import { describe, it, expect } from 'vitest'
import { BoardSession } from '../../src/renderer/model/session'
import { CodeRuns, NO_OUTPUT, OUT_LINES, RUNNING, outOf, shownOut } from '../../src/renderer/model/runs'
import { markup } from '../../src/renderer/render/cards'
import { derive, langOf } from '../../src/shared/derive'
import type { FlutterRunApi, FlutterStoreApi, RunLang, RunResult } from '../../src/shared/api'
import type { Op, StoredOp } from '../../src/shared/types'

function memStore(): FlutterStoreApi {
  return {
    openBoard: async () => ({ ops: [] as StoredOp[], snapshot: null, title: '' }),
    renameBoard: async () => {},
    createBoard: async (title: string, id?: string) => ({ id: id ?? 'x', title, created: 0, updated: 0 }),
    appendOps: async () => {},
    setFlags: async () => {}
  } as unknown as FlutterStoreApi
}

/** a Runner the test answers by hand */
function fakeRunner() {
  const calls: Array<{ id: string; src: string; lang: RunLang; board: string; resolve(r: RunResult): void }> = []
  const cancels: Array<[string, string | undefined]> = []
  const api: FlutterRunApi = {
    run: (id, src, lang, board) => new Promise((resolve) => { calls.push({ id, src, lang, board, resolve }) }),
    cancelRun: (board, id) => {
      cancels.push([board, id])
      for (const c of calls) if (c.board === board && (id === undefined || c.id === id)) c.resolve({ out: '', cancelled: true })
    }
  }
  return { api, calls, cancels }
}

const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve() }
const CODE = 'def f(xs):\n    return sum(xs)\nprint(f([1, 2, 3]))'

async function setup() {
  const s = new BoardSession(memStore())
  await s.open('b1')
  s.beginStep()
  s.apply({ t: 1, op: 'problem', text: 'Sum a list.' })
  s.beginStep()
  s.apply({ t: 2, op: 'idea', id: 'a1', on: 'P', kind: 'attempt', text: CODE })
  const r = fakeRunner()
  const runs = new CodeRuns(s, r.api, { now: () => 99 })
  const marks: string[][] = []
  runs.onRunning((ids) => marks.push([...ids]))
  return { s, r, runs, marks }
}

/** the board's live ops after the problem and the card, with their steps */
const tail = (s: BoardSession) =>
  (s as unknown as { history: { all(): StoredOp[] } }).history.all().filter((o) => !o.undone).slice(2).map((o) => [o.step, o.op])

describe('CodeRuns', () => {
  it('a run appends run, then out, on one step: running… while it runs', async () => {
    const { s, r, runs, marks } = await setup()
    expect(runs.run('a1')).toBe(true)
    expect(r.calls.map((c) => [c.id, c.src, c.lang, c.board])).toEqual([['a1', CODE, 'py', 'b1']])
    expect([...runs.ids]).toEqual(['a1'])
    const step = s.currentStep()
    expect(tail(s)).toEqual([[step, { t: 99, op: 'run', id: 'a1' }]])
    expect(runs.run('a1')).toBe(false) // one run per card
    // the person writes on meanwhile: the output still lands on the run's step
    s.beginStep()
    s.apply({ t: 3, op: 'question', id: 'u1', parent: 'P', text: 'And when empty?' })
    r.calls[0].resolve({ out: '6' })
    await settle()
    expect(s.state.nodes.get('a1')).toMatchObject({ out: '6', err: false })
    const ops = tail(s).filter(([, o]) => (o as Op).op !== 'question')
    expect(ops).toEqual([[step, { t: 99, op: 'run', id: 'a1' }], [step, { t: 99, op: 'out', id: 'a1', out: '6', err: false }]])
    expect(marks).toEqual([['a1'], []])
    expect(runs.ids.size).toBe(0)
  })

  it('an error shows after the output, red; nothing printed shows (no output)', async () => {
    expect(outOf({ out: '1', err: 'ValueError: bad' })).toEqual({ out: '1\nValueError: bad', err: true })
    expect(outOf({ out: '', err: 'stopped: ran over 10 s' })).toEqual({ out: 'stopped: ran over 10 s', err: true })
    expect(outOf({ out: '' })).toEqual({ out: NO_OUTPUT, err: false })
    // a run stopped at the output cap counts as failed (final review)
    expect(outOf({ out: '1\n1\n…output cut' })).toEqual({ out: '1\n1\n…output cut', err: true })
    expect(NO_OUTPUT).toBe('(no output)')
    expect(RUNNING).toBe('running…')
    const { s, r, runs } = await setup()
    runs.run('a1')
    r.calls[0].resolve({ out: '', err: 'NameError: name \'x\' is not defined' })
    await settle()
    expect(s.state.nodes.get('a1')).toMatchObject({ out: 'NameError: name \'x\' is not defined', err: true })
  })

  it('JavaScript runs as js', async () => {
    const { s, r, runs } = await setup()
    s.beginStep()
    s.apply({ t: 3, op: 'idea', id: 'a2', on: 'P', kind: 'attempt', text: 'const xs = [1, 2]\nconsole.log(xs.length)' })
    runs.run('a2')
    expect(r.calls[0].lang).toBe('js')
    expect(runs.run('P')).toBe(false) // not code
    expect(runs.run('nope')).toBe(false)
  })

  it('cancelRun on board switch: nothing lands on either board', async () => {
    const { s, r, runs, marks } = await setup()
    runs.run('a1')
    await s.open('b2')
    expect(r.cancels).toEqual([['b1', undefined]])
    await settle()
    expect(runs.ids.size).toBe(0)
    expect(marks.at(-1)).toEqual([])
    expect(s.state.nodes.size).toBe(0)
    // a reply that comes anyway (main answered before the cancel arrived) is dropped
    r.calls[0].resolve({ out: 'late' })
    await settle()
    expect(s.state.nodes.size).toBe(0)
  })

  it('an undo of the run cancels it; a later output of an undone run is dropped', async () => {
    const { s, r, runs } = await setup()
    runs.run('a1')
    s.undo()
    expect(r.cancels).toEqual([['b1', 'a1']])
    await settle()
    expect(runs.ids.size).toBe(0)
    expect(s.state.nodes.get('a1')?.out).toBeUndefined()
    // undoing an earlier step than the run (the card itself) also stops it
    const t = await setup()
    t.runs.run('a1')
    t.s.undo() // the run's step
    t.runs.run('a1')
    expect(t.r.calls).toHaveLength(2)
    const runStep = t.s.currentStep()
    expect(runStep).toBeGreaterThan(0)
    t.s.undo()
    t.s.undo() // the card's step
    expect(t.r.cancels.at(-1)).toEqual(['b1', 'a1'])
  })

  it('a replay never executes code: no run while a replay plays', async () => {
    const { s, r, runs } = await setup()
    const tok = s.beginPlay()
    expect(runs.run('a1')).toBe(false)
    s.endPlay(tok)
    expect(r.calls).toHaveLength(0)
    // nor on the demo's unsaved board
    s.openEphemeral()
    s.beginStep()
    s.apply({ t: 1, op: 'idea', id: 'a1', on: 'P', kind: 'attempt', text: CODE })
    expect(runs.run('a1')).toBe(false)
    expect(r.calls).toHaveLength(0)
  })

  it('a long output is shown cut on the card (the op keeps it whole)', () => {
    const long = Array.from({ length: 100 }, (_, i) => 'line ' + i).join('\n')
    const shown = shownOut(long)
    expect(shown.split('\n')).toHaveLength(OUT_LINES + 1)
    expect(shown.endsWith('\n…output cut')).toBe(true)
    expect(shownOut('a\nb')).toBe('a\nb')
    expect(shownOut('x'.repeat(10_000)).length).toBeLessThan(5000)
  })
})

describe('langOf (the prototype\'s isJs)', () => {
  it('guesses the language from the source', () => {
    expect(langOf('const a = 1\nconsole.log(a)')).toBe('js')
    expect(langOf('function f(x) { return x }')).toBe('js')
    expect(langOf('xs.map(x => x * 2)')).toBe('js')
    expect(langOf('def f(x):\n    return x')).toBe('py')
    expect(langOf('print(1)')).toBe('py')
    expect(langOf('let x = 1\nprint(x)')).toBe('py')
    expect(langOf('for i in range(3):\n    i')).toBe('py')
  })
})

describe('a code card\'s markup', () => {
  const st = derive([
    { t: 1, op: 'problem', text: 'p' },
    { t: 2, op: 'idea', id: 'a1', on: 'P', kind: 'attempt', text: 'print(1)\nprint(2)' },
    { t: 3, op: 'idea', id: 'a2', on: 'P', kind: 'attempt', text: 'x = 1\ny' },
    { t: 4, op: 'out', id: 'a2', out: "NameError: name 'y' is not defined", err: true },
    { t: 5, op: 'idea', id: 'o1', on: 'P', kind: 'observation', text: 'not code' }
  ])
  const m = (id: string, running = false) => markup(st.nodes.get(id)!, st, [], running).html
  it('has the ▶ run link and an empty output line', () => {
    expect(m('a1')).toContain('<div class="acts"><button type="button" class="run">▶ run</button><button type="button" class="edit">edit</button></div><div class="out"></div>')
    // highlighted as the gallery mockups (c-kw / c-num / c-cm): one span per line still
    expect(m('a1')).toContain('<pre><span>print(<b class="c-num">1</b>)</span><span>print(<b class="c-num">2</b>)</span></pre>')
    expect(m('o1')).not.toContain('class="run"')
  })
  it('shows running… while it runs (the link waits)', () => {
    expect(m('a2', true)).toContain('<button type="button" class="run" disabled>▶ run</button><button type="button" class="edit">edit</button></div><div class="out">running…</div>')
  })
  it('an error is red', () => {
    expect(m('a2')).toContain('<div class="out err">NameError: name &#39;y&#39; is not defined</div>')
  })
})

describe('code highlighting and versions on the card (Plan 3 Task 4a)', () => {
  it('keywords, numbers and a comment take their tokens; strings stay plain', async () => {
    const { hlLine, versionsLabel } = await import('../../src/renderer/render/cards')
    expect(hlLine("def f(a): return a + 1  # one more")).toBe('<b class="c-kw">def</b> f(a): <b class="c-kw">return</b> a + <b class="c-num">1</b>  <i class="c-cm"># one more</i>')
    expect(hlLine("s = 'def # not a comment' if x else 2")).toBe('s = &#39;def # not a comment&#39; <b class="c-kw">if</b> x <b class="c-kw">else</b> <b class="c-num">2</b>')
    expect(hlLine('a < b && c // why')).toBe('a &lt; b &amp;&amp; c <i class="c-cm">// why</i>')
    expect(versionsLabel(1)).toBe('1 earlier version')
    expect(versionsLabel(3)).toBe('3 earlier versions')
  })
  it('a card with earlier versions offers them, and shows them one line each when open', () => {
    const st = derive([
      { t: 1, op: 'problem', text: 'p' },
      { t: 2, op: 'idea', id: 'a1', on: 'P', kind: 'attempt', text: 'def f(a):\n    return b' },
      { t: 2, op: 'out', id: 'a1', out: "NameError: name 'b' is not defined", err: true },
      { t: 3, op: 'idea', id: 'a2', on: 'P', kind: 'attempt', text: 'def f(a):\n    return a' },
      { t: 3, op: 'rel', a: 'a2', b: 'a1', t2: 'corrects' }
    ])
    const n = st.nodes.get('a2')!
    expect(markup(n, st, []).html).toContain('<button type="button" class="vers">1 earlier version</button>')
    expect(markup(n, st, []).html).not.toContain('vlist')
    const open = markup(n, st, [], false, true).html
    expect(open).toContain('<button type="button" class="vers open">1 earlier version</button>')
    expect(open).toContain('<div class="vlist"><div class="v"><span class="vn">v1</span><code><b class="c-kw">def</b> f(a):</code><span class="vo err">NameError: name &#39;b&#39; is not defined</span></div></div>')
  })
})
