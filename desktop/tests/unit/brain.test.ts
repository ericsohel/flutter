import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Brain, DEFAULT_MODELS, TIMEOUT_MS, checkClaude, type Runner } from '../../src/main/brain/brain'
import { CliError, LIMIT_FLOOR_MS, classifyCli } from '../../src/main/brain/cli'
import type { AskResult, BrainStatus, Role } from '../../src/shared/api'

/** a runner the test answers by hand: every run is recorded with its signal */
type Run = {
  prompt: string; model: string; signal: AbortSignal; onDelta: (d: string) => void
  ok: (text: string) => void; fail: (e: unknown) => void
}
function manualRunner(): { run: Runner; runs: Run[] } {
  const runs: Run[] = []
  const run: Runner = (prompt, model, signal, onDelta) =>
    new Promise<string>((ok, fail) => { runs.push({ prompt, model, signal, onDelta, ok, fail }) })
  return { run, runs }
}

/** a settings map standing in for the store's settings table */
const memSettings = () => {
  const m = new Map<string, string>()
  return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => { m.set(k, v) }, m }
}
const up = async (): Promise<BrainStatus> => ({ available: true })
const flush = () => new Promise<void>((r) => setTimeout(r, 0))
const opts = (step = 1, board = 'b') => ({ board, step })

let dir: string
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'brain-')) })
afterEach(() => { vi.useRealTimers(); rmSync(dir, { recursive: true, force: true }) })

