import { describe, it, expect, vi } from 'vitest'
import { LayoutClient, type Transport } from '../../src/renderer/layout/client'
import { respond, type WorkerRequest, type WorkerResponse } from '../../src/renderer/layout/worker'
import type { LayoutInput, LNode, Target } from '../../src/renderer/layout/solve'

/** a worker stand-in: messages cross a structured clone (as postMessage does), and are answered only on flush() */
function fakeWorker() {
  const queue: WorkerRequest[] = []
  const handled: WorkerRequest[] = []
  let listener: (m: WorkerResponse) => void = () => {}
  let errListener: (e: unknown) => void = () => {}
  const transport: Transport = {
    post: (m) => void queue.push(structuredClone(m)),
    listen: (fn, onError) => {
      listener = fn
      if (onError) errListener = onError
    }
  }
  return {
    transport,
    handled,
    /** the next request dies in the worker: onerror fires and no response comes */
    crash(): void {
      handled.push(queue.shift()!)
      errListener(new Error('worker died'))
    },
    /** run the oldest queued request in-process and deliver its response; false when idle */
    flush(): boolean {
      const m = queue.shift()
      if (!m) return false
      handled.push(m)
      listener(structuredClone(respond(m)))
      return true
    }
  }
}

function board(w: number, ideas = 8): LayoutInput {
  const nodes: LNode[] = [
    { id: 'P', type: 'P', vis: true, w: 300, h: 120, x: 700, y: 120 },
    { id: 'q1', type: 'q', parent: 'P', vis: true, w: 260, h: 90 }
  ]
  for (let i = 0; i < ideas; i++) nodes.push({ id: `i${i}`, type: 'i', parent: 'q1', vis: true, w: 200, h: 80 })
  return { nodes, viewport: { w, h: 900, margin: w > 760 ? 310 : 0 } }
}

const rowsOf = (t: Map<string, Target>) => new Set([...t].filter(([id]) => id.startsWith('i')).map(([, p]) => Math.round(p.y / 20))).size

