/**
 * The Runner (Plan 3 Task 1) on this Mac's own python3 and on a forked Node process running src/main/runjs.ts (the
 * app runs the built runjs.js in an Electron utilityProcess; Node strips the file's types here). No windows: plain
 * subprocesses.
 */
import { describe, it, expect, afterEach } from 'vitest'
import { fork } from 'node:child_process'
import path from 'node:path'
import { CUT, NO_PYTHON, RUN_CAP, RUN_MS, Runner, STOPPED, type JsChild } from '../../src/main/runner'
import { makeResolveBin } from '../../src/main/brain/path'

const RUNJS = path.join(__dirname, '../../src/main/runjs.ts')

/** the utilityProcess stand-in: a Node child with an IPC channel */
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
const python = () => resolve('python3')
let runners: Runner[] = []
const runner = (o: Partial<ConstructorParameters<typeof Runner>[0]> = {}) => {
  const r = new Runner({ python, forkJs, ...o })
  runners.push(r)
  return r
}
afterEach(() => {
  for (const r of runners) r.shutdown()
  runners = []
})

describe('Runner: python3', () => {
  it('python prints', async () => {
    const r = await runner().run('b1', 'a1', "print(1 + 1)\nprint('hé ✓')\n", 'py')
    expect(r).toEqual({ out: '2\nhé ✓' })
  })

  it('python error → last traceback line', async () => {
    const r = await runner().run('b1', 'a1', "x = 1\nprint(x)\ndef f():\n    raise ValueError('bad thing')\nf()\n", 'py')
    expect(r).toEqual({ out: '1', err: 'ValueError: bad thing' })
    const s = await runner().run('b1', 'a2', 'def f(:\n  pass\n', 'py')
    expect(s.err).toMatch(/^SyntaxError: /)
  })

  it('while True → stopped: ran over 10 s within 11 s', async () => {
    const r = runner()
    await r.run('b1', 'warm', 'pass', 'py') // the resolver's one login-shell lookup is not the program's time
    const t0 = Date.now()
    const res = await r.run('b1', 'a1', "print('before')\nwhile True:\n    pass\n", 'py')
    const ms = Date.now() - t0
    expect(res).toEqual({ out: 'before', err: STOPPED })
    expect(STOPPED).toBe('stopped: ran over 10 s')
    expect(ms).toBeGreaterThanOrEqual(RUN_MS - 50)
    expect(ms).toBeLessThan(11_000)
  }, 15_000)

  it('10^7 chars → capped with …output cut', async () => {
    const t0 = Date.now()
    const res = await runner().run('b1', 'a1', "print('x' * 10**7)\n", 'py')
    expect(res.err).toBeUndefined()
    expect(res.out.endsWith('\n' + CUT)).toBe(true)
    expect(CUT).toBe('…output cut')
    expect(res.out.length).toBeLessThanOrEqual(RUN_CAP + CUT.length + 1)
    expect(res.out.length).toBeGreaterThan(RUN_CAP - 10)
    expect(Date.now() - t0).toBeLessThan(5000)
    // a flood that never ends is stopped at the cap, not at the time limit
    const t1 = Date.now()
    const flood = await runner().run('b1', 'a2', "while True:\n    print('y' * 100)\n", 'py')
    expect(flood.out.endsWith(CUT)).toBe(true)
    expect(Date.now() - t1).toBeLessThan(5000)
  }, 15_000)

  it('a crash with nothing on stderr names its exit code; stderr of a clean exit is output', async () => {
    const r = runner()
    expect(await r.run('b1', 'a1', "import os\nprint('hi', flush=True)\nos._exit(3)\n", 'py')).toEqual({ out: 'hi', err: 'exited with code 3' })
    expect(await r.run('b1', 'a2', "import sys\nprint('a')\nsys.stderr.write('warn\\n')\n", 'py')).toEqual({ out: 'a\nwarn' })
    expect(await r.run('b1', 'a3', "import sys\nsys.exit('nope')\n", 'py')).toEqual({ out: '', err: 'nope' })
    expect(await r.run('b1', 'a4', '', 'py')).toEqual({ out: '' })
  })

  it('the program sees none of the app\'s environment', async () => {
    process.env['FLUTTER_SECRET_TEST'] = 'hunter2'
    try {
      const r = await runner().run('b1', 'a1', "import os\nprint(os.environ.get('FLUTTER_SECRET_TEST'))\n", 'py')
      expect(r).toEqual({ out: 'None' })
    } finally {
      delete process.env['FLUTTER_SECRET_TEST']
    }
  })

  it('python3 missing → python3 not found', async () => {
    let forgot = 0
    const none = runner({ python: async () => null, forget: () => { forgot++ } })
    expect(await none.run('b1', 'a1', "print('x')", 'py')).toEqual({ out: '', err: NO_PYTHON })
    expect(NO_PYTHON).toBe('python3 not found')
    expect(forgot).toBe(1) // looked for again next time (it may be installed while the app runs)
    const gone = runner({ python: async () => '/nonexistent/python3' })
    expect(await gone.run('b1', 'a1', "print('x')", 'py')).toEqual({ out: '', err: NO_PYTHON })
  })
})