describe('Brain', () => {
  it('uses the plan\'s models and timeouts per role', () => {
    expect(DEFAULT_MODELS).toEqual({
      scribe: 'claude-haiku-5-5', shape: 'claude-haiku-5-5',
      coach: 'claude-sonnet-5-5', visual: 'claude-sonnet-5-5', draw: 'claude-sonnet-5-5'
    })
    expect(TIMEOUT_MS).toEqual({ scribe: 20000, shape: 20000, visual: 25000, draw: 60000, coach: 40000 })
  })

  it('runs at most 3 at once and starts the next by priority scribe > coach > shape > visual = draw', async () => {
    const { run, runs } = manualRunner()
    const brain = new Brain({ run, check: up, settings: memSettings(), logFile: null })
    const ask = (role: Role, p: string) => brain.ask(p, role, p, opts())
    const done = [ask('visual', 'v1'), ask('visual', 'v2'), ask('visual', 'v3'),
      ask('shape', 's1'), ask('draw', 'd1'), ask('coach', 'c1'), ask('visual', 'v4'), ask('scribe', 'x1')]
    await flush()
    expect(runs.map((r) => r.prompt)).toEqual(['v1', 'v2', 'v3'])
    // each finished run frees one slot, taken by the highest priority waiting (first asked among equals)
    for (let i = 0; i < 5; i++) { runs[i].ok(`t${i}`); await flush() }
    expect(runs.map((r) => r.prompt)).toEqual(['v1', 'v2', 'v3', 'x1', 'c1', 's1', 'd1', 'v4'])
    for (let i = 5; i < 8; i++) runs[i].ok(`t${i}`)
    const res = await Promise.all(done)
    expect(res.every((r) => r.ok)).toBe(true)
  })

  it('never has more than 3 running however calls arrive', async () => {
    let running = 0, peak = 0
    const run: Runner = async () => { running++; peak = Math.max(peak, running); await flush(); await flush(); running--; return 'x' }
    const brain = new Brain({ run, check: up, settings: memSettings(), logFile: null })
    const roles: Role[] = ['scribe', 'shape', 'coach', 'visual', 'draw']
    await Promise.all(Array.from({ length: 20 }, (_, i) => brain.ask(`a${i}`, roles[i % 5], `p${i}`, opts())))
    expect(peak).toBe(3)
  })

  it('identical (role, model, prompt) returns the cached text without a second run', async () => {
    const { run, runs } = manualRunner()
    const s = memSettings()
    const brain = new Brain({ run, check: up, settings: s, logFile: null })
    const a = brain.ask('a', 'scribe', 'tidy this', opts())
    await flush(); runs[0].ok('tidied')
    expect(await a).toMatchObject({ ok: true, text: 'tidied', cached: false })
    expect(await brain.ask('b', 'scribe', 'tidy this', opts(2))).toEqual({ ok: true, text: 'tidied', ms: 0, cached: true })
    expect(runs).toHaveLength(1)
    // another role, prompt or model is another call
    void brain.ask('c', 'shape', 'tidy this', opts()); await flush()
    void brain.ask('d', 'scribe', 'tidy that', opts()); await flush()
    brain.setModel('scribe', 'claude-sonnet-5-5')
    void brain.ask('e', 'scribe', 'tidy this', opts()); await flush()
    expect(runs.map((r) => [r.prompt, r.model])).toEqual([
      ['tidy this', 'claude-haiku-5-5'], ['tidy this', 'claude-haiku-5-5'], ['tidy that', 'claude-haiku-5-5'], ['tidy this', 'claude-sonnet-5-5']
    ])
  })

  it('caches only replies that succeeded, at most 200, dropping the least recently used', async () => {
    let n = 0
    const run: Runner = async (p) => { n++; if (p === 'bad') throw new CliError('failed', 'boom'); return `r:${p}` }
    const brain = new Brain({ run, check: up, settings: memSettings(), logFile: null })
    expect(await brain.ask('a', 'coach', 'bad', opts())).toEqual({ ok: false, code: 'failed' })
    expect(await brain.ask('a', 'coach', 'bad', opts())).toEqual({ ok: false, code: 'failed' })
    expect(n).toBe(2)
    n = 0
    for (let i = 0; i < 200; i++) await brain.ask(`k${i}`, 'shape', `p${i}`, opts())
    expect((await brain.ask('x', 'shape', 'p0', opts())).ok && n).toBe(200) // p0 is now the most recent
    await brain.ask('y', 'shape', 'p200', opts()) // evicts p1, the least recently used
    expect(n).toBe(201)
    await brain.ask('z', 'shape', 'p0', opts())
    expect(n).toBe(201)
    await brain.ask('w', 'shape', 'p1', opts())
    expect(n).toBe(202)
  })

  it('a cached reply asked with stream arrives as one delta', async () => {
    const run: Runner = async () => 'whole note'
    const brain = new Brain({ run, check: up, settings: memSettings(), logFile: null })
    await brain.ask('a', 'coach', 'p', opts())
    const deltas: string[] = []
    await brain.ask('b', 'coach', 'p', { ...opts(), stream: true }, (d) => deltas.push(d))
    expect(deltas).toEqual(['whole note'])
  })

  it('forwards streamed deltas only when asked to stream, and none after the call ends', async () => {
    const { run, runs } = manualRunner()
    const brain = new Brain({ run, check: up, settings: memSettings(), logFile: null })
    const got: string[] = []
    const a = brain.ask('a', 'coach', 'p', { ...opts(), stream: true }, (d) => got.push(d))
    const b = brain.ask('b', 'coach', 'q', opts(), (d) => got.push(`b:${d}`))
    await flush()
    runs[0].onDelta('Hi'); runs[0].onDelta(' there'); runs[1].onDelta('quiet')
    runs[0].ok('Hi there'); runs[1].ok('quiet')
    await Promise.all([a, b])
    runs[0].onDelta('late')
    expect(got).toEqual(['Hi', ' there'])
  })

  it('cancel(board, step) kills running and drops queued calls for steps >= step', async () => {
    const { run, runs } = manualRunner()
    const brain = new Brain({ run, check: up, settings: memSettings(), logFile: null })
    const calls = [1, 2, 3, 4, 5].map((st) => brain.ask(`s${st}`, 'coach', `p${st}`, opts(st, 'b')))
    const other = brain.ask('o', 'coach', 'other', opts(9, 'c'))
    await flush()
    expect(runs.map((r) => r.prompt)).toEqual(['p1', 'p2', 'p3'])
    brain.cancel({ board: 'b', step: 2 })
    expect(runs[0].signal.aborted).toBe(false)
    expect(runs[1].signal.aborted && runs[2].signal.aborted).toBe(true)
    const res = await Promise.all(calls.slice(1))
    expect(res).toEqual(Array(4).fill({ ok: false, code: 'cancelled' }))
    await flush()
    // the freed slots go to the other board's call; the dropped calls never start
    expect(runs.map((r) => r.prompt)).toEqual(['p1', 'p2', 'p3', 'other'])
    // a reply that lands after its cancel changes nothing
    runs[1].ok('late')
    runs[0].ok('first'); runs[3].ok('o')
    expect(await calls[0]).toMatchObject({ ok: true, text: 'first' })
    expect(await other).toMatchObject({ ok: true, text: 'o' })
    // the late reply was not cached: asking again runs again
    const again = brain.ask('again', 'coach', 'p2', opts(2))
    await flush()
    expect(runs.map((r) => r.prompt)).toEqual(['p1', 'p2', 'p3', 'other', 'p2'])
    runs[4].ok('fresh')
    expect(await again).toMatchObject({ ok: true, text: 'fresh', cached: false })
  })

  it('cancel without a step clears the whole board; with an id only that call', async () => {
    const { run, runs } = manualRunner()
    const brain = new Brain({ run, check: up, settings: memSettings(), logFile: null })
    const a = brain.ask('a', 'scribe', 'pa', opts(1, 'b'))
    const b = brain.ask('b', 'scribe', 'pb', opts(7, 'b'))
    const c = brain.ask('c', 'scribe', 'pc', opts(1, 'c'))
    await flush()
    brain.cancel({ board: 'c', id: 'a' }) // a is on board b: nothing
    expect(runs.some((r) => r.signal.aborted)).toBe(false)
    brain.cancel({ board: 'b', id: 'b' })
    expect(await b).toEqual({ ok: false, code: 'cancelled' })
    expect(runs[0].signal.aborted).toBe(false)
    brain.cancel({ board: 'b' })
    expect(await a).toEqual({ ok: false, code: 'cancelled' })
    runs[2].ok('c'); expect((await c).ok).toBe(true)
  })

  it('a call past its role timeout resolves {ok:false, code:\'timeout\'} and its process is killed', async () => {
    vi.useFakeTimers()
    const { run, runs } = manualRunner()
    const brain = new Brain({ run, check: up, settings: memSettings(), logFile: null })
    const results: Partial<Record<Role, AskResult>> = {}
    const roles: Role[] = ['scribe', 'coach', 'draw']
    for (const r of roles) void brain.ask(r, r, r, opts()).then((x) => { results[r] = x })
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(19999)
    expect(results).toEqual({})
    await vi.advanceTimersByTimeAsync(1)
    expect(results.scribe).toEqual({ ok: false, code: 'timeout' })
    expect(runs[0].signal.aborted).toBe(true)
    expect(runs[0].signal.reason).toBe('timeout')
    await vi.advanceTimersByTimeAsync(20000)
    expect(results.coach).toEqual({ ok: false, code: 'timeout' })
    await vi.advanceTimersByTimeAsync(20000)
    expect(results.draw).toEqual({ ok: false, code: 'timeout' })
    expect(runs.every((r) => r.signal.aborted)).toBe(true)
  })

  it('the timeout counts from when the call starts, not while it waits in the queue', async () => {
    vi.useFakeTimers()
    const { run, runs } = manualRunner()
    const brain = new Brain({ run, check: up, settings: memSettings(), logFile: null })
    for (let i = 0; i < 3; i++) void brain.ask(`v${i}`, 'visual', `v${i}`, opts())
    let late: AskResult | undefined
    void brain.ask('s', 'shape', 's', opts()).then((x) => { late = x })
    await vi.advanceTimersByTimeAsync(15000)
    runs[0].ok('done')
    await vi.advanceTimersByTimeAsync(19000)
    expect(late).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1000)
    expect(late).toEqual({ ok: false, code: 'timeout' })
  })

  it('appends {ts, ms, role, model, ok, prompt, text} to <userData>/logs/calls.jsonl', async () => {
    const logFile = join(dir, 'logs', 'calls.jsonl')
    let i = 0
    const run: Runner = async () => { if (i++ === 1) throw new CliError('failed', 'boom'); return 'reply' }
    const brain = new Brain({ run, check: up, settings: memSettings(), logFile })
    await brain.ask('a', 'scribe', 'the prompt', opts())
    await brain.ask('b', 'coach', 'second', opts())
    await brain.ask('c', 'scribe', 'the prompt', opts()) // cached: no run, no line
    await brain.logged()
    expect(existsSync(logFile)).toBe(true)
    const rows = readFileSync(logFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ role: 'scribe', model: 'claude-haiku-5-5', ok: true, prompt: 'the prompt', text: 'reply' })
    expect(rows[1]).toMatchObject({ role: 'coach', model: 'claude-sonnet-5-5', ok: false, prompt: 'second', text: '', code: 'failed', reason: 'boom' })
    for (const r of rows) {
      expect(typeof r.ts).toBe('string')
      expect(Number.isNaN(Date.parse(r.ts as string))).toBe(false)
      expect(typeof r.ms).toBe('number')
    }
  })

  it('status is unavailable with reason when \'claude\' is not on PATH or exits with a login error, and checks once at start, then after each failure, no more than every 60 s', async () => {
    let t = 1_000_000
    let state: BrainStatus = { available: false, reason: 'claude is not on PATH' }
    let checks = 0
    const check = async () => { checks++; return state }
    const { run, runs } = manualRunner()
    const brain = new Brain({ run, check, settings: memSettings(), logFile: null, now: () => t })
    const seen: BrainStatus[] = []
    brain.onStatus((s) => seen.push(s))
    expect(await brain.status()).toEqual({ available: false, reason: 'claude is not on PATH' })
    expect(checks).toBe(1)
    // unavailable: asks answer at once, without a process, and do not re-check within 60 s
    expect(await brain.ask('a', 'coach', 'p', opts())).toEqual({ ok: false, code: 'unavailable' })
    t += 59_999
    expect(await brain.ask('a', 'coach', 'p', opts())).toEqual({ ok: false, code: 'unavailable' })
    expect(checks).toBe(1)
    expect(runs).toHaveLength(0)
    // 60 s on, the next ask checks again; claude is back, so the call runs
    state = { available: true }
    t += 1
    const b = brain.ask('b', 'coach', 'p', opts())
    await flush(); await flush()
    expect(checks).toBe(2)
    expect(await brain.status()).toEqual({ available: true })
    runs[0].ok('hi'); expect((await b).ok).toBe(true)
    // a login error from a run: unavailable with the CLI's reason, at once, without waiting for a check
    const c = brain.ask('c', 'coach', 'q', opts())
    await flush()
    runs[1].fail(new CliError('unavailable', 'Not logged in · Please run /login'))
    expect(await c).toEqual({ ok: false, code: 'unavailable' })
    expect(await brain.status()).toEqual({ available: false, reason: 'Not logged in · Please run /login' })
    // each change is announced once (the first check's result included), nothing repeats
    expect(seen).toEqual([
      { available: false, reason: 'claude is not on PATH' },
      { available: true },
      { available: false, reason: 'Not logged in · Please run /login' }
    ])
    expect(checks).toBe(2)
  })

  it('logs the failure\'s reason and class, and for a usage limit when it resets', async () => {
    const logFile = join(dir, 'logs', 'calls.jsonl')
    const until = Date.UTC(2026, 10, 8, 15, 0, 0)
    let i = 0
    const run: Runner = async () => {
      if (i++ === 0) throw classifyCli('API Error: 529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}')
      throw new CliError('unavailable', 'Claude AI usage limit reached|' + until / 1000, 'limit', until)
    }
    const brain = new Brain({ run, check: up, settings: memSettings(), logFile, now: () => until - 3_600_000 })
    await brain.ask('a', 'scribe', 'one', opts())
    await brain.ask('b', 'coach', 'two', opts())
    await brain.logged()
    const rows = readFileSync(logFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>)
    expect(rows[0]).toMatchObject({ code: 'failed', class: 'transient', reason: expect.stringContaining('overloaded_error') })
    expect(rows[0].until).toBeUndefined()
    expect(rows[1]).toMatchObject({ code: 'unavailable', class: 'limit', reason: 'Claude AI usage limit reached|' + until / 1000, until: new Date(until).toISOString() })
  })

  it('a usage limit: offline once, held through the renderer\'s polls (auth status still says logged in) until it resets', async () => {
    let t = 1_000_000
    let checks = 0
    const check = async (): Promise<BrainStatus> => { checks++; return { available: true } }
    const { run, runs } = manualRunner()
    const brain = new Brain({ run, check, settings: memSettings(), logFile: null, now: () => t })
    const seen: boolean[] = []
    brain.onStatus((s) => seen.push(s.available))
    await brain.status()
    const a = brain.ask('a', 'coach', 'p', opts()); await flush()
    const until = t + 2 * 3_600_000
    runs[0].fail(new CliError('unavailable', 'You\'ve hit your session limit · resets 3pm', 'limit', until))
    expect(await a).toEqual({ ok: false, code: 'unavailable' })
    expect(await brain.status()).toMatchObject({ available: false })
    // two hours of polls every 60 s and lines written meanwhile: no check, no process, still offline
    for (let k = 0; k < 119; k++) {
      t += 60_000
      expect((await brain.status()).available).toBe(false)
      expect(await brain.ask('x' + k, 'scribe', 'line ' + k, opts())).toEqual({ ok: false, code: 'unavailable' })
    }
    expect(checks).toBe(1)
    expect(runs).toHaveLength(1)
    // once the reset time passes, the next poll checks again and Flutter is back
    t = until + 1
    expect(await brain.status()).toEqual({ available: true })
    expect(checks).toBe(2)
    expect(seen).toEqual([true, false, true])
  })

  it('a usage limit with no reset time holds at least 15 minutes; a transient failure stays online', async () => {
    let t = 0
    let checks = 0
    const check = async (): Promise<BrainStatus> => { checks++; return { available: true } }
    const { run, runs } = manualRunner()
    const brain = new Brain({ run, check, settings: memSettings(), logFile: null, now: () => t })
    const seen: boolean[] = []
    brain.onStatus((s) => seen.push(s.available))
    await brain.status()
    // a 429 or an overload: that call failed, Claude is still online
    const a = brain.ask('a', 'coach', 'p', opts()); await flush()
    runs[0].fail(classifyCli('API Error: 429 {"type":"error","error":{"type":"rate_limit_error","message":"Rate limit exceeded"}}', t))
    expect(await a).toEqual({ ok: false, code: 'failed' })
    expect(await brain.status()).toEqual({ available: true })
    const b = brain.ask('b', 'coach', 'q', opts()); await flush()
    expect(runs).toHaveLength(2)
    runs[1].fail(classifyCli('Usage limit reached', t))
    expect(await b).toEqual({ ok: false, code: 'unavailable' })
    t = LIMIT_FLOOR_MS - 1
    expect((await brain.status()).available).toBe(false)
    t = LIMIT_FLOOR_MS
    expect((await brain.status()).available).toBe(true)
    expect(seen).toEqual([true, false, true])
  })

  it('status() while unavailable re-checks once 60 s have passed (the renderer polls it), never sooner', async () => {
    let t = 0
    let state: BrainStatus = { available: false, reason: 'logged out' }
    let checks = 0
    const brain = new Brain({ run: manualRunner().run, check: async () => { checks++; return state }, settings: memSettings(), logFile: null, now: () => t })
    expect(await brain.status()).toEqual({ available: false, reason: 'logged out' })
    t = 59_999
    await brain.status()
    expect(checks).toBe(1)
    state = { available: true }
    t = 60_000
    expect(await brain.status()).toEqual({ available: true })
    expect(checks).toBe(2)
    t = 500_000
    await brain.status() // available: no check
    expect(checks).toBe(2)
  })

  it('a call waiting on a re-check is cancelled by a cancel that comes meanwhile', async () => {
    let t = 0
    let release!: (s: BrainStatus) => void
    let checks = 0
    const check = (): Promise<BrainStatus> => {
      checks++
      return checks === 1 ? Promise.resolve({ available: false, reason: 'logged out' }) : new Promise((r) => { release = r })
    }
    const { run, runs } = manualRunner()
    const brain = new Brain({ run, check, settings: memSettings(), logFile: null, now: () => t })
    await brain.status()
    t = 60_000
    const a = brain.ask('a', 'coach', 'p', opts(4))
    await flush()
    expect(checks).toBe(2)
    brain.cancel({ board: 'b', step: 4 })
    release({ available: true })
    expect(await a).toEqual({ ok: false, code: 'cancelled' })
    await flush()
    expect(runs).toHaveLength(0)
  })

  it('a failed run re-checks the status, at most once per 60 s', async () => {
    let t = 0
    let checks = 0
    const check = async (): Promise<BrainStatus> => { checks++; return { available: true } }
    const run: Runner = async () => { throw new CliError('failed', 'exit 1') }
    const brain = new Brain({ run, check, settings: memSettings(), logFile: null, now: () => t })
    await brain.status()
    expect(checks).toBe(1)
    t = 60_000
    await brain.ask('a', 'coach', 'p1', opts()); await flush()
    expect(checks).toBe(2)
    t = 90_000
    await brain.ask('b', 'coach', 'p2', opts()); await flush()
    expect(checks).toBe(2)
    t = 120_000
    await brain.ask('c', 'coach', 'p3', opts()); await flush()
    expect(checks).toBe(3)
  })

  it('a cancelled call is not a failure: no re-check', async () => {
    let t = 0, checks = 0
    const { run } = manualRunner()
    const brain = new Brain({ run, check: async () => { checks++; return { available: true } }, settings: memSettings(), logFile: null, now: () => t })
    await brain.status()
    t = 100_000
    const a = brain.ask('a', 'coach', 'p', opts()); await flush()
    brain.cancel({ board: 'b' })
    await a; await flush()
    expect(checks).toBe(1)
  })

  it('models are stored per role in the settings, with the defaults until set', async () => {
    const s = memSettings()
    const brain = new Brain({ run: async () => 'x', check: up, settings: s, logFile: null })
    expect(brain.models()).toEqual(DEFAULT_MODELS)
    brain.setModel('coach', 'claude-opus-5-5')
    expect(s.m.get('model.coach')).toBe('claude-opus-5-5')
    const again = new Brain({ run: async () => 'x', check: up, settings: s, logFile: null })
    expect(again.models().coach).toBe('claude-opus-5-5')
    expect(() => brain.setModel('coach', '--dangerously-skip-permissions')).toThrow(/invalid argument/)
    expect(() => brain.setModel('nope' as Role, 'x')).toThrow(/invalid argument/)
  })

  it('a runner that throws something other than a CliError resolves failed, never rejects', async () => {
    const brain = new Brain({ run: async () => { throw new Error('weird') }, check: up, settings: memSettings(), logFile: null })
    expect(await brain.ask('a', 'scribe', 'p', opts())).toEqual({ ok: false, code: 'failed' })
  })

  it('shutdown kills every running call and drops the queue', async () => {
    const { run, runs } = manualRunner()
    const brain = new Brain({ run, check: up, settings: memSettings(), logFile: null })
    const all = Array.from({ length: 5 }, (_, i) => brain.ask(`a${i}`, 'coach', `p${i}`, opts(i, `b${i}`)))
    await flush()
    brain.shutdown()
    expect(runs.every((r) => r.signal.aborted)).toBe(true)
    expect((await Promise.all(all)).every((r) => !r.ok && r.code === 'cancelled')).toBe(true)
  })
})

describe('checkClaude', () => {
  it('is unavailable when claude is not on PATH', async () => {
    expect(await checkClaude(async () => null, async () => ({ code: 0, stdout: '' }))).toEqual({ available: false, reason: 'claude is not on PATH' })
  })
  it('reads `claude auth status --json`', async () => {
    const calls: string[][] = []
    const exec = (out: string, code = 0) => async (bin: string, args: string[]) => { calls.push([bin, ...args]); return { code, stdout: out } }
    expect(await checkClaude(async () => '/opt/bin/claude', exec('{"loggedIn": true, "authMethod": "claude.ai"}'))).toEqual({ available: true })
    expect(calls[0]).toEqual(['/opt/bin/claude', 'auth', 'status', '--json'])
    expect(await checkClaude(async () => '/opt/bin/claude', exec('{"loggedIn": false}', 1))).toEqual({ available: false, reason: 'not logged in to Claude (run `claude` and /login)' })
    expect((await checkClaude(async () => '/opt/bin/claude', exec('garbage', 1))).available).toBe(false)
  })
})
