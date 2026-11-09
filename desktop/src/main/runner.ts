/**
 * The Runner (Plan 3 Task 1): runs a code card's source on this Mac, in the main process's care, never in the page.
 *
 * - Python: the person's own `python3` (found by the Brain's `resolveBin`, so an app opened from Finder finds it
 *   too), a new process per run, the source on stdin (`python3 -u -`), in its own process group, with a bare
 *   environment (none of the app's variables: PATH, HOME, a UTF-8 locale and TMPDIR only). An error shows only the
 *   last non-empty line of its traceback (the prototype's L667); a crash with nothing on stderr names its exit code.
 * - JavaScript: a new process per run (an Electron utilityProcess running runjs.ts; `forkJs`), the source in a fresh
 *   `vm` context with a captured console.
 * - Either one: stopped (SIGKILL) at 10 s with `stopped: ran over 10 s`; stdout and stderr together capped at 64 KB,
 *   then the program is stopped and the output ends `…output cut`.
 * - One run per card: a second run of a card stops its first. `cancel(board)` (a board switch) and
 *   `cancel(board, id)` (an undo of the run) stop runs; a stopped run resolves `{ out: '', cancelled: true }`.
 *
 * KNOWN LIMIT (v1, to settle before any public release): there is no sandbox. A Python program can do anything the
 * person's account can (read and write their files, use the network, start other programs); the JavaScript `vm`
 * context has no Node API in reach but is not a security boundary either. Flutter runs only code the person wrote
 * on their own board and clicked `▶ run` on.
 */
