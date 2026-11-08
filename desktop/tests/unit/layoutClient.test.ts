import { describe, it, expect } from 'vitest'
import { LayoutClient, type Transport } from '../../src/renderer/layout/client'
import { handle, type WorkerRequest, type WorkerResponse } from '../../src/renderer/layout/worker'
import type { LayoutInput, LNode, Target } from '../../src/renderer/layout/solve'

/** a worker stand-in: messages cross a structured clone (as postMessage does), and are answered only on flush() */
function fakeWorker() {
  const queue: WorkerRequest[] = []
  const handled: WorkerRequest[] = []
  let listener: (m: WorkerResponse) => void = () => {}
  const transport: Transport = {
    post: (m) => void queue.push(structuredClone(m)),
    listen: (fn) => void (listener = fn)
  }
  return {
    transport,
    handled,
    /** run the oldest queued request in-process and deliver its response; false when idle */
    flush(): boolean {
      const m = queue.shift()
      if (!m) return false
      handled.push(m)
      listener(structuredClone(handle(m)))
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
    expect(got).toEqual([1, 5])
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
    expect(got.length).toBe(6)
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
})
