import { describe, it, expect } from 'vitest'
import { BoardSession } from '../../src/renderer/model/session'
import { playOps, Gate, replayOps } from '../../src/renderer/replay/player'
import { derive } from '../../src/shared/derive'
import type { FlutterStoreApi } from '../../src/shared/api'
import type { Op } from '../../src/shared/types'
import twoSum from '../../resources/demos/two-sum.json'

const store = {
  openBoard: async () => ({ ops: [], snapshot: null, title: '' }), renameBoard: async () => {}, appendOps: async () => {}, setFlags: async () => {}
} as unknown as FlutterStoreApi

const ops: Op[] = [
  { t: 0, op: 'phase', p: 'gathering' },
  { t: 0, op: 'problem', text: 'Find two numbers.' },
  { t: 100, op: 'question', id: 'q1', parent: 'P', text: 'What is a pair?' },
  { t: 9000, op: 'idea', id: 'a1', on: 'q1', kind: 'example', text: '2 + 7' },
  { t: 9100, op: 'run', id: 'a1' },
  { t: 9200, op: 'rel', a: 'a1', b: 'q1', t2: 'serves' },
  { t: 9300, op: 'run', id: 'zz' },
  { t: 9400, op: 'out', id: 'a1', out: '9' },
  { t: 9500, op: 'sig', id: 'a1', ch: '*' }
]

function harness() {
  const log: string[] = []
  const waits: number[] = []
  const typed: Array<[string, string]> = []
  return { log, waits, typed }
}

describe('replayOps', () => {
  it('drops sig * and a run with no later out for its card', () => {
    const r = replayOps(ops).map((o) => o.op + (('id' in o && o.id) || ''))
    expect(r).toEqual(['phase', 'problem', 'questionq1', 'ideaa1', 'runa1', 'rel', 'outa1'])
  })
})

describe('playOps', () => {
  it('types problem/question/idea first, applies the rest directly, one step per typed op, delay clamp(dt,500,3500)/speed', async () => {
    const s = new BoardSession(store)
    await s.open('b')
    const h = harness()
    const targets: string[] = []
    await playOps(s, ops, {
      speed: 10,
      signal: new AbortController().signal,
      onTarget: (t) => targets.push(t),
      type: async (text, kind) => { h.typed.push([text, kind]) },
      clear: () => { h.log.push('clear') },
      sleep: async (ms) => { h.waits.push(ms) }
    })
    expect(h.typed).toEqual([['Find two numbers.', 'problem'], ['What is a pair?', 'question'], ['2 + 7', 'example']])
    expect(targets).toEqual(['P', 'P', 'q1', 'q1']) // typing on P, on P, then the new question is the target, typing the idea on it
    // before each op: phase 0 -> 500/10, problem 0 -> 50, question 100 -> 50, idea 8900 -> 350, run 100 -> 50, rel 100 -> 50, out 200 -> 50
    expect(h.waits).toEqual([50, 50, 50, 350, 50, 50, 50])
    expect(s.state.nodes.get('a1')?.out).toBe('9')
    // steps: [phase] (opening), [problem], [question], [idea, run, rel, out]
    s.undo()
    expect(s.state.nodes.has('a1')).toBe(false)
    expect(s.state.nodes.has('q1')).toBe(true)
    s.undo(); s.undo()
    expect(s.state.nodes.has('P')).toBe(false)
  })

  it('stops with an AbortError when the signal aborts', async () => {
    const s = new BoardSession(store)
    await s.open('b')
    const ac = new AbortController()
    let n = 0
    const p = playOps(s, ops, {
      speed: 1, signal: ac.signal, type: async () => {}, clear: () => {},
      sleep: async () => { if (++n === 3) ac.abort() }
    })
    await expect(p).rejects.toMatchObject({ name: 'AbortError' })
    expect(s.state.nodes.has('q1')).toBe(false)
  })

  it('holds while the gate is paused and goes on when it opens', async () => {
    const s = new BoardSession(store)
    await s.open('b')
    const gate = new Gate()
    gate.paused = true
    let done = false
    const p = playOps(s, ops, { speed: 1000, signal: new AbortController().signal, gate, type: async () => {}, clear: () => {} }).then(() => { done = true })
    await new Promise((r) => setTimeout(r, 150))
    expect(s.state.nodes.size).toBe(0)
    expect(done).toBe(false)
    gate.paused = false
    await p
    expect(s.state.nodes.get('a1')?.out).toBe('9')
  })

  it('plays the bundled Two Sum recording to the same board as deriving it', async () => {
    const s = new BoardSession(store)
    await s.open('b')
    const rec = twoSum.ops as unknown as Op[]
    await playOps(s, rec, { speed: 1e6, signal: new AbortController().signal, type: async () => {}, clear: () => {}, sleep: async () => {} })
    const want = derive(replayOps(rec))
    const vis = (st: ReturnType<typeof derive>) => [...st.nodes.values()].filter((n) => n.vis).map((n) => n.id).sort()
    expect(vis(s.state)).toEqual(vis(want))
    // P, 5 questions, 13 ideas and the example's picture card (closed questions fold theirs)
    expect(want.nodes.size).toBe(20)
    expect(s.state.nodes.size).toBe(20)
  })
})

