import { appendFile, mkdir } from 'node:fs/promises'
import { dirname, delimiter } from 'node:path'
import { ROLES, type AskFailure, type AskOpts, type AskResult, type BrainStatus, type Role } from '../../shared/api'
import { CliError, type CliFailureKind } from './cli'
import type { Exec } from './path'

/** one run of a role's prompt on a model; `signal` aborts it (reason `timeout` or `cancelled`) and must kill its
 *  process; throws a CliError (anything else counts as `failed`). `role` is for the test runner's canned replies. */
export type Runner = (
  prompt: string, model: string, signal: AbortSignal, onDelta: (text: string) => void, role: Role
) => Promise<string>

/** the store's settings table (key → value) */
export interface Settings { get(key: string): string | null; set(key: string, value: string): void }

export interface BrainDeps {
  run: Runner
  /** is Claude usable: `claude` on PATH and logged in */
  check: () => Promise<BrainStatus>
  settings: Settings
  /** `<userData>/logs/calls.jsonl`, or null for no log */
  logFile: string | null
  now?: () => number
}

export const DEFAULT_MODELS: Readonly<Record<Role, string>> = {
  scribe: 'claude-haiku-5-5', shape: 'claude-haiku-5-5',
  coach: 'claude-sonnet-5-5', visual: 'claude-sonnet-5-5', draw: 'claude-sonnet-5-5'
}
export const TIMEOUT_MS: Readonly<Record<Role, number>> = { scribe: 20000, shape: 20000, visual: 25000, draw: 60000, coach: 40000 }
/** lower runs first: the Scribe/Placer, then the coach, then Shape, then the Visualizer and drawings */
const PRIORITY: Readonly<Record<Role, number>> = { scribe: 0, coach: 1, shape: 2, visual: 3, draw: 3 }
export const CONCURRENCY = 3
export const CACHE_MAX = 200
/** status checks: once at start, then after a failure, no more often than this */
export const RECHECK_MS = 60_000

const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._:[\]-]{0,99}$/
export function checkRole(r: unknown): Role {
  if (typeof r !== 'string' || !(ROLES as readonly string[]).includes(r)) throw new Error('invalid argument: unknown role')
  return r as Role
}
/** a model id goes on the command line, so it may never look like a flag */
export function checkModel(m: unknown): string {
  if (typeof m !== 'string' || !MODEL_RE.test(m)) throw new Error('invalid argument: model must be a model id')
  return m
}

type Outcome = { ok: true; text: string } | { ok: false; code: AskFailure; reason?: string; kind?: CliFailureKind; until?: number }

type Call = {
  id: string; role: Role; prompt: string; model: string; board: string; step: number; stream: boolean
  onDelta?: (text: string) => void
  resolve: (r: AskResult) => void
  seq: number; asked: number
  ac?: AbortController; timer?: ReturnType<typeof setTimeout>; started?: number; done?: boolean
}

/**
 * Every call to Claude: a priority queue running at most 3, per-role models (stored in the settings) and
 * timeouts, an in-memory cache of successful replies (LRU, 200), cancellation by board and step, a status that
 * says whether Claude is usable, and a JSONL log of every run. `ask` never rejects.
 */
export class Brain {
  private queue: Call[] = []
  /** asked while Claude was unavailable, waiting on a re-check before they queue */
  private waiting = new Set<Call>()
  private running = new Set<Call>()
  private cache = new Map<string, string>()
  private seq = 0
  private now: () => number
  private current: BrainStatus | null = null
  private lastCheck = -Infinity
  private checking: Promise<void> | null = null
  /** a usage limit: Claude stays unavailable until then (epoch ms), whatever `claude auth status` says (it still
   *  says logged in); 0 when there is none */
  private limitUntil = 0
  private listeners = new Set<(s: BrainStatus) => void>()
  private log: Promise<void> = Promise.resolve()
  private logDir: Promise<unknown> | null = null

  constructor(private deps: BrainDeps) {
    this.now = deps.now ?? Date.now
    void this.recheck()
  }

  models(): Record<Role, string> {
    const out = { ...DEFAULT_MODELS }
    for (const r of ROLES) {
      const v = this.deps.settings.get(`model.${r}`)
      if (v && MODEL_RE.test(v)) out[r] = v
    }
    return out
  }

  setModel(role: Role, model: string): void {
    this.deps.settings.set(`model.${checkRole(role)}`, checkModel(model))
  }

  /** while Claude is unavailable, a status asked 60 s or more after the last check checks again (the renderer polls
   *  it, so Claude comes back once the person logs in, without waiting for an ask); during a usage limit it does not
   *  check before the reset time (auth status cannot see a limit, so it would flap online and offline) */
  async status(): Promise<BrainStatus> {
    if (this.checking) await this.checking
    if (this.mayRecheck()) await this.recheck()
    return this.current ?? { available: false, reason: 'not checked yet' }
  }