import { spawn as nodeSpawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import { dirname } from 'node:path'
import { homedir, tmpdir } from 'node:os'

import type { RunLang as Lang, RunResult } from '../shared/api'
export type { RunLang as Lang, RunResult } from '../shared/api'

export const RUN_MS = 10_000
export const RUN_CAP = 64 * 1024
export const STOPPED = 'stopped: ran over 10 s'
export const CUT = '…output cut'
export const NO_PYTHON = 'python3 not found'

/** the JavaScript process, whatever starts it (a utilityProcess in the app, a Node fork in the tests) */
export interface JsChild {
  send(m: { src: string }): void
  onMessage(fn: (m: unknown) => void): void
  onExit(fn: (code: number | null) => void): void
  kill(): void
}

export interface RunnerOpts {
  /** where python3 is (null: not installed) */
  python: () => Promise<string | null>
  /** forget a cached "not found", so the next run looks again */
  forget?: () => void
  forkJs: () => JsChild
  spawn?: (cmd: string, args: string[], o: SpawnOptions) => ChildProcess
  limitMs?: number
  cap?: number
}

interface Job { board: string; id: string; stop: () => void }

/** the text a program wrote, without the newline it ended on */
const trimEnd = (s: string): string => s.replace(/�+$/, '').replace(/\r?\n$/, '')
const lastLine = (s: string): string => s.split('\n').map((l) => l.trim()).filter(Boolean).pop() ?? ''

export class Runner {
  private jobs = new Set<Job>()
  private limit: number
  private cap: number

  constructor(private o: RunnerOpts) {
    this.limit = o.limitMs ?? RUN_MS
    this.cap = o.cap ?? RUN_CAP
  }

  /** run card `id`'s source on `board`; never rejects */
  run(board: string, id: string, src: string, lang: Lang): Promise<RunResult> {
    this.cancel(board, id)
    return new Promise<RunResult>((resolve) => {
      let done = false
      let kill: (() => void) | null = null
      const job: Job = {
        board, id,
        stop: () => finish({ out: '', cancelled: true })
      }
      const finish = (r: RunResult): void => {
        if (done) return
        done = true
        this.jobs.delete(job)
        clearTimeout(timer)
        try { kill?.() } catch { /* already gone */ }
        resolve(r)
      }
      this.jobs.add(job)
      // the clock starts with the process (finding python3 is not the program's time)
      let timer: ReturnType<typeof setTimeout> | undefined
      const arm = (onTime: () => void): void => { timer = setTimeout(onTime, this.limit) }
      const started = (k: () => void): void => { kill = k }
      const isDone = () => done
      if (lang === 'js') this.js(src, finish, arm, started)
      else void this.py(src, finish, arm, started, isDone)
    })
  }

  /** stop the board's runs (a board switch), or the one of card `id` (an undo) */
  cancel(board: string, id?: string): void {
    for (const j of [...this.jobs]) if (j.board === board && (id === undefined || j.id === id)) j.stop()
  }

  /** how many runs are going */
  running(): number {
    return this.jobs.size
  }

  /** stop everything (the app quits) */
  shutdown(): void {
    for (const j of [...this.jobs]) j.stop()
  }

  private async py(
    src: string, finish: (r: RunResult) => void, arm: (f: () => void) => void, started: (k: () => void) => void, isDone: () => boolean
  ): Promise<void> {
    let bin: string | null = null
    try { bin = await this.o.python() } catch { bin = null }
    if (isDone()) return
    if (!bin) {
      this.o.forget?.()
      return finish({ out: '', err: NO_PYTHON })
    }
    const env: NodeJS.ProcessEnv = {
      PATH: dirname(bin) + ':/usr/bin:/bin:/usr/sbin:/sbin',
      HOME: homedir(),
      TMPDIR: tmpdir(),
      LANG: 'en_US.UTF-8',
      LC_ALL: 'en_US.UTF-8',
      PYTHONIOENCODING: 'utf-8',
      PYTHONDONTWRITEBYTECODE: '1'
    }
    let child: ChildProcess
    try {
      child = (this.o.spawn ?? nodeSpawn)(bin, ['-u', '-'], { cwd: tmpdir(), env, stdio: ['pipe', 'pipe', 'pipe'], detached: true })
    } catch {
      this.o.forget?.()
      return finish({ out: '', err: NO_PYTHON })
    }
    // the whole process group: a program that started others takes them with it
    started(() => {
      try { if (child.pid) process.kill(-child.pid, 'SIGKILL') } catch { /* gone */ }
      try { child.kill('SIGKILL') } catch { /* gone */ }
    })
    const out: Buffer[] = []
    const err: Buffer[] = []
    let size = 0
    let cut = false
    const text = (): { o: string; e: string } => ({ o: trimEnd(Buffer.concat(out).toString('utf8')), e: trimEnd(Buffer.concat(err).toString('utf8')) })
    const take = (into: Buffer[]) => (b: Buffer): void => {
      if (cut) return
      if (size + b.length > this.cap) {
        into.push(b.subarray(0, this.cap - size))
        size = this.cap
        cut = true
        const t = text()
        finish({ out: [t.o, t.e].filter(Boolean).join('\n') + '\n' + CUT })
        return
      }
      size += b.length
      into.push(b)
    }
    child.stdout!.on('data', take(out))
    child.stderr!.on('data', take(err))
    child.stdin!.on('error', () => { /* the program ended before reading all of its source */ })
    child.on('error', (e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT' || e.code === 'EACCES') this.o.forget?.()
      finish({ out: '', err: e.code === 'ENOENT' || e.code === 'EACCES' ? NO_PYTHON : String(e.message || e) })
    })
    arm(() => finish({ out: text().o, err: STOPPED }))
    // 'close': the process has exited and its output is all read
    child.on('close', (code, signal) => {
      const t = text()
      if (code === 0) return finish({ out: [t.o, t.e].filter(Boolean).join('\n') })
      const why = lastLine(t.e) || (code != null ? 'exited with code ' + code : 'stopped by ' + (signal ?? 'a signal'))
      finish({ out: t.o, err: why })
    })
    child.stdin!.end(src)
  }

  private js(src: string, finish: (r: RunResult) => void, arm: (f: () => void) => void, started: (k: () => void) => void): void {
    let child: JsChild
    try {
      child = this.o.forkJs()
    } catch (e) {
      return finish({ out: '', err: 'JavaScript could not start: ' + String((e as Error)?.message ?? e) })
    }
    started(() => child.kill())
    child.onMessage((m) => {
      const r = m as { out?: unknown; err?: unknown } | null
      const out = typeof r?.out === 'string' ? r.out : ''
      finish(typeof r?.err === 'string' ? { out, err: r.err } : { out })
    })
    child.onExit((code) => finish({ out: '', err: 'exited with code ' + (code ?? -1) }))
    arm(() => finish({ out: '', err: STOPPED }))
    child.send({ src })
  }
}