describe('Runner: JavaScript in its own process', () => {
  it('js console.log objects as JSON', async () => {
    const r = runner()
    expect(await r.run('b1', 'a1', "console.log({ a: 1, b: [1, 2] }, 'two', 3)\nconsole.error('e')\nconsole.log(undefined)", 'js'))
      .toEqual({ out: '{"a":1,"b":[1,2]} two 3\ne\nundefined' })
    expect(await r.run('b1', 'a2', 'const xs = [3, 1, 2]\nreturn xs.sort()', 'js')).toEqual({ out: '[1,2,3]' })
    expect(await r.run('b1', 'a3', "console.log('before')\nnope()", 'js')).toEqual({ out: 'before', err: 'ReferenceError: nope is not defined' })
    expect(await r.run('b1', 'a4', 'const = 1', 'js')).toMatchObject({ out: '', err: expect.stringMatching(/^SyntaxError: /) })
    expect(await r.run('b1', 'a5', "await new Promise((r) => setTimeout(r, 20))\nconsole.log('later')", 'js')).toEqual({ out: 'later' })
    // the program has no Node: no require, no process
    expect(await r.run('b1', 'a6', 'console.log(typeof require, typeof process)', 'js')).toEqual({ out: 'undefined undefined' })
  })

  it('js for(;;) killed', async () => {
    const t0 = Date.now()
    const res = await runner().run('b1', 'a1', 'for (;;) {}', 'js')
    expect(res).toEqual({ out: '', err: STOPPED })
    expect(Date.now() - t0).toBeLessThan(11_000)
  }, 15_000)

  it('an await that never settles is stopped too', async () => {
    const t0 = Date.now()
    const res = await runner().run('b1', 'a1', "console.log('waiting')\nawait new Promise(() => {})", 'js')
    expect(res.err).toBe(STOPPED)
    expect(Date.now() - t0).toBeLessThan(11_000)
  }, 15_000)

  it('a js flood is capped', async () => {
    const res = await runner().run('b1', 'a1', "for (;;) console.log('z'.repeat(100))", 'js')
    expect(res.err).toBeUndefined()
    expect(res.out.endsWith('\n' + CUT)).toBe(true)
    expect(res.out.length).toBeLessThanOrEqual(RUN_CAP + CUT.length + 1)
  })
})

describe('Runner: cancelling', () => {
  it('cancelRun on board switch', async () => {
    const r = runner()
    const a = r.run('b1', 'a1', 'while True:\n    pass\n', 'py')
    const j = r.run('b1', 'a2', 'for (;;) {}', 'js')
    const other = r.run('b2', 'a1', "print('other board')", 'py')
    await new Promise((res) => setTimeout(res, 300))
    const t0 = Date.now()
    r.cancel('b1')
    expect(await a).toEqual({ out: '', cancelled: true })
    expect(await j).toEqual({ out: '', cancelled: true })
    expect(Date.now() - t0).toBeLessThan(1000)
    expect(await other).toEqual({ out: 'other board' })
    expect(r.running()).toBe(0)
  })

  it('cancel one card; a second run of a card replaces its first; shutdown stops everything', async () => {
    const r = runner()
    const a = r.run('b1', 'a1', 'while True:\n    pass\n', 'py')
    const b = r.run('b1', 'a2', 'while True:\n    pass\n', 'py')
    await new Promise((res) => setTimeout(res, 200))
    r.cancel('b1', 'a1')
    expect(await a).toEqual({ out: '', cancelled: true })
    expect(r.running()).toBe(1)
    const b2 = r.run('b1', 'a2', "print('again')", 'py')
    expect(await b).toEqual({ out: '', cancelled: true })
    expect(await b2).toEqual({ out: 'again' })
    const c = r.run('b1', 'a3', 'for (;;) {}', 'js')
    await new Promise((res) => setTimeout(res, 200))
    r.shutdown()
    expect(await c).toEqual({ out: '', cancelled: true })
    expect(r.running()).toBe(0)
  })
})