  /** the status when it changes (the first check's result included); returns an unsubscribe */
  onStatus(fn: (s: BrainStatus) => void): () => void {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }

  /** resolves once every log line so far is written */
  logged(): Promise<void> { return this.log }

  async ask(id: string, role: Role, prompt: string, opts: AskOpts, onDelta?: (text: string) => void): Promise<AskResult> {
    const model = this.models()[role]
    const key = cacheKey(role, model, prompt)
    const hit = this.cache.get(key)
    if (hit !== undefined) {
      // most recently used goes last
      this.cache.delete(key); this.cache.set(key, hit)
      if (opts.stream) onDelta?.(hit)
      return { ok: true, text: hit, ms: 0, cached: true }
    }
    let resolve!: (r: AskResult) => void
    const result = new Promise<AskResult>((r) => { resolve = r })
    const c: Call = {
      id, role, prompt, model, board: opts.board, step: opts.step, stream: opts.stream === true, onDelta,
      resolve, seq: this.seq++, asked: this.now()
    }
    // Claude known to be unusable: answer at once, no process (a re-check at most every 60 s)
    if (this.current && !this.current.available) {
      if (this.mayRecheck()) {
        // a cancel may come while the check runs
        this.waiting.add(c)
        await this.recheck()
        this.waiting.delete(c)
        if (c.done) return result
      }
      if (this.current && !this.current.available) return { ok: false, code: 'unavailable' }
    }
    this.queue.push(c)
    this.pump()
    return result
  }

  /** the board's calls: all, those for steps >= `step`, or the one named `id`; running ones are killed */
  cancel(match: { board: string; step?: number; id?: string }): void {
    const hits = (c: Call) =>
      c.board === match.board && (match.step === undefined || c.step >= match.step) && (match.id === undefined || c.id === match.id)
    const dropped = [...this.waiting, ...this.queue].filter(hits)
    this.queue = this.queue.filter((c) => !hits(c))
    for (const c of dropped) { c.done = true; c.resolve({ ok: false, code: 'cancelled' }) }
    for (const c of [...this.running]) if (hits(c)) this.end(c, { ok: false, code: 'cancelled' })
    this.pump()
  }

  /** the app is quitting: kill every process, drop the queue */
  shutdown(): void {
    for (const c of [...this.waiting, ...this.queue]) { c.done = true; c.resolve({ ok: false, code: 'cancelled' }) }
    this.queue = []
    for (const c of [...this.running]) this.end(c, { ok: false, code: 'cancelled' })
  }

  private pump(): void {
    while (this.running.size < CONCURRENCY && this.queue.length) {
      let best = 0
      for (let i = 1; i < this.queue.length; i++) {
        const a = this.queue[i], b = this.queue[best]
        if (PRIORITY[a.role] < PRIORITY[b.role] || (PRIORITY[a.role] === PRIORITY[b.role] && a.seq < b.seq)) best = i
      }
      const [c] = this.queue.splice(best, 1)
      this.start(c)
    }
  }

  private start(c: Call): void {
    c.ac = new AbortController()
    c.started = this.now()
    this.running.add(c)
    // the role's timeout counts from the start, not from the queue
    c.timer = setTimeout(() => this.end(c, { ok: false, code: 'timeout' }), TIMEOUT_MS[c.role])
    let p: Promise<string>
    try {
      p = this.deps.run(c.prompt, c.model, c.ac.signal, (d) => { if (!c.done && c.stream) c.onDelta?.(d) }, c.role)
    } catch (e) {
      p = Promise.reject(e)
    }
    p.then(
      (text) => this.end(c, { ok: true, text }),
      (e: unknown) => this.end(c, e instanceof CliError
        ? { ok: false, code: e.code, reason: e.message, ...(e.kind ? { kind: e.kind } : {}), ...(e.until !== undefined ? { until: e.until } : {}) }
        : { ok: false, code: 'failed', reason: String(e) })
    )
  }

