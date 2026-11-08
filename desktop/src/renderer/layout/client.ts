/**
 * Runs layout off the main thread. At most one solve is in flight; while it runs only the latest request is kept, so
 * requests superseded before they start are dropped. The client owns `prev`: the last result goes back to the worker
 * verbatim (keys and offsets included).
 */
import type { LayoutInput, Prev, Target } from './solve'
import type { WorkerRequest, WorkerResponse } from './worker'

export interface Transport {
  post(msg: WorkerRequest): void
  listen(fn: (msg: WorkerResponse) => void, onError?: (err: unknown) => void): void
  terminate?(): void
}

/** the real thing: a module Worker */
export function workerTransport(): Transport {
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  return {
    post: (m) => w.postMessage(m),
    listen: (fn, onError) => {
      w.onmessage = (e: MessageEvent<WorkerResponse>) => fn(e.data)
      w.onerror = (e) => onError?.(e)
      w.onmessageerror = (e) => onError?.(e)
    },
    terminate: () => w.terminate()
  }
}

export class LayoutClient {
  private seq = 0
  private busy = false
  private pending: { seq: number; input: LayoutInput } | null = null
  private prev = new Map<string, Prev>()
  private fns: Array<(targets: Map<string, Target>, seq: number) => void> = []
  private errFns: Array<(err: unknown) => void> = []

  constructor(private t: Transport = workerTransport()) {
    t.listen((m) => this.done(m), (e) => this.failed(e))
  }

  request(input: LayoutInput): void {
    const job = { seq: ++this.seq, input }
    if (this.busy) this.pending = job
    else this.send(job)
  }

  onResult(fn: (targets: Map<string, Target>, seq: number) => void): void {
    this.fns.push(fn)
  }

  /** a worker error, a clone error or a throwing solve; the last good result stays as `prev` */
  onError(fn: (err: unknown) => void): void {
    this.errFns.push(fn)
  }

  dispose(): void {
    this.fns = []
    this.errFns = []
    this.pending = null
    this.t.terminate?.()
  }

  private send(job: { seq: number; input: LayoutInput }): void {
    this.busy = true
    this.t.post({ seq: job.seq, input: job.input, prev: [...this.prev] })
  }

  private done(m: WorkerResponse): void {
    if (m.error !== undefined) return this.failed(new Error(m.error))
    this.busy = false
    const targets = new Map(m.targets)
    // kept as prev either way, so the next solve stays branch-local
    this.prev = targets
    const next = this.pending
    this.pending = null
    // a result a newer request has already superseded is not emitted: the board would move twice
    if (next) return this.send(next)
    for (const fn of this.fns) {
      try { fn(new Map(targets), m.seq) } catch (e) { console.error(e) }
    }
  }

  private failed(err: unknown): void {
    this.busy = false
    const next = this.pending
    this.pending = null
    for (const fn of this.errFns) {
      try { fn(err) } catch (e) { console.error(e) }
    }
    if (next) this.send(next)
  }
}
