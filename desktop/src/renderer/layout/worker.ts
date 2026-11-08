/**
 * The layout worker body: a thin, stateless wrapper over `solve`. Maps cross the postMessage boundary as arrays of
 * entries; the client owns `prev` and sends it with every request. `handle` is importable so tests can run the real
 * solve in-process behind a fake worker.
 */
import { solve, type LayoutInput, type Prev, type Target } from './solve'

export interface WorkerRequest {
  seq: number
  input: LayoutInput
  prev: [string, Prev][]
}
export interface WorkerResponse {
  seq: number
  targets: [string, Target][]
  /** set when solve threw; targets is then empty */
  error?: string
  /** how long the solve took (ms, measured where it ran) */
  ms?: number
}

export function handle(req: WorkerRequest): WorkerResponse {
  const t0 = performance.now()
  const targets = [...solve(req.input, new Map(req.prev))]
  return { seq: req.seq, targets, ms: performance.now() - t0 }
}

/** `handle`, but a throwing solve comes back as an error response instead of silence */
export function respond(req: WorkerRequest): WorkerResponse {
  try {
    return handle(req)
  } catch (e) {
    return { seq: req?.seq, targets: [], error: e instanceof Error ? e.message : String(e) }
  }
}

// Only inside a real dedicated worker (not Node/tests, not the window).
declare const WorkerGlobalScope: unknown
if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof (WorkerGlobalScope as typeof Object)) {
  ;(self as unknown as { onmessage: (e: MessageEvent<WorkerRequest>) => void }).onmessage = (e) => {
    ;(self as unknown as { postMessage(m: WorkerResponse): void }).postMessage(respond(e.data))
  }
}