  /** a run's outcome (the first one wins; a later one is ignored) */
  private end(c: Call, out: Outcome): void {
    if (c.done) return
    c.done = true
    if (c.timer) clearTimeout(c.timer)
    this.running.delete(c)
    // a timed-out or cancelled run is killed through its signal
    if (!out.ok && (out.code === 'timeout' || out.code === 'cancelled')) c.ac?.abort(out.code)
    const ms = this.now() - (c.started ?? this.now())
    if (out.ok) {
      this.remember(cacheKey(c.role, c.model, c.prompt), out.text)
      this.limitUntil = 0
      this.setStatus({ available: true })
      c.resolve({ ok: true, text: out.text, ms, cached: false })
    } else {
      if (out.code === 'unavailable' && out.kind === 'limit') {
        // a usage limit: offline until it resets (a later limit can only push that out), and only then checked again
        this.lastCheck = this.now()
        this.limitUntil = Math.max(this.limitUntil, out.until ?? this.now() + RECHECK_MS)
        this.setStatus({ available: false, reason: `usage limit reached, back at ${new Date(this.limitUntil).toISOString()}` })
      } else if (out.code === 'unavailable') {
        // the run itself says why: as good as a check
        this.lastCheck = this.now()
        this.setStatus({ available: false, reason: out.reason ?? 'claude is unavailable' })
      } else if (out.code !== 'cancelled' && !this.limited() && this.now() - this.lastCheck >= RECHECK_MS) {
        void this.recheck()
      }
      c.resolve({ ok: false, code: out.code })
    }
    this.writeLog(c, ms, out)
    this.pump()
  }

  private remember(key: string, text: string): void {
    this.cache.delete(key)
    this.cache.set(key, text)
    while (this.cache.size > CACHE_MAX) this.cache.delete(this.cache.keys().next().value as string)
  }

  /** within a usage limit's window */
  private limited(): boolean { return this.limitUntil > this.now() }

  /** unavailable, the last check 60 s or more ago, and no usage limit still running */
  private mayRecheck(): boolean {
    return !!this.current && !this.current.available && !this.limited() && this.now() - this.lastCheck >= RECHECK_MS
  }

  private recheck(): Promise<void> {
    if (this.checking) return this.checking
    this.lastCheck = this.now()
    this.checking = Promise.resolve()
      .then(() => this.deps.check())
      // a check that ends inside a usage limit (one hit while it ran) does not bring Claude back
      .then((s) => { if (!(s.available && this.limited())) this.setStatus(s) }, () => this.setStatus({ available: false, reason: 'could not check claude' }))
      .finally(() => { this.checking = null })
    return this.checking
  }

  private setStatus(s: BrainStatus): void {
    const next: BrainStatus = s.available ? { available: true } : { available: false, reason: s.reason ?? 'claude is unavailable' }
    const cur = this.current
    if (cur && cur.available === next.available && cur.reason === next.reason) return
    this.current = next
    for (const fn of this.listeners) {
      try { fn(next) } catch (e) { console.error('brain status listener', e) }
    }
  }

  private writeLog(c: Call, ms: number, out: Outcome): void {
    const file = this.deps.logFile
    if (!file) return
    const row: Record<string, unknown> = {
      ts: new Date().toISOString(), ms, wait: (c.started ?? c.asked) - c.asked,
      role: c.role, model: c.model, ok: out.ok, prompt: c.prompt, text: out.ok ? out.text : ''
    }
    if (!out.ok) {
      row['code'] = out.code
      // why it failed: the CLI's own words and their class (the only clue when "Flutter went quiet"), and for a
      // usage limit when Flutter tries again
      if (out.reason) row['reason'] = out.reason
      if (out.kind) row['class'] = out.kind
      if (out.until !== undefined) row['until'] = new Date(out.until).toISOString()
    }
    const line = JSON.stringify(row) + '\n'
    this.logDir ??= mkdir(dirname(file), { recursive: true })
    const dir = this.logDir
    this.log = this.log
      .then(() => dir)
      .then(() => appendFile(file, line, 'utf8'))
      .catch((e: unknown) => { console.error('brain log', e) })
  }
}

const cacheKey = (role: Role, model: string, prompt: string) => `${role}\u0000${model}\u0000${prompt}`

/** `claude` on PATH (as the login shell sees it) and logged in, by `claude auth status --json` (no model call) */
export async function checkClaude(bin: () => Promise<string | null>, exec: Exec): Promise<BrainStatus> {
  const b = await bin()
  if (!b) return { available: false, reason: 'claude is not on PATH' }
  let r: { code: number; stdout: string }
  try {
    r = await exec(b, ['auth', 'status', '--json'], { PATH: [dirname(b), process.env['PATH'] ?? ''].join(delimiter) })
  } catch {
    return { available: false, reason: 'claude could not start' }
  }
  let o: { loggedIn?: unknown } | null = null
  try { o = JSON.parse(r.stdout) as { loggedIn?: unknown } } catch { /* not JSON */ }
  if (o && typeof o === 'object') {
    return o.loggedIn === true ? { available: true } : { available: false, reason: 'not logged in to Claude (run `claude` and /login)' }
  }
  return r.code === 0 ? { available: true } : { available: false, reason: 'claude auth status failed' }
}