describe('ops placed together', () => {
  it('a rel / strike right after a typed op apply in the same frame, with no wait; agent ops keep their pacing', async () => {
    const s = new BoardSession(store)
    await s.open('b')
    const waits: number[] = []
    const seen: number[] = []
    s.onChange(() => seen.push(s.state.nodes.size))
    const o: Op[] = [
      { t: 0, op: 'problem', text: 'p' },
      { t: 3000, op: 'question', id: 'q1', parent: 'P', text: 'q?' },
      { t: 6000, op: 'idea', id: 'c1', on: 'q1', kind: 'counter', text: 'no' },
      { t: 6100, op: 'rel', a: 'c1', b: 'P', t2: 'refutes' },
      { t: 6200, op: 'strike', id: 'c1' },
      { t: 6300, op: 'close', id: 'q1', claim: 'c' },
      { t: 6400, op: 'think', at: 'q1', text: 'hm' },
      { t: 9400, op: 'sig', id: 'q1', ch: '?' }
    ]
    await playOps(s, o, { speed: 1, signal: new AbortController().signal, type: async () => {}, clear: () => {}, sleep: async (ms) => { waits.push(ms) } })
    // waits: problem, question, idea, [rel strike together], close (100 -> 500), think (500), sig (3000): paced
    expect(waits).toEqual([500, 3000, 3000, 500, 500, 3000])
    await new Promise((r) => setTimeout(r, 0))
    // the typed op and its rel / strike / close reached the listeners as one burst
    expect(seen.length).toBe(6) // problem, question, idea+rel+strike, close, think, sig
    expect(s.state.nodes.get('c1')?.struck).toBe(true)
  })
})

describe('replay ownership', () => {
  it('a run that was cut short cannot clear a newer run\'s playing flag', async () => {
    const s = new BoardSession(store)
    await s.open('b')
    const a = new AbortController()
    const never = () => new Promise<void>(() => {})
    const first = playOps(s, ops, { speed: 1, signal: a.signal, type: async () => {}, clear: () => {}, sleep: (_ms, sig) => new Promise((_r, rej) => sig?.addEventListener('abort', () => rej(new DOMException('x', 'AbortError')))) })
    a.abort()
    s.openEphemeral()
    const b = new AbortController()
    const second = playOps(s, ops, { speed: 1, signal: b.signal, type: async () => {}, clear: () => {}, sleep: never })
    await expect(first).rejects.toMatchObject({ name: 'AbortError' })
    expect(s.playing).toBe(true) // the first run's finally ran after the second began
    b.abort()
    void second.catch(() => {})
  })
  it('each unsaved demo board gets a new id, so the stage forgets the last one', async () => {
    const s = new BoardSession(store)
    s.openEphemeral()
    const one = s.boardId
    s.openEphemeral()
    expect(s.boardId).not.toBe(one)
    expect(s.ephemeral).toBe(true)
  })
})

describe('BoardSession.openEphemeral', () => {
  it('opens an unsaved board: nothing goes to the store', async () => {
    const calls: string[] = []
    const st = { openBoard: async () => ({ ops: [], snapshot: null, title: '' }), renameBoard: async () => {}, appendOps: async () => { calls.push('append') }, setFlags: async () => { calls.push('flags') } } as unknown as FlutterStoreApi
    const s = new BoardSession(st)
    s.openEphemeral()
    expect(s.ephemeral).toBe(true)
    s.beginStep()
    s.apply({ t: 0, op: 'problem', text: 'x' })
    s.undo()
    await s.flush()
    expect(calls).toEqual([])
    await s.open('b')
    expect(s.ephemeral).toBe(false)
  })
})

describe('a picture card in a recording (Plan 3 Task 2)', () => {
  it('is never typed: it joins the step of the line it came from, with its uses link', async () => {
    const s = new BoardSession(store)
    await s.open('pc')
    const typed: string[] = []
    const rec = twoSum.ops as unknown as Op[]
    await playOps(s, rec, { speed: 1e6, signal: new AbortController().signal, type: async (t) => { typed.push(t) }, clear: () => {}, sleep: async () => {} })
    expect(typed).not.toContain('Your example, drawn.')
    expect(s.state.links).toContainEqual({ a: 'v1', b: 'e1', t: 'uses' })
    // undoing the example takes its picture card with it
    let before = false
    while (s.state.nodes.has('e1')) { before = s.state.nodes.has('v1'); s.undo() }
    expect(before).toBe(true) // the picture card was there until the example's own step was undone
    expect(s.state.nodes.has('v1')).toBe(false)
  })
})