describe('LayoutClient', () => {
  it('5 rapid requests cause exactly 2 solves: the first and the last', () => {
    const w = fakeWorker()
    const c = new LayoutClient(w.transport)
    const got: number[] = []
    c.onResult((_t, seq) => got.push(seq))
    for (let i = 0; i < 5; i++) c.request(board(1440, 3 + i))
    while (w.flush());
    expect(w.handled.length).toBe(2)
    expect(w.handled[0].input.nodes.length).toBe(2 + 3)
    expect(w.handled[1].input.nodes.length).toBe(2 + 7)
    expect(got).toEqual([5]) // the in-flight one was superseded: not emitted
  })

  it('a result superseded while in flight is kept as prev but not emitted', () => {
    const w = fakeWorker()
    const c = new LayoutClient(w.transport)
    const got: [number, Map<string, Target>][] = []
    c.onResult((t, seq) => got.push([seq, t]))
    c.request(board(1440, 3)) // A starts
    c.request(board(1440, 4)) // B
    c.request(board(1440, 5)) // C
    w.flush() // A completes: not emitted
    expect(got.length).toBe(0)
    w.flush() // C runs
    expect(w.handled[1].input.nodes.length).toBe(2 + 5)
    expect(w.handled[1].prev.length).toBe(2 + 3) // A's result, verbatim
    expect(got.map(([s]) => s)).toEqual([3])
    expect(got[0][1].has('i4')).toBe(true)
  })

  it('a listener cannot corrupt prev, and a throwing listener does not skip the rest', () => {
    const w = fakeWorker()
    const c = new LayoutClient(w.transport)
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    let second = 0
    c.onResult((t) => {
      t.clear()
      throw new Error('boom')
    })
    c.onResult(() => second++)
    c.request(board(1440))
    w.flush()
    c.request(board(1440))
    expect(w.handled.length).toBe(1)
    w.flush()
    expect(w.handled[1].prev.length).toBe(2 + 8)
    expect(second).toBe(2)
    quiet.mockRestore()
  })

  it('dispose stops results', () => {
    const w = fakeWorker()
    const c = new LayoutClient(w.transport)
    let n = 0
    c.onResult(() => n++)
    c.request(board(1440))
    c.dispose()
    w.flush()
    expect(n).toBe(0)
  })

  it('a worker failure clears in-flight, reports, keeps prev and dispatches the pending request', () => {
    const w = fakeWorker()
    const c = new LayoutClient(w.transport)
    const errs: unknown[] = []
    const got: number[] = []
    c.onError((e) => errs.push(e))
    c.onResult((_t, seq) => got.push(seq))
    c.request(board(1440, 3))
    w.flush() // good result, seq 1
    c.request(board(1440, 4)) // dies
    c.request(board(1440, 5)) // pending
    w.crash()
    expect(errs.length).toBe(1)
    w.flush()
    expect(got).toEqual([1, 3])
    expect(w.handled[2].prev.length).toBe(2 + 3) // the last good result
    c.request(board(1440, 6)) // alive again
    w.flush()
    expect(got).toEqual([1, 3, 4])
  })

  it('a throwing solve comes back as an error and is reported', () => {
    const res = respond({ seq: 7, input: {} as LayoutInput, prev: [] })
    expect(res.seq).toBe(7)
    expect(res.error).toBeTruthy()
    const w = fakeWorker()
    const c = new LayoutClient(w.transport)
    const errs: unknown[] = []
    const got: number[] = []
    c.onError((e) => errs.push(e))
    c.onResult((_t, seq) => got.push(seq))
    c.request({} as LayoutInput) // solve throws in the worker
    c.request(board(1440))
    w.flush()
    expect(errs.length).toBe(1)
    w.flush()
    expect(got).toEqual([2])
  })

  it('seq is monotonic across rounds', () => {
    const w = fakeWorker()
    const c = new LayoutClient(w.transport)
    const got: number[] = []
    c.onResult((_t, seq) => got.push(seq))
    for (let r = 0; r < 3; r++) {
      c.request(board(1440))
      c.request(board(1440))
      while (w.flush());
    }
    expect(got.length).toBe(3)
    for (let i = 1; i < got.length; i++) expect(got[i]).toBeGreaterThan(got[i - 1])
  })

  it('passes the previous result back verbatim (key and off included), through the clone', () => {
    const w = fakeWorker()
    const c = new LayoutClient(w.transport)
    let last: Map<string, Target> | undefined
    c.onResult((t) => (last = t))
    c.request(board(1440))
    w.flush()
    const first = last!
    expect(first.get('i0')!.key).toBeTruthy()
    c.request(board(1440))
    expect(w.handled.length).toBe(1)
    w.flush()
    expect(w.handled[1].prev).toEqual([...first])
    expect(last).toEqual(first) // a still board stays still
  })

  it('a resize is just another request and re-flows the rows', () => {
    const w = fakeWorker()
    const c = new LayoutClient(w.transport)
    let last!: Map<string, Target>
    c.onResult((t) => (last = t))
    c.request(board(1440))
    w.flush()
    const wide = rowsOf(last)
    c.request(board(900))
    w.flush()
    expect(rowsOf(last)).toBeGreaterThan(wide)
  })

  it('sends P position with both x and y and keeps it', () => {
    const w = fakeWorker()
    const c = new LayoutClient(w.transport)
    let last!: Map<string, Target>
    c.onResult((t) => (last = t))
    c.request(board(1440))
    w.flush()
    expect(w.handled[0].input.nodes[0]).toMatchObject({ x: 700, y: 120 })
    expect(last.get('P')).toMatchObject({ x: 700, y: 120 })
  })

  it('counts requests, solves sent and answered, and keeps the last solve time the worker reports', () => {
    const w = fakeWorker()
    const c = new LayoutClient(w.transport)
    expect(c.transport).toBe('custom')
    for (let i = 0; i < 3; i++) c.request(board(1440, 3 + i))
    while (w.flush());
    expect(c.stats).toMatchObject({ requests: 3, sent: 2, answered: 2 })
    expect(c.stats.lastMs).toBeGreaterThan(0)
  })
})
