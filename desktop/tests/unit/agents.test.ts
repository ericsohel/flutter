import { describe, it, expect, vi, afterEach } from 'vitest'
import { pictureCards, pictureOf } from '../../src/renderer/agents/visual'
import { Agents, CLOSE_MS, IDLE_MS, POLL_MS, SHAPE_MS, type NoteStream } from '../../src/renderer/agents/agents'
import { BoardSession } from '../../src/renderer/model/session'
import { place } from '../../src/renderer/pen/place'
import type { AskOpts, AskResult, BrainStatus, FlutterBrainApi, FlutterStoreApi, Role } from '../../src/shared/api'
import type { StoredOp } from '../../src/shared/types'

/** an in-memory store: every board starts empty */
function memStore(): FlutterStoreApi {
  return {
    openBoard: async () => ({ ops: [] as StoredOp[], snapshot: null, title: '' }),
    renameBoard: async () => {},
    createBoard: async (title: string, id?: string) => ({ id: id ?? 'x', title, created: 0, updated: 0 }),
    appendOps: async () => {},
    setFlags: async () => {}
  } as unknown as FlutterStoreApi
}

interface FakeCall { id: string; role: Role; prompt: string; opts: AskOpts; done: boolean; sent: number; resolve(r: AskResult): void }

/** a Brain the test answers by hand: `stream` sends deltas, `reply` sends the rest and resolves with the whole text.
 *  `scribe: 'auto'` (the coach's tests): the Scribe's asks are answered at once with a reply that changes nothing,
 *  and kept apart in `scribeCalls`, so `calls` holds the coach's; `'manual'`: they are in `calls`, answered by hand */
function fakeBrain(status: BrainStatus = { available: true }, scribe: 'auto' | 'manual' = 'auto', shape: 'auto' | 'manual' = 'auto', pics: 'auto' | 'manual' = 'auto') {
  const calls: FakeCall[] = []
  const scribeCalls: Array<{ id: string; prompt: string; opts: AskOpts }> = []
  /** the Shape agent's asks while `shape: 'auto'` (answered at once with a reply that changes nothing) */
  const shapeCalls: Array<{ id: string; prompt: string; opts: AskOpts }> = []
  /** the Visualizer's and the drawings' asks while `pics: 'auto'` (answered at once with {"skip":true}) */
  const picCalls: Array<{ id: string; role: Role; prompt: string; opts: AskOpts }> = []
  const cancels: Array<{ board: string; step?: number; id?: string }> = []
  const deltaFns = new Set<(id: string, d: string) => void>()
  const statusFns = new Set<(s: BrainStatus) => void>()
  let st = status
  let statusAsks = 0
  const api: FlutterBrainApi = {
    ask: (id, role, prompt, opts) =>
      new Promise<AskResult>((res) => {
        if (role === 'scribe' && scribe === 'auto') {
          scribeCalls.push({ id, prompt, opts })
          return res({ ok: true, text: '{}', ms: 1, cached: false })
        }
        if (role === 'shape' && shape === 'auto') {
          shapeCalls.push({ id, prompt, opts })
          return res({ ok: true, text: '{}', ms: 1, cached: false })
        }
        if ((role === 'visual' || role === 'draw') && pics === 'auto') {
          picCalls.push({ id, role, prompt, opts })
          return res({ ok: true, text: '{"skip":true}', ms: 1, cached: false })
        }
        const c: FakeCall = { id, role, prompt, opts, done: false, sent: 0, resolve: (r) => { if (!c.done) { c.done = true; res(r) } } }
        calls.push(c)
      }),
    onDelta: (fn) => { deltaFns.add(fn); return () => { deltaFns.delete(fn) } },
    cancel: (m) => {
      cancels.push(m)
      for (const c of calls) {
        if (c.done || c.opts.board !== m.board) continue
        if (m.id !== undefined ? c.id === m.id : m.step === undefined || c.opts.step >= m.step) c.resolve({ ok: false, code: 'cancelled' })
      }
    },
    status: async () => { statusAsks++; return st },
    onStatus: (fn) => { statusFns.add(fn); return () => { statusFns.delete(fn) } },
    models: async () => ({}) as Record<Role, string>,
    setModel: async () => {}
  }
  const b = {
    api,
    calls,
    scribeCalls,
    shapeCalls,
    picCalls,
    cancels,
    get statusAsks() { return statusAsks },
    running: () => calls.filter((c) => !c.done),
    /** send the text of `c`'s reply up to `upto` as deltas (5 characters at a time) */
    stream(c: FakeCall, text: string, upto = text.length) {
      for (; c.sent < upto; c.sent = Math.min(upto, c.sent + 5)) for (const fn of deltaFns) fn(c.id, text.slice(c.sent, Math.min(upto, c.sent + 5)))
    },
    reply(c: FakeCall, text: string) {
      b.stream(c, text)
      c.resolve({ ok: true, text, ms: 1, cached: false })
    },
    fail(c: FakeCall, code: 'unavailable' | 'timeout' | 'failed') { c.resolve({ ok: false, code }) },
    /** main's status changes without announcing it (the renderer has to ask) */
    set(s: BrainStatus) { st = s },
    announce(s: BrainStatus) { st = s; for (const fn of statusFns) fn(s) }
  }
  return b
}

const settle = async () => { for (let i = 0; i < 16; i++) await Promise.resolve() }
const EMPTY = '{"phase":null,"moves":[]}'
const note = (text: string, about = '', tone = 'plain') => JSON.stringify({ phase: null, moves: [{ do: 'note', about, text, tone }] })

/** a stored board with its problem already written, then the coordinator attached */
async function setup(status?: BrainStatus, onSelect?: (id: string) => void, scribe: 'auto' | 'manual' = 'auto', shape: 'auto' | 'manual' = 'auto', pics: 'auto' | 'manual' = 'auto') {
  const s = new BoardSession(memStore())
  await s.open('b1')
  place(s, 'Find two numbers in a list that add up to a target.', 'problem', 'P')
  const brain = fakeBrain(status, scribe, shape, pics)
  const agents = new Agents(s, brain.api, { onSelect })
  await settle()
  /** the Pen's commit: it tells the agents the line as typed, then places it */
  const write = async (text: string, kind: Parameters<typeof place>[2], on = 'P') => {
    agents.sent(text)
    const r = place(s, text, kind, on)
    await settle()
    return r
  }
  return { s, brain, agents, write }
}

afterEach(() => { vi.useRealTimers() })

describe('Agents: the coach on the person\'s steps', () => {
  it('a line runs the coach on its step, and the note lands on that step', async () => {
    const { s, brain, agents, write } = await setup()
    const r = await write('What exactly am I being asked for?', 'question')
    expect(brain.calls.map((c) => c.role)).toEqual(['coach'])
    const c = brain.calls[0]
    expect(c.opts).toEqual({ board: 'b1', step: s.currentStep(), stream: true })
    expect(c.prompt).toContain('Event: The learner just wrote #' + r.id)
    expect(agents.status).toEqual({ online: true, thinking: true })
    brain.reply(c, note('What would a tiny case tell you?', '#' + r.id))
    await settle()
    expect(agents.status).toEqual({ online: true, thinking: false })
    expect(s.state.notes.map((n) => [n.at, n.text])).toEqual([[r.id, 'What would a tiny case tell you?']])
    s.undo() // the note belongs to the line's step: it goes with it
    expect(s.state.notes).toEqual([])
    expect(s.state.nodes.has(r.id!)).toBe(false)
    agents.dispose()
  })

  it('the problem, a claim on the problem and a run raise problem, answered and ran', async () => {
    const s = new BoardSession(memStore())
    await s.open('b1')
    const brain = fakeBrain()
    const agents = new Agents(s, brain.api)
    await settle()
    place(s, 'Two sum.', 'problem', 'P')
    await settle()
    expect(brain.calls[0].prompt).toContain('Event: The learner just wrote the problem.')
    brain.reply(brain.calls[0], EMPTY)
    await settle()
    const a = place(s, 'claim: keep a table of the numbers seen', 'claim', 'P')
    await settle()
    expect(brain.calls[1].prompt).toContain('#' + a.id)
    expect(brain.calls[1].prompt).toMatch(/answer/)
    brain.reply(brain.calls[1], EMPTY)
    await settle()
    s.beginStep()
    s.apply({ t: 2, op: 'out', id: a.id!, out: 'ok' })
    await settle()
    expect(brain.calls[2].prompt).toMatch(new RegExp('ran #' + a.id))
    agents.dispose()
  })

  it('streams the note sentence by sentence before the reply ends, then re-anchors when the final about differs', async () => {
    const { s, brain, agents, write } = await setup()
    const seen: NoteStream[] = []
    agents.onNoteStream((n) => seen.push(n))
    const q = await write('What is the unknown here?', 'question')
    const c = brain.calls[0]
    // "about" comes after "text": the stream assumes the event's card, the final reply names the problem
    const text = '{"phase":null,"moves":[{"do":"note","text":"Good start. What would a tiny case tell you?","tone":"warmer","about":"#P"}]}'
    brain.stream(c, text, text.indexOf('What would') + 3)
    expect(seen).toEqual([{ id: c.id, step: c.opts.step, about: q.id, tone: null, sentences: ['Good start.'], done: false }])
    brain.reply(c, text)
    await settle()
    expect(seen.map((n) => n.sentences.length)).toEqual([1, 2, 2])
    expect(seen[2]).toMatchObject({ about: 'P', tone: 'warmer', done: true, reanchored: true })
    // the final think op lands through the session, once, with the whole note
    expect(s.state.notes.map((n) => [n.at, n.text])).toEqual([['P', 'Good start. What would a tiny case tell you?']])
    agents.dispose()
  })

  it('undo while the coach runs cancels it and no ops land', async () => {
    const { s, brain, agents, write } = await setup()
    const seen: NoteStream[] = []
    agents.onNoteStream((n) => seen.push(n))
    await write('What exactly am I being asked for?', 'question')
    const c = brain.calls[0]
    const text = note('Good start. What would a tiny case tell you?')
    brain.stream(c, text, text.indexOf('What would'))
    const step = c.opts.step
    s.undo()
    expect(brain.cancels).toEqual([{ board: 'b1', step }])
    expect(c.done).toBe(true) // the fake resolved it 'cancelled', as main does
    brain.reply(c, text) // too late
    await settle()
    expect(s.state.notes).toEqual([])
    expect(seen[seen.length - 1]).toMatchObject({ done: true, dropped: true })
    s.redo()
    await settle()
    expect(s.state.notes).toEqual([])
    expect(brain.calls).toHaveLength(1) // a redo asks nothing
    agents.dispose()
  })

  it('a reply for a step undone and redone is dropped', async () => {
    const { s, brain, agents, write } = await setup()
    await write('What exactly am I being asked for?', 'question')
    const c = brain.calls[0]
    // main has not seen the cancel yet: the reply arrives after the undo and the redo
    const late = vi.spyOn(brain.api, 'cancel').mockImplementation(() => {})
    s.undo()
    s.redo()
    expect(s.isLive(c.opts.step)).toBe(true)
    brain.reply(c, note('What would a tiny case tell you?'))
    await settle()
    expect(late).toHaveBeenCalledTimes(2)
    expect(s.state.notes).toEqual([])
    agents.dispose()
  })

  it('switching boards cancels and nothing lands on the new board', async () => {
    const { s, brain, agents, write } = await setup()
    await write('What exactly am I being asked for?', 'question')
    const c = brain.calls[0]
    const late = vi.spyOn(brain.api, 'cancel')
    s.openNew()
    expect(late).toHaveBeenCalledWith({ board: 'b1' })
    late.mockImplementation(() => {})
    place(s, 'A new problem.', 'problem', 'P')
    await settle()
    brain.reply(c, note('What would a tiny case tell you?'))
    await settle()
    expect(s.state.notes).toEqual([])
    // the new board's own problem asks the coach afresh, on the new board
    expect(brain.calls[1].opts.board).toBe(s.boardId)
    agents.dispose()
  })

  it('a reply that is not JSON, or a failed call, falls back to the habits', async () => {
    const { s, brain, agents, write } = await setup()
    const e = await write('nums = [2, 7, 11, 15]', 'example')
    brain.reply(brain.calls[0], 'Sorry, I cannot help with that.')
    await settle()
    expect(s.state.notes.map((n) => [n.at, n.text])).toEqual([[e.id, 'A concrete case. What do you notice in it?']])
    const q = await write('What are we asked for?', 'question')
    brain.fail(brain.calls[1], 'timeout')
    await settle()
    expect(s.state.notes.map((n) => n.at)).toEqual([e.id, q.id])
    expect(agents.status.online).toBe(true) // a timeout is not "offline"
    agents.dispose()
  })
})

describe('Agents: the Scribe and the coach, together', () => {
  /** a board with an open question the next line can be placed on */
  async function withQuestion() {
    const t = await setup(undefined, undefined, 'manual')
    const q = await t.write('What if the list is sorted?', 'question')
    t.brain.reply(t.brain.calls[0], '{}') // its Scribe: nothing to change
    await settle()
    t.brain.reply(t.brain.calls[1], EMPTY) // its coach
    await settle()
    return { ...t, q: q.id! }
  }
  const scribed = (on: string, text = 'Walk from both ends.') =>
    JSON.stringify({ text, kind: 'attempt', on: '#' + on, links: [], why: 'about the sorted list' })

  it('a line starts the Scribe and the coach together: the coach does not wait for the Scribe', async () => {
    const { s, brain, agents, write, q } = await withQuestion()
    const marks: string[][] = []
    agents.onTidying((ids) => marks.push([...ids]))
    const seen: NoteStream[] = []
    agents.onNoteStream((n) => seen.push(n))
    const e = await write('walk  from both ends', 'observation')
    const step = s.currentStep()
    // both asked at once, the Scribe first (main's queue runs it ahead of the coach)
    expect(brain.calls.slice(2).map((c) => c.role)).toEqual(['scribe', 'coach'])
    const [c, k] = [brain.calls[2], brain.calls[3]]
    expect(c.opts).toEqual({ board: 'b1', step })
    expect(c.prompt).toContain('The line, exactly as sent: "walk  from both ends"') // as typed, not the Pen's tidy
    expect(c.prompt).toContain('They sent it while on #P. The page guessed kind: observation.')
    expect(agents.tidying).toEqual(new Set([e.id]))
    // the coach reads the line as the Pen placed it
    expect(k.opts.step).toBe(step)
    expect(k.prompt).toContain('#' + e.id + ' observation on #P: Walk from both ends')
    // Flutter's first sentence streams while the Scribe still reads the line
    const note = JSON.stringify({ phase: null, moves: [{ do: 'note', about: '#' + e.id, text: 'Warmer. Which end moves when the sum is too big?', tone: 'warmer' }] })
    brain.stream(k, note, note.indexOf('Which'))
    await settle()
    expect(c.done).toBe(false)
    expect(seen.map((n) => [n.about, n.sentences, n.done])).toEqual([[e.id, ['Warmer.'], false]])
    // the Scribe's whole reply lands on the line's step and moves the card under the question
    brain.reply(c, scribed(q))
    await settle()
    const n = s.state.nodes.get(e.id!)!
    expect([n.text, n.kind, n.parent]).toEqual(['Walk from both ends.', 'attempt', q])
    expect(agents.tidying.size).toBe(0)
    expect(marks).toEqual([[e.id], []])
    expect(brain.calls.slice(4).map((x) => x.role)).toEqual([]) // no second coach call
    // the note ends on the same (moved) card; the stage's leader follows the card
    brain.reply(k, note)
    await settle()
    expect(seen.at(-1)).toMatchObject({ about: e.id, done: true })
    expect(s.state.notes.map((x) => [x.at, x.text])).toEqual([[e.id, 'Warmer. Which end moves when the sum is too big?']])
    s.undo() // the line's step takes the Scribe's ops and the note with it
    expect(s.state.nodes.has(e.id!)).toBe(false)
    expect(s.state.notes).toEqual([])
    expect(s.currentStep()).toBeLessThan(step)
    agents.dispose()
  })

  it('"put it back" before the Scribe replies: the reply lands but the card stays where the person put it', async () => {
    const { s, brain, agents, write, q } = await withQuestion()
    // the Pen's word overlap placed the line under the question (the person was on the problem)
    const e = await write('walk  from both ends of the sorted list', 'observation', q)
    const line = s.currentStep()
    const c = brain.calls[2]
    expect(c.role).toBe('scribe')
    expect(s.state.nodes.get(e.id!)!.parent).toBe(q)
    // the hint's "put it back" (Pen.tsx putBack): a step of the person's own
    s.beginStep()
    s.apply({ t: Date.now(), op: 'move', id: e.id!, to: 'P' })
    const back = s.currentStep()
    expect(back).toBeGreaterThan(line)
    // the Scribe, told "usually where they were", answers with the question the person just rejected
    brain.reply(c, scribed(q, 'Walk from both ends of the sorted list.'))
    await settle()
    const n = s.state.nodes.get(e.id!)!
    expect(n.parent).toBe('P') // the person's change wins
    expect([n.text, n.kind]).toEqual(['Walk from both ends of the sorted list.', 'attempt']) // the rest of the reply applies
    expect(agents.tidying.size).toBe(0)
    // undoing the put-back explains the position again: back under the Pen's question
    s.undo()
    expect(s.state.nodes.get(e.id!)!.parent).toBe(q)
    agents.dispose()
  })

  it('undo while the Scribe runs cancels it and no ops land', async () => {
    const { s, brain, agents, write, q } = await withQuestion()
    const e = await write('walk from both ends', 'observation')
    const c = brain.calls[2]
    const step = c.opts.step
    s.undo()
    expect(brain.cancels).toContainEqual({ board: 'b1', step })
    expect(c.done).toBe(true)
    expect(agents.tidying.size).toBe(0)
    s.redo()
    brain.reply(c, scribed(q)) // too late
    await settle()
    expect(s.state.nodes.get(e.id!)!.parent).toBe('P')
    expect(s.state.nodes.get(e.id!)!.text).toBe('Walk from both ends')
    // the coach, asked alongside it, is cancelled with it, and nobody is asked again
    expect(brain.calls.map((x) => [x.role, x.done]).slice(2)).toEqual([['scribe', true], ['coach', true]])
    expect(s.state.notes).toEqual([])
    agents.dispose()
  })

  it('a Scribe reply for a step undone and redone is dropped', async () => {
    const { s, brain, agents, write, q } = await withQuestion()
    const e = await write('walk from both ends', 'observation')
    const c = brain.calls[2]
    vi.spyOn(brain.api, 'cancel').mockImplementation(() => {}) // main has not seen the cancel yet
    s.undo()
    s.redo()
    expect(s.isLive(c.opts.step)).toBe(true)
    brain.reply(c, scribed(q))
    await settle()
    expect(s.state.nodes.get(e.id!)!.parent).toBe('P')
    expect(s.state.nodes.get(e.id!)!.kind).toBe('observation')
    // the coach asked alongside it is dropped the same way, and nobody is asked again
    brain.reply(brain.calls[3], JSON.stringify({ phase: null, moves: [{ do: 'note', about: '#' + e.id, text: 'Which end moves?', tone: 'plain' }] }))
    await settle()
    expect(s.state.notes).toEqual([])
    expect(brain.calls).toHaveLength(4)
    expect(agents.tidying.size).toBe(0)
    agents.dispose()
  })

  it('switching boards while the Scribe runs: nothing lands, no coach on the new board', async () => {
    const { s, brain, agents, write, q } = await withQuestion()
    await write('walk from both ends', 'observation')
    const c = brain.calls[2]
    const cancel = vi.spyOn(brain.api, 'cancel').mockImplementation(() => {})
    s.openNew()
    expect(cancel).toHaveBeenCalledWith({ board: 'b1' })
    expect(agents.tidying.size).toBe(0)
    // the new board's first line has the same id as the old board's: the old reply does not take its mark
    const open = () => brain.calls.filter((x) => !x.done && x !== c)
    place(s, 'Two sum again.', 'problem', 'P')
    await settle()
    brain.reply(open()[0], EMPTY)
    await settle()
    place(s, 'Is the list sorted?', 'question', 'P')
    await settle()
    brain.reply(open()[0], '{}')
    await settle()
    brain.reply(open()[0], EMPTY)
    await settle()
    const fresh = place(s, 'walk from both ends', 'observation', 'P')
    await settle()
    expect(fresh.id).toBe('u2') // the old board's line was u2 too
    expect(agents.tidying).toEqual(new Set([fresh.id]))
    brain.reply(c, scribed(q))
    await settle()
    expect(agents.tidying).toEqual(new Set([fresh.id]))
    agents.dispose()
  })

  it('the tidying mark shows and clears: on a reply, a reply of the wrong shape, a timeout', async () => {
    const { s, brain, agents, write } = await withQuestion()
    const marks: string[][] = []
    agents.onTidying((ids) => marks.push([...ids]))
    const a = await write('nums = [2, 7, 11, 15]', 'example')
    expect(agents.tidying).toEqual(new Set([a.id]))
    brain.reply(brain.calls[2], '{"skip":true}') // the wrong shape: nothing changes, the coach still speaks
    await settle()
    expect(agents.tidying.size).toBe(0)
    expect(s.state.nodes.get(a.id!)!.text).toBe('nums = [2, 7, 11, 15]')
    expect(brain.calls[3].role).toBe('coach')
    brain.reply(brain.calls[3], EMPTY)
    await settle()
    const b = await write('nums = [3, 3]', 'example')
    expect(agents.tidying).toEqual(new Set([b.id]))
    brain.fail(brain.calls[4], 'timeout')
    await settle()
    expect(agents.tidying.size).toBe(0)
    expect(brain.calls[5].role).toBe('coach') // after a timeout too
    expect(marks).toEqual([[a.id], [], [b.id], []])
    agents.dispose()
  })

  it('unavailable brain → no tidying mark stays, and the habits answer', async () => {
    // offline from the start: the Scribe is never asked, no mark is shown
    const off = await setup({ available: false }, undefined, 'manual')
    const marks: number[] = []
    off.agents.onTidying((ids) => marks.push(ids.size))
    const e = await off.write('nums = [2, 7, 11, 15]', 'example')
    expect(off.brain.calls).toHaveLength(0)
    expect(marks).toEqual([])
    expect(off.s.state.notes.map((n) => n.at)).toEqual([e.id])
    off.agents.dispose()
    // the Scribe's ask answers unavailable: the mark clears, Flutter goes offline and the habit answers at once
    const { s, brain, agents, write } = await setup(undefined, undefined, 'manual')
    const f = await write('nums = [2, 7, 11, 15]', 'example')
    expect(agents.tidying.size).toBe(1)
    expect(brain.calls.map((x) => x.role)).toEqual(['scribe', 'coach']) // asked together
    brain.fail(brain.calls[0], 'unavailable')
    await settle()
    expect(agents.tidying.size).toBe(0)
    expect(agents.status.online).toBe(false)
    brain.fail(brain.calls[1], 'unavailable') // main answers the coach's ask the same way
    await settle()
    expect(brain.calls).toHaveLength(2)
    expect(s.state.notes.map((n) => [n.at, n.text])).toEqual([[f.id, 'A concrete case. What do you notice in it?']])
    agents.dispose()
  })

  it('no Scribe for code, a diagram or the problem: the coach is asked at once', async () => {
    const { brain, agents, write } = await setup(undefined, undefined, 'manual')
    await write('def f(nums):\n    return nums', 'attempt')
    expect(brain.calls.map((c) => c.role)).toEqual(['coach'])
    brain.reply(brain.calls[0], EMPTY)
    await settle()
    await write('draw the list as boxes', 'diagram')
    expect(brain.calls.map((c) => c.role)).toEqual(['coach', 'coach'])
    agents.dispose()
  })

  it('an answer is tidied without its "claim:", then judged', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'manual')
    const a = await write('claim: keep a table of the  numbers seen', 'claim', 'P')
    const c = brain.calls[0]
    expect(c.role).toBe('scribe')
    expect(c.prompt).toContain('The line, exactly as sent: "keep a table of the  numbers seen"')
    expect(c.prompt).toContain('The page guessed kind: answer.')
    // an answer keeps its kind and its place
    brain.reply(c, JSON.stringify({ text: 'Keep a table of the numbers seen.', kind: 'conjecture', on: '#P', links: [] }))
    await settle()
    expect(s.state.nodes.get(a.id!)).toMatchObject({ kind: 'answer', text: 'Keep a table of the numbers seen.' })
    expect(brain.calls[1].prompt).toContain('as their answer to the whole problem')
    agents.dispose()
  })
})

describe('Agents: the Shape agent', () => {
  const shaped = (shape: string, order: string[] = [], against: string[] = []) => JSON.stringify({ shape, order, against, why: 'x' })
  /** an open question with two ideas under it, every reply settled; the Scribe changes nothing, the Shape agent is answered by hand */
  async function withIdeas() {
    vi.useFakeTimers()
    const t = await setup(undefined, undefined, 'auto', 'manual')
    const q = (await t.write('What if the list is sorted?', 'question')).id!
    t.brain.reply(t.brain.calls[0], EMPTY)
    await settle()
    const a = (await t.write('Walk from both ends.', 'attempt', q)).id!
    t.brain.reply(t.brain.calls[1], EMPTY)
    await settle()
    return { ...t, q, a }
  }
  const roles = (b: ReturnType<typeof fakeBrain>) => b.calls.map((c) => c.role)

  it('asks once, 1200 ms after the second idea\'s Scribe reply applied, on that line\'s step; the reply is taken back with it', async () => {
    const { s, brain, agents, write, q, a } = await withIdeas()
    await vi.advanceTimersByTimeAsync(SHAPE_MS * 2)
    expect(roles(brain)).toEqual(['coach', 'coach']) // one idea: not asked
    const b = (await write('Try pairs with a set.', 'attempt', q)).id!
    const step = s.currentStep()
    brain.calls.length = 0
    await vi.advanceTimersByTimeAsync(SHAPE_MS - 1)
    expect(roles(brain).filter((r) => r === 'shape')).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    const c = brain.calls.find((x) => x.role === 'shape')!
    expect(c.opts).toEqual({ board: 'b1', step })
    expect(c.prompt).toContain('#' + a + ' attempt')
    expect(c.prompt).toContain('#' + b + ' attempt')
    brain.reply(c, shaped('chain', [b, a, 'nope']))
    await settle()
    expect(s.state.nodes.get(q)).toMatchObject({ shape: 'chain', order: [b, a] })
    s.undo() // the shape belongs to the line's step
    expect(s.state.nodes.get(q)!.shape).toBeUndefined()
    await vi.advanceTimersByTimeAsync(SHAPE_MS * 3)
    expect(brain.calls.filter((x) => x.role === 'shape')).toHaveLength(1)
    agents.dispose()
  })

  it('a newer line restarts the wait: one ask for the question', async () => {
    const { brain, agents, write, q } = await withIdeas()
    await write('Try pairs with a set.', 'attempt', q)
    await vi.advanceTimersByTimeAsync(SHAPE_MS - 100)
    await write('Sort it first.', 'conjecture', q)
    await vi.advanceTimersByTimeAsync(SHAPE_MS - 100)
    expect(brain.calls.filter((x) => x.role === 'shape')).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(100)
    const asks = brain.calls.filter((x) => x.role === 'shape')
    expect(asks).toHaveLength(1)
    expect(asks[0].prompt.match(/^#\S+ (attempt|conjecture)/gm)).toHaveLength(3)
    agents.dispose()
  })

  it('waits for the last Scribe reply under the question, then asks once', async () => {
    vi.useFakeTimers()
    const { brain, agents, write, s } = await setup(undefined, undefined, 'manual', 'manual')
    const q = (await write('What if the list is sorted?', 'question')).id!
    brain.reply(brain.calls[0], '{}')
    await settle()
    brain.reply(brain.calls[1], EMPTY)
    await settle()
    await write('Walk from both ends.', 'attempt', q)
    await write('Try pairs with a set.', 'attempt', q)
    const scribes = brain.calls.filter((c) => c.role === 'scribe' && !c.done)
    expect(scribes).toHaveLength(2)
    brain.reply(scribes[0], '{}')
    await settle()
    await vi.advanceTimersByTimeAsync(SHAPE_MS * 3) // the second one is still tidying: not yet
    expect(brain.calls.filter((c) => c.role === 'shape')).toHaveLength(0)
    brain.reply(scribes[1], '{}')
    await settle()
    await vi.advanceTimersByTimeAsync(SHAPE_MS)
    expect(brain.calls.filter((c) => c.role === 'shape')).toHaveLength(1)
    expect(s.state.nodes.get(q)).toBeTruthy()
    agents.dispose()
  })

  it('a Scribe move asks about both questions', async () => {
    vi.useFakeTimers()
    const { brain, agents, write } = await setup(undefined, undefined, 'manual', 'manual')
    const q1 = (await write('What is asked?', 'question')).id!
    brain.reply(brain.calls[0], '{}')
    await settle()
    brain.reply(brain.calls[1], EMPTY)
    await settle()
    const q2 = (await write('How fast must it be?', 'question')).id!
    brain.reply(brain.calls[2], '{}')
    await settle()
    brain.reply(brain.calls[3], EMPTY)
    await settle()
    for (const [text, on] of [['Walk from both ends.', q1], ['Try pairs with a set.', q1], ['Sorting costs n log n.', q2], ['Hashing is linear.', q2]] as const) {
      await write(text, 'attempt', on)
      const sc = brain.calls.find((c) => c.role === 'scribe' && !c.done)!
      brain.reply(sc, '{}')
      await settle()
    }
    await vi.advanceTimersByTimeAsync(SHAPE_MS)
    brain.calls.filter((c) => c.role === 'shape').forEach((c) => brain.reply(c, shaped('fan')))
    await settle()
    brain.calls.length = 0
    // a new line under q1 that the Scribe moves to q2: q1 lost an idea (one left), q2 gained one
    await write('Count them as they come.', 'attempt', q1)
    const sc = brain.calls.find((c) => c.role === 'scribe' && !c.done)!
    brain.reply(sc, JSON.stringify({ text: 'Count them as they come.', kind: 'attempt', on: '#' + q2, links: [] }))
    await settle()
    await vi.advanceTimersByTimeAsync(SHAPE_MS)
    const asks = brain.calls.filter((c) => c.role === 'shape')
    // q1 lost the line (two ideas are left) and q2 gained it (three): both are asked, once each
    expect(asks.map((c) => /Question: "(.*)"/.exec(c.prompt)![1]).sort()).toEqual(['How fast must it be?', 'What is asked?'])
    agents.dispose()
  })

  it('a strike asks again', async () => {
    const { s, brain, agents, write, q, a } = await withIdeas()
    await write('Try pairs with a set.', 'attempt', q)
    await vi.advanceTimersByTimeAsync(SHAPE_MS)
    brain.reply(brain.calls.find((c) => c.role === 'shape')!, shaped('fan'))
    await settle()
    brain.calls.length = 0
    s.beginStep()
    s.apply({ t: 5, op: 'strike', id: a })
    await settle()
    await vi.advanceTimersByTimeAsync(SHAPE_MS)
    const c = brain.calls.find((x) => x.role === 'shape')!
    expect(c.prompt).toContain('#' + a + ' attempt (struck out)')
    brain.reply(c, shaped('split', [], [a]))
    await settle()
    expect(s.state.nodes.get(q)).toMatchObject({ shape: 'split', against: [a] })
    agents.dispose()
  })

  it('a newer ask about the same question cancels the older one, whose late answer never lands', async () => {
    const { s, brain, agents, write, q, a } = await withIdeas()
    await write('Try pairs with a set.', 'attempt', q)
    await vi.advanceTimersByTimeAsync(SHAPE_MS)
    const first = brain.calls.find((c) => c.role === 'shape')!
    const cancel = vi.spyOn(brain.api, 'cancel').mockImplementation(() => {}) // main is slow to stop it
    s.beginStep()
    s.apply({ t: 5, op: 'strike', id: a })
    await settle()
    await vi.advanceTimersByTimeAsync(SHAPE_MS)
    const second = brain.calls.filter((c) => c.role === 'shape')[1]
    expect(cancel).toHaveBeenCalledWith({ board: 'b1', id: first.id })
    brain.reply(second, shaped('split', [], [a]))
    brain.reply(first, shaped('stack')) // it still answers, after the newer one
    await settle()
    expect(s.state.nodes.get(q)).toMatchObject({ shape: 'split' })
    agents.dispose()
  })

  it('not asked for a closed question, one the person shaped, or offline', async () => {
    const { s, brain, agents, write, q } = await withIdeas()
    s.beginStep()
    s.apply({ t: 5, op: 'shape', q, shape: 'stack', mine: true })
    await write('Try pairs with a set.', 'attempt', q)
    await vi.advanceTimersByTimeAsync(SHAPE_MS * 2)
    expect(brain.calls.filter((c) => c.role === 'shape')).toHaveLength(0)
    agents.dispose()
    // closed
    const t2 = await setup(undefined, undefined, 'auto', 'manual')
    const q2 = (await t2.write('What if the list is sorted?', 'question')).id!
    await t2.write('Walk from both ends.', 'attempt', q2)
    await t2.write('Try pairs with a set.', 'attempt', q2)
    t2.s.beginStep()
    t2.s.apply({ t: 6, op: 'close', id: q2, claim: 'done' })
    await settle()
    t2.brain.calls.length = 0
    await vi.advanceTimersByTimeAsync(SHAPE_MS * 2)
    expect(t2.brain.calls.filter((c) => c.role === 'shape')).toHaveLength(0)
    t2.agents.dispose()
    // offline: the local shape only
    const t3 = await setup({ available: false }, undefined, 'auto', 'manual')
    const q3 = (await t3.write('What if the list is sorted?', 'question')).id!
    await t3.write('Walk from both ends.', 'attempt', q3)
    await t3.write('Try pairs with a set.', 'attempt', q3)
    await vi.advanceTimersByTimeAsync(SHAPE_MS * 2)
    expect(t3.brain.calls.filter((c) => c.role === 'shape')).toHaveLength(0)
    t3.agents.dispose()
  })

  it('undo before it fires, or while it runs, lands nothing; a board switch too', async () => {
    const { s, brain, agents, write, q } = await withIdeas()
    await write('Try pairs with a set.', 'attempt', q)
    s.undo()
    await vi.advanceTimersByTimeAsync(SHAPE_MS * 2)
    expect(brain.calls.filter((c) => c.role === 'shape')).toHaveLength(0)
    s.redo()
    await vi.advanceTimersByTimeAsync(0)
    await write('Sort it first.', 'conjecture', q)
    await vi.advanceTimersByTimeAsync(SHAPE_MS)
    const c = brain.calls.find((x) => x.role === 'shape')!
    const step = c.opts.step
    s.undo()
    expect(brain.cancels).toContainEqual({ board: 'b1', step })
    expect(c.done).toBe(true)
    brain.reply(c, shaped('stack')) // too late
    await settle()
    expect(s.state.nodes.get(q)!.shape).toBeUndefined()
    // a reply for a step undone and redone is dropped as well
    await write('Hash the numbers.', 'attempt', q)
    await vi.advanceTimersByTimeAsync(SHAPE_MS)
    const d = brain.calls.filter((x) => x.role === 'shape').pop()!
    vi.spyOn(brain.api, 'cancel').mockImplementation(() => {})
    s.undo()
    s.redo()
    brain.reply(d, shaped('stack'))
    await settle()
    expect(s.state.nodes.get(q)!.shape).toBeUndefined()
    agents.dispose()
  })

  it('a board switch drops the pending ask and the running one', async () => {
    const { s, brain, agents, write, q } = await withIdeas()
    await write('Try pairs with a set.', 'attempt', q)
    await s.open('b2')
    await vi.advanceTimersByTimeAsync(SHAPE_MS * 2)
    expect(brain.calls.filter((c) => c.role === 'shape')).toHaveLength(0)
    await s.open('b1')
    await write('Sort it first.', 'conjecture', q)
    agents.dispose()
  })

  it('an unavailable answer goes offline; a failed or garbled reply changes nothing', async () => {
    const { s, brain, agents, write, q } = await withIdeas()
    await write('Try pairs with a set.', 'attempt', q)
    await vi.advanceTimersByTimeAsync(SHAPE_MS)
    brain.reply(brain.calls.find((c) => c.role === 'shape')!, 'not json at all')
    await settle()
    expect(s.state.nodes.get(q)!.shape).toBeUndefined()
    expect(agents.status.online).toBe(true)
    await write('Sort it first.', 'conjecture', q)
    await vi.advanceTimersByTimeAsync(SHAPE_MS)
    brain.fail(brain.calls.filter((c) => c.role === 'shape')[1], 'unavailable')
    await settle()
    expect(agents.status.online).toBe(false)
    agents.dispose()
  })
})

describe('Agents: the Visualizer and drawings', () => {
  const IDEA = 'Every number has exactly one partner that makes the target'
  const FIG = JSON.stringify({ w: 200, h: 90, els: [{ t: 'rect', x: 10, y: 40, w: 30, h: 20 }, { t: 'text', x: 60, y: 20, s: 'partner' }, { t: 'text', x: 120, y: 80, s: 'is 42' }], caption: 'Each number and its partner.' })
  const pics = () => setup(undefined, undefined, 'manual', 'auto', 'manual')
  const roles = (b: ReturnType<typeof fakeBrain>) => b.calls.map((c) => c.role)
  /** the line's picture card's figure (Plan 3 Task 2: a picture is a ◫ diagram card linked to its line with `uses`) */
  const picOf = (s: BoardSession, id: string | undefined) => pictureOf(s.state, id!)?.fig
  const picIds = (s: BoardSession) => pictureCards(s.state).map((n) => s.state.links.find((l) => l.a === n.id && l.t === 'uses')!.b)

  it('a line runs the Scribe and the coach together, then the Visualizer: not awaited, only for ideas', async () => {
    const { s, brain, agents, write } = await pics()
    const e = await write(IDEA, 'observation')
    const step = s.currentStep()
    expect(roles(brain)).toEqual(['scribe', 'coach'])
    brain.reply(brain.calls[0], '{}')
    await settle()
    // the Visualizer once the Scribe's reply applied, on the line's step: it and the coach do not wait for each other
    expect(roles(brain)).toEqual(['scribe', 'coach', 'visual'])
    const v = brain.calls[2]
    expect(v.opts).toEqual({ board: 'b1', step })
    expect(v.prompt).toContain('You are the Visualizer')
    expect(v.prompt).toContain('The idea (observation): "' + IDEA + '"')
    // its picture lands on the line's step while the coach still runs; the off-board 42 is gone
    brain.reply(v, FIG)
    await settle()
    expect(brain.calls[1].done).toBe(false)
    const fig = picOf(s, e.id)!
    expect(fig.els.map((x) => x.t === 'text' ? x.s : x.t)).toEqual(['rect', 'partner'])
    // a new ◫ diagram card on the line's question, linked to it with uses, made on the line's step
    const card = pictureOf(s.state, e.id!)!
    expect(card).toMatchObject({ kind: 'diagram', parent: 'P', text: 'Each number and its partner.' })
    expect(s.state.liveFigs).toEqual({})
    brain.reply(brain.calls[1], EMPTY)
    await settle()
    s.undo() // the picture belongs to the line's step
    expect(s.state.nodes.has(card.id)).toBe(false)
    agents.dispose()
  })

  it('no Visualizer for a question, an answer, a short line, a counterexample or code (the taste rule: code already is a picture)', async () => {
    const { brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'auto')
    await write('What if the list is sorted?', 'question')
    await write('claim: keep a table of the numbers seen so far', 'claim')
    await write('two numbers', 'observation')
    await write('3 and 3 fails when the target is 6', 'counter')
    await write('print(1)', 'attempt')
    expect(brain.picCalls).toEqual([])
    await write('for x in nums:\n    if t - x in seen: print(x)', 'attempt') // code with two lines stays quiet too
    expect(brain.picCalls).toEqual([])
    await write(IDEA, 'observation')
    expect(brain.picCalls.map((c) => c.role)).toEqual(['visual'])
    agents.dispose()
  })

  it('a run raises the coach\'s ran event and no picture (code stays quiet)', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    const code = 'seen = set()\nfor x in [2, 7, 11]:\n    seen.add(x)\nprint(seen)'
    const a = await write(code, 'attempt')
    expect(roles(brain)).toEqual(['coach'])
    brain.reply(brain.calls[0], EMPTY)
    await settle()
    s.beginStep()
    s.apply({ t: 5, op: 'run', id: a.id! })
    s.apply({ t: 6, op: 'out', id: a.id!, out: '{2, 11, 7}' })
    await settle()
    expect(roles(brain)).toEqual(['coach', 'coach'])
    expect(brain.calls[1].prompt).toContain('ran #' + a.id)
    expect(brain.calls[1].prompt).toContain('{2, 11, 7}')
    agents.dispose()
  })

  it('one picture call at a time: a newer idea replaces the queued one, a drawing goes first and cuts a running picture short', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    const a = await write(IDEA, 'observation')
    await write('And its partner is the target minus the number itself', 'observation')
    const pic = () => brain.calls.filter((x) => x.role === 'visual' || x.role === 'draw')
    expect(pic().map((x) => x.role)).toEqual(['visual'])
    expect(pic()[0].prompt).toContain('The idea (observation): "' + IDEA + '"')
    brain.reply(pic()[0], FIG)
    await settle()
    expect(picOf(s, a.id)).toBeTruthy()
    // the second idea's picture runs; a third idea replaces nothing running, it queues
    expect(pic().map((x) => x.role)).toEqual(['visual', 'visual'])
    const c = await write('Then a table of the numbers seen so far finds the partner at once', 'observation')
    // the person asks for a drawing: the running Visualizer call is cancelled and the drawing starts at once
    const d = await write('draw the pairs as arcs', 'diagram')
    expect(brain.cancels).toContainEqual({ board: 'b1', id: pic()[1].id })
    expect(pic()[1].done).toBe(true)
    expect(pic().map((x) => x.role)).toEqual(['visual', 'visual', 'draw'])
    expect(pic()[2].prompt).toContain('Draw: "pairs as arcs".')
    expect(agents.drawing).toEqual(new Set([d.id]))
    brain.reply(pic()[2], FIG)
    await settle()
    expect(agents.drawing.size).toBe(0)
    expect(s.state.nodes.get(d.id!)!.fig!.caption).toBe('Each number and its partner.')
    // then the newest idea's picture (the one already queued; a diagram written since does not count)
    expect(pic().map((x) => x.role)).toEqual(['visual', 'visual', 'draw', 'visual'])
    expect(pic()[3].prompt).toContain('The idea (observation): "Then a table of the numbers seen so far finds the partner at once"')
    brain.reply(pic()[3], '{"skip":true}')
    await settle()
    expect(picIds(s)).toEqual([a.id])
    expect(c.id).toBeTruthy()
    agents.dispose()
  })

  it('a drawing cuts a running picture short; that idea is asked about again after the drawing, its late reply never lands', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    const a = await write(IDEA, 'observation')
    const pic = () => brain.calls.filter((x) => x.role === 'visual' || x.role === 'draw')
    const v = pic()[0]
    const d = await write('draw the pairs as arcs', 'diagram')
    expect(v.done).toBe(true)
    expect(pic().map((x) => x.role)).toEqual(['visual', 'draw'])
    v.done = false
    brain.reply(v, FIG) // the cancelled call's reply, late: dropped
    await settle()
    expect(picIds(s)).toEqual([])
    brain.reply(pic()[1], FIG)
    await settle()
    expect(s.state.nodes.get(d.id!)!.fig!.caption).toBe('Each number and its partner.')
    // the idea is asked about again, as it still leads
    expect(pic().map((x) => x.role)).toEqual(['visual', 'draw', 'visual'])
    expect(pic()[2].prompt).toContain('The idea (observation): "' + IDEA + '"')
    brain.reply(pic()[2], FIG)
    await settle()
    expect(picOf(s, a.id)).toBeTruthy()
    agents.dispose()
  })

  it('a "draw …" the board has its own figure for asks no one; a drawing runs alongside the coach, lands on the line\'s step; a failed one leaves its words', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    const marks: string[][] = []
    agents.onDrawing((ids) => marks.push([...ids]))
    const own = await write('draw [2, 7, 11]', 'diagram')
    expect(roles(brain)).toEqual(['coach']) // the Pen drew the array at once (render/figof.ts): Claude is not asked
    expect(s.state.nodes.get(own.id!)!.fig!.about).toBe('array 2 7 11')
    expect(marks).toEqual([])
    const d = await write('draw the pairs as arcs', 'diagram')
    const step = s.currentStep()
    expect(roles(brain)).toEqual(['coach', 'draw']) // its coach event waits behind the first one
    expect(brain.calls[1].opts).toEqual({ board: 'b1', step })
    brain.fail(brain.calls[1], 'timeout')
    await settle()
    expect(s.state.nodes.get(d.id!)!.fig).toBeUndefined()
    expect(marks).toEqual([[d.id], []])
    const e = await write('draw the triples as boxes', 'diagram')
    expect(roles(brain)).toEqual(['coach', 'draw', 'draw'])
    brain.reply(brain.calls[2], FIG)
    await settle()
    expect(s.state.nodes.get(e.id!)!.fig!.els).toHaveLength(2)
    s.undo() // the drawing joined the line's step
    expect(s.state.nodes.has(e.id!)).toBe(false)
    s.redo()
    expect(s.state.nodes.get(e.id!)!.fig!.caption).toBe('Each number and its partner.')
    agents.dispose()
  })

  it('undo, redo or a board switch while a picture runs: cancelled, nothing lands, no drawing… mark stays', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    const e = await write(IDEA, 'observation')
    const v = brain.calls.find((c) => c.role === 'visual')!
    s.undo()
    expect(brain.cancels).toContainEqual({ board: 'b1', step: v.opts.step })
    expect(v.done).toBe(true)
    s.redo()
    await settle()
    expect(picIds(s)).toEqual([])
    expect(s.state.nodes.has(e.id!)).toBe(true)
    // a drawing, then a board switch
    const d = await write('draw the pairs as arcs', 'diagram')
    const dc = brain.calls.find((c) => c.role === 'draw')!
    expect(agents.drawing).toEqual(new Set([d.id]))
    await s.open('b2')
    await settle()
    expect(dc.done).toBe(true)
    expect(agents.drawing.size).toBe(0)
    place(s, 'Two sum.', 'problem', 'P')
    await settle()
    expect(s.state.nodes.size).toBe(1)
    agents.dispose()
  })

  it('a counter written while an earlier idea\'s picture waits → the earlier idea is still drawn', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    const pic = () => brain.calls.filter((x) => x.role === 'visual')
    await write('draw the pairs as arcs', 'diagram') // a drawing runs: the idea's picture queues behind it
    const a = await write(IDEA, 'observation')
    const step = s.currentStep()
    await write('3 and 3 fails when the target is 6', 'counter') // cannot lead
    await write('ok then', 'observation') // a short line cannot lead either
    expect(pic()).toEqual([])
    brain.reply(brain.calls.find((c) => c.role === 'draw')!, '{"skip":true}')
    await settle()
    expect(pic()).toHaveLength(1)
    expect(pic()[0].prompt).toContain('The idea (observation): "' + IDEA + '"')
    expect(pic()[0].opts.step).toBe(step)
    brain.reply(pic()[0], FIG)
    await settle()
    expect(picIds(s)).toEqual([a.id])
    agents.dispose()
  })

  it('a newer leading idea replaces the queued one', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    const pic = () => brain.calls.filter((x) => x.role === 'visual')
    await write('draw the pairs as arcs', 'diagram')
    await write(IDEA, 'observation')
    const b = await write('And the partner is the target minus the number itself', 'observation')
    const step = s.currentStep()
    brain.reply(brain.calls.find((c) => c.role === 'draw')!, '{"skip":true}')
    await settle()
    expect(pic()).toHaveLength(1)
    expect(pic()[0].prompt).toContain('The idea (observation): "And the partner is the target minus the number itself"')
    expect(pic()[0].opts.step).toBe(step)
    brain.reply(pic()[0], FIG)
    await settle()
    expect(picIds(s)).toEqual([b.id])
    expect(pic()).toHaveLength(1) // the older idea's ask was replaced, not sent after
    agents.dispose()
  })

  it('the queued idea struck before its picture starts: the lead as it is then is drawn, unless already answered', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    const pic = () => brain.calls.filter((x) => x.role === 'visual')
    await write('draw the pairs as arcs', 'diagram') // a drawing runs: both pictures wait
    const a = await write(IDEA, 'observation')
    const b = await write('And the partner is the target minus the number itself', 'observation') // replaces a's job
    s.beginStep()
    s.apply({ t: Date.now(), op: 'strike', id: b.id! })
    await settle()
    brain.reply(brain.calls.find((c) => c.role === 'draw')!, '{"skip":true}')
    await settle()
    // the queued job asks about the lead now: the first idea (b is struck)
    expect(pic()).toHaveLength(1)
    expect(pic()[0].prompt).toContain('The idea (observation): "' + IDEA + '"')
    brain.reply(pic()[0], '{"skip":true}')
    await settle()
    agents.dispose()
  })

  it('an idea the Visualizer already answered (a skip too) is not asked again when it leads again', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    const pic = () => brain.calls.filter((x) => x.role === 'visual')
    await write(IDEA, 'observation') // its picture runs
    const b = await write('And the partner is the target minus the number itself', 'observation') // queued
    s.beginStep()
    s.apply({ t: Date.now(), op: 'strike', id: b.id! })
    await settle()
    brain.reply(pic()[0], '{"skip":true}')
    await settle()
    expect(pic()).toHaveLength(1) // the lead is the first idea again, and it was answered
    agents.dispose()
  })

  it('a queued picture whose step is undone is never asked, even after a redo', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    await write('draw the pairs as arcs', 'diagram') // its drawing runs
    await write('draw the triples as boxes', 'diagram') // queued behind it
    expect(agents.drawing.size).toBe(2)
    s.undo()
    expect(agents.drawing.size).toBe(1)
    s.redo()
    expect(brain.calls.filter((c) => c.role === 'draw')).toHaveLength(1)
    brain.reply(brain.calls.find((c) => c.role === 'draw')!, '{"skip":true}')
    await settle()
    expect(brain.calls.filter((c) => c.role === 'draw')).toHaveLength(1)
    // the same for an idea's picture queued behind a drawing
    await write('draw the pairs as arcs again', 'diagram')
    await write(IDEA, 'observation')
    s.undo()
    s.redo()
    brain.reply(brain.calls.filter((c) => c.role === 'draw')[1], '{"skip":true}')
    await settle()
    expect(brain.calls.filter((c) => c.role === 'visual')).toEqual([])
    agents.dispose()
  })

  it('a late reply after its step was undone and redone is dropped; a picture of a reworded idea is dropped', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    const e = await write(IDEA, 'observation')
    const v = brain.calls.find((c) => c.role === 'visual')!
    v.resolve({ ok: true, text: FIG, ms: 1, cached: false }) // answered, but not read yet
    s.undo()
    s.redo()
    await settle()
    expect(picIds(s)).toEqual([])
    // the idea was reworded while it was drawn (another agent's text op on its step): the picture is not of it
    const f = await write('A table of the numbers seen so far finds each partner', 'observation')
    const v2 = brain.calls.filter((c) => c.role === 'visual')[1]
    s.apply({ t: Date.now(), op: 'text', id: f.id!, text: 'A table of the numbers seen finds each partner at once' }, v2.opts.step)
    brain.reply(v2, FIG)
    await settle()
    expect(picIds(s)).toEqual([])
    expect(e.id).toBeTruthy()
    agents.dispose()
  })

  it('offline: no picture is asked for (the board\'s own figures still land); an unavailable answer goes offline', async () => {
    const off = await setup({ available: false, reason: 'logged out' }, undefined, 'auto', 'auto', 'auto')
    const offMarks: string[][] = []
    off.agents.onDrawing((ids) => offMarks.push([...ids]))
    await off.write(IDEA, 'observation')
    const own = await off.write('draw [2, 7, 11]', 'diagram')
    await off.write('draw the pairs as arcs', 'diagram')
    const ex = await off.write('nums = [3, 2, 4], target = 6 → [1, 2]', 'example')
    expect(off.brain.picCalls).toEqual([])
    expect(offMarks).toEqual([]) // no drawing… mark either
    expect(off.s.state.nodes.get(own.id!)!.fig).toBeTruthy()
    expect(picOf(off.s, ex.id)?.kind).toBe('example') // the board's own picture needs no one
    off.agents.dispose()
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    const d = await write('draw the pairs as arcs', 'diagram')
    brain.fail(brain.calls.find((c) => c.role === 'draw')!, 'unavailable')
    await settle()
    expect(agents.status.online).toBe(false)
    expect(agents.drawing.size).toBe(0)
    expect(s.state.nodes.get(d.id!)!.fig).toBeUndefined() // its words stay its caption
    agents.dispose()
  })

  it('taste sheet row 9: "draw [4,5,6,7,0,1,2] as heights" asks Claude; if Claude fails, or offline, the board\'s own array is the fallback', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    const d = await write('draw [4,5,6,7,0,1,2] as heights', 'diagram')
    expect(s.state.nodes.get(d.id!)!.fig).toBeUndefined()
    const draw = brain.calls.find((c) => c.role === 'draw')!
    expect(draw.prompt).toContain('Draw: "[4,5,6,7,0,1,2] as heights".')
    brain.fail(draw, 'timeout')
    await settle()
    expect(s.state.nodes.get(d.id!)!.fig).toMatchObject({ caption: '[4,5,6,7,0,1,2] as heights' })
    agents.dispose()
    const off = await setup({ available: false, reason: 'logged out' }, undefined, 'auto', 'auto', 'auto')
    const o = await off.write('draw [4,5,6,7,0,1,2] as heights', 'diagram')
    expect(off.brain.picCalls).toEqual([])
    expect(off.s.state.nodes.get(o.id!)!.fig!.els.filter((e) => e.t === 'rect')).toHaveLength(7)
    off.agents.dispose()
  })

  it('the board\'s own picture: a new card on the line\'s step at once; another kind is another card; the same kind redrawn updates in place on the new line\'s step, and undo gives the old one back', async () => {
    const { s, brain, agents, write } = await setup(undefined, undefined, 'auto', 'auto', 'manual')
    const ex = await write('nums = [3, 2, 4], target = 6 → [1, 2]', 'example')
    expect(brain.calls.filter((c) => c.role === 'visual')).toEqual([]) // no call
    const card = pictureOf(s.state, ex.id!)!
    expect(card.fig).toMatchObject({ kind: 'example', about: 'example array 3 2 4' })
    expect(s.subject).toMatchObject({ id: card.id, cause: 'agent' }) // a new picture card is the change's subject
    const n = await write('keep a table of every number seen so far', 'observation')
    expect(brain.calls.filter((c) => c.role === 'visual')).toEqual([])
    const memo = pictureOf(s.state, n.id!)!
    expect(memo.fig!.kind).toBe('memo') // another kind of picture: another card
    expect(s.state.nodes.get(card.id)!.fig!.kind).toBe('example')
    // the same array with another target: the example's picture is redrawn in place
    const step = s.currentStep()
    const ex2 = await write('nums = [3, 2, 4], target = 7 → [0, 2]', 'example')
    expect(pictureCards(s.state)).toHaveLength(2)
    expect(s.state.links).toContainEqual({ a: card.id, b: ex2.id, t: 'uses' })
    expect(s.subject).toMatchObject({ id: card.id, cause: 'redraw' }) // the update is a change to that card
    expect(s.currentStep()).toBeGreaterThan(step)
    const was = JSON.stringify(s.state.nodes.get(card.id)!.fig)
    s.undo()
    expect(JSON.stringify(s.state.nodes.get(card.id)!.fig)).not.toBe(was)
    expect(s.state.nodes.get(card.id)!.fig!.els.some((e) => e.t === 'path')).toBe(true) // the arc over [1, 2] again
    agents.dispose()
  })
})

describe('Agents: without Claude', () => {
  it('unavailable brain → habits note appears, no tidying mark stays', async () => {
    const { s, brain, agents, write } = await setup({ available: false, reason: 'not logged in' })
    expect(agents.status.online).toBe(false)
    const marks: number[] = []
    agents.onTidying((ids) => marks.push(ids.size))
    const e = await write('nums = [2, 7, 11, 15]', 'example')
    expect(brain.calls).toHaveLength(0) // local rules only: nothing is asked
    expect(s.state.notes.map((n) => [n.at, n.text])).toEqual([[e.id, 'A concrete case. What do you notice in it?']])
    expect(agents.tidying.size).toBe(0)
    expect(marks.every((n) => n === 0)).toBe(true)
    agents.dispose()
  })

  it('an ask that answers unavailable goes offline and gives the habit at once', async () => {
    const { s, brain, agents, write } = await setup()
    const e = await write('nums = [2, 7, 11, 15]', 'example')
    brain.fail(brain.calls[0], 'unavailable')
    await settle()
    expect(agents.status.online).toBe(false)
    expect(s.state.notes.map((n) => n.at)).toEqual([e.id])
    agents.dispose()
  })

  it('offline → online after a status flip: the next line goes to the Brain', async () => {
    vi.useFakeTimers()
    const { brain, agents, write } = await setup({ available: false, reason: 'not logged in' })
    await write('nums = [2, 7]', 'example')
    expect(brain.calls).toHaveLength(0)
    const asked = brain.statusAsks
    brain.set({ available: true }) // the person logs in; main does not announce it
    await vi.advanceTimersByTimeAsync(POLL_MS - 1)
    expect(brain.statusAsks).toBe(asked)
    await vi.advanceTimersByTimeAsync(1)
    expect(brain.statusAsks).toBe(asked + 1)
    expect(agents.status.online).toBe(true)
    await write('What are we asked for?', 'question')
    expect(brain.calls.map((c) => c.role)).toEqual(['coach'])
    // online again: the polling stopped
    await vi.advanceTimersByTimeAsync(POLL_MS * 3)
    expect(brain.statusAsks).toBe(asked + 1)
    agents.dispose()
  })

  it('an announced status change is followed at once', async () => {
    const { brain, agents, write } = await setup()
    brain.announce({ available: false, reason: 'logged out' })
    await write('nums = [2, 7]', 'example')
    expect(brain.calls).toHaveLength(0)
    brain.announce({ available: true })
    await write('What are we asked for?', 'question')
    expect(brain.calls).toHaveLength(1)
    agents.dispose()
  })

  it('the passing-check habit moves the Pen to its question', async () => {
    const picked: string[] = []
    const { agents, write } = await setup({ available: false }, (id) => picked.push(id))
    const q = await write('Does the table idea work?', 'question')
    await write('maybe a table of seen numbers', 'conjecture', q.target)
    await write('works on the example ✓', 'check', q.target)
    expect(picked).toEqual([q.id])
    agents.dispose()
  })
})

describe('Agents: never in a replay or the demo', () => {
  it('replay and demo run no agents', async () => {
    vi.useFakeTimers()
    const s = new BoardSession(memStore())
    const brain = fakeBrain()
    const agents = new Agents(s, brain.api)
    // the demo: an ephemeral board
    s.openEphemeral()
    place(s, 'Two sum.', 'problem', 'P')
    place(s, 'What is asked?', 'question', 'P')
    await settle()
    // a replay on a stored board
    await s.open('b2')
    const play = s.beginPlay()
    place(s, 'Two sum.', 'problem', 'P')
    const q = place(s, 'What is asked?', 'question', 'P')
    place(s, 'claim: two indices', 'claim', q.id!)
    place(s, 'Every number has exactly one partner that makes the target', 'observation', 'P')
    place(s, 'draw [2, 7, 11]', 'diagram', 'P')
    agents.hint() // the hint button while the replay plays
    agents.poke()
    s.endPlay(play)
    await vi.advanceTimersByTimeAsync(IDLE_MS + CLOSE_MS)
    expect(brain.calls).toHaveLength(0)
    expect(brain.picCalls).toHaveLength(0)
    expect(s.state.notes).toEqual([])
    expect(s.state.phase).not.toBe('resting')
    agents.dispose()
  })
})

describe('Agents: the coach queue', () => {
  it('ten lines in 2 s: <=3 calls run, the coach has one running and one merged queued event', async () => {
    const { s, brain, agents, write } = await setup()
    const ids: string[] = []
    for (let i = 0; i < 10; i++) ids.push((await write('Example ' + (i + 1) + ': nums = [' + i + ']', 'example')).id!)
    expect(brain.running().length).toBeLessThanOrEqual(3)
    expect(brain.running().filter((c) => c.role === 'coach')).toHaveLength(1)
    expect(agents.coachRunning).toBe(true)
    const q = agents.coachQueued!
    expect(q).toMatchObject({ type: 'placed', id: ids[9] })
    expect(q.also!.map((e) => e.id)).toEqual(ids.slice(1, 9)) // merged, not dropped
    brain.reply(brain.calls[0], EMPTY)
    await settle()
    // the queued event runs as one call, naming every line it merged
    expect(brain.calls).toHaveLength(2)
    expect(brain.calls[1].prompt).toContain('#' + ids[9])
    expect(brain.calls[1].prompt).toContain('They also just wrote ' + ids.slice(1, 9).map((x) => '#' + x).join(', '))
    expect(brain.calls[1].opts.step).toBe(s.currentStep())
    expect(agents.coachQueued).toBeNull()
    agents.dispose()
  })

  it('a merged queue lands on its newest live part\'s step', async () => {
    const { s, brain, agents, write } = await setup()
    await write('nums = [1]', 'example')
    const b = await write('nums = [2]', 'example')
    const bStep = s.currentStep()
    const c = await write('nums = [3]', 'example')
    expect(agents.coachQueued).toMatchObject({ id: c.id })
    // a step that raises nothing (a put-back move) comes after the queued lines
    s.beginStep()
    s.apply({ t: 9, op: 'move', id: b.id!, to: 'P' })
    const cStep = s.currentStep() - 1
    brain.reply(brain.calls[0], EMPTY)
    await settle()
    expect(brain.calls[1].opts.step).toBe(cStep) // the newest merged part's step, not the move's
    brain.reply(brain.calls[1], note('Three small cases. What changes between them?', '#' + c.id))
    await settle()
    s.undo() // the move: the reply stays
    expect(s.state.notes.map((n) => n.at)).toEqual([c.id])
    expect(bStep).toBeLessThan(cStep)
    agents.dispose()
  })

  it('a merged queue whose newest part was undone runs on the newest live part', async () => {
    const { s, brain, agents, write } = await setup()
    await write('nums = [1]', 'example')
    await write('nums = [2]', 'example')
    const bStep = s.currentStep()
    await write('nums = [3]', 'example')
    // undo removes c's part from the queue; b's stays
    s.undo()
    brain.reply(brain.calls[0], EMPTY)
    await settle()
    expect(brain.calls[1].opts.step).toBe(bStep)
    agents.dispose()
  })

  it('an undo takes the undone line out of the queue', async () => {
    const { s, brain, agents, write } = await setup()
    const a = await write('nums = [1]', 'example')
    const b = await write('nums = [2]', 'example')
    const c = await write('nums = [3]', 'example')
    expect(agents.coachQueued).toMatchObject({ id: c.id })
    s.undo()
    expect(agents.coachQueued).toMatchObject({ type: 'placed', id: b.id })
    expect(brain.running()).toHaveLength(1) // a's call is on an older step: it still runs
    brain.reply(brain.calls[0], note('A concrete case. What do you notice?', '#' + a.id))
    await settle()
    expect(s.state.notes.map((n) => n.at)).toEqual([a.id])
    expect(brain.calls[1].prompt).toContain('#' + b.id)
    expect(brain.calls[1].prompt).not.toContain('#' + c.id + ' ')
    agents.dispose()
  })
})

describe('Agents: claims, idle, hints', () => {
  it('a claim raises closed after 1200 ms while other questions are open, subclosed on the last one', async () => {
    vi.useFakeTimers()
    const { s, brain, agents, write } = await setup()
    const q1 = await write('What is asked?', 'question')
    const q2 = await write('How fast must it be?', 'question')
    brain.reply(brain.calls[0], EMPTY)
    await settle()
    brain.reply(brain.calls[1], EMPTY)
    await settle()
    await write('claim: two indices', 'claim', q1.id)
    await vi.advanceTimersByTimeAsync(CLOSE_MS - 1)
    expect(brain.calls).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(brain.calls[2].prompt).toContain('closed #' + q1.id)
    brain.reply(brain.calls[2], EMPTY)
    await settle()
    await write('claim: one pass', 'claim', q2.id)
    await vi.advanceTimersByTimeAsync(CLOSE_MS)
    expect(brain.calls[3].prompt).toContain('No question is open now')
    expect(s.state.phase).not.toBe('back')
    agents.dispose()
  })

  it('the last claim on a worked and answered problem sets Looking back and raises allclosed', async () => {
    vi.useFakeTimers()
    const { s, brain, agents, write } = await setup({ available: false })
    await write('claim: keep a table of the numbers seen', 'claim', 'P')
    const q = await write('Does it work?', 'question')
    await write('works on [2,7] ✓', 'check', q.id)
    await write('claim: yes', 'claim', q.id)
    await vi.advanceTimersByTimeAsync(CLOSE_MS)
    expect(s.state.phase).toBe('back')
    expect(s.state.notes.map((n) => n.text).pop()).toBe('Look back. What was the one idea that made it work? Where else would it work?')
    expect(brain.calls).toHaveLength(0)
    agents.dispose()
  })

  it('undo of an unrelated later line keeps the claim\'s closing note and Looking-back phase', async () => {
    vi.useFakeTimers()
    const { s, brain, agents, write } = await setup()
    const ans = await write('claim: keep a table of the numbers seen', 'claim', 'P')
    brain.reply(brain.calls[0], EMPTY)
    await settle()
    const q = await write('Does it work?', 'question')
    brain.reply(brain.calls[1], EMPTY)
    await settle()
    await write('works on [2,7] ✓', 'check', q.id)
    brain.reply(brain.calls[2], EMPTY)
    await settle()
    await write('claim: yes', 'claim', q.id)
    const claimStep = s.currentStep()
    // another line before the 1200 ms are up
    await write('nums = [3, 3]', 'example', 'P')
    await vi.advanceTimersByTimeAsync(CLOSE_MS)
    expect(s.state.phase).toBe('back')
    brain.reply(brain.calls[3], EMPTY) // the example's call; the closing event was queued behind it
    await settle()
    const c = brain.calls.find((x) => /Every question is closed/.test(x.prompt))!
    expect(c.opts.step).toBe(claimStep)
    brain.reply(c, note('Look back at your own table.', '#P'))
    await settle()
    s.undo() // the example: unrelated to the claim
    expect(s.state.phase).toBe('back')
    expect(s.state.notes.map((n) => n.text)).toContain('Look back at your own table.')
    expect(s.state.nodes.has(ans.id!)).toBe(true)
    agents.dispose()
  })

  it('undo of the claim itself drops them', async () => {
    vi.useFakeTimers()
    const { s, brain, agents, write } = await setup()
    await write('claim: keep a table of the numbers seen', 'claim', 'P')
    brain.reply(brain.calls[0], EMPTY)
    await settle()
    const q = await write('Does it work?', 'question')
    brain.reply(brain.calls[1], EMPTY)
    await settle()
    await write('works on [2,7] ✓', 'check', q.id)
    brain.reply(brain.calls[2], EMPTY)
    await settle()
    await write('claim: yes', 'claim', q.id)
    await vi.advanceTimersByTimeAsync(CLOSE_MS)
    const c = brain.calls.find((x) => /Every question is closed/.test(x.prompt))!
    brain.reply(c, note('Look back at your own table.', '#P'))
    await settle()
    expect(s.state.phase).toBe('back')
    s.undo() // the claim
    expect(s.state.phase).not.toBe('back')
    expect(s.state.notes.map((n) => n.text)).not.toContain('Look back at your own table.')
    agents.dispose()
  })

  it('a claim undone before 1200 ms raises nothing', async () => {
    vi.useFakeTimers()
    const { s, brain, agents, write } = await setup()
    const q = await write('What is asked?', 'question')
    brain.reply(brain.calls[0], EMPTY)
    await settle()
    await write('claim: two indices', 'claim', q.id)
    s.undo()
    await vi.advanceTimersByTimeAsync(CLOSE_MS * 2)
    expect(brain.calls).toHaveLength(1)
    agents.dispose()
  })

  it('150 s idle gives phase resting; the next poke gives the phase back', async () => {
    vi.useFakeTimers()
    const { s, agents, write } = await setup({ available: false })
    await write('nums = [2, 7]', 'example')
    expect(s.state.phase).toBe('gathering')
    await vi.advanceTimersByTimeAsync(IDLE_MS - 1)
    expect(s.state.phase).toBe('gathering')
    await vi.advanceTimersByTimeAsync(1)
    expect(s.state.phase).toBe('resting')
    agents.poke()
    expect(s.state.phase).toBe('gathering')
    agents.dispose()
  })

  it('hint() asks the coach for a hint on the Pen\'s target', async () => {
    const { brain, agents, write } = await setup()
    const q = await write('What is asked?', 'question')
    brain.reply(brain.calls[0], EMPTY)
    await settle()
    agents.hint(q.id)
    expect(brain.calls[1].prompt).toMatch(/hint/)
    expect(brain.calls[1].prompt).toContain('#' + q.id)
    agents.dispose()
  })

  it('dispose cancels what runs and stops listening', async () => {
    const { s, brain, agents, write } = await setup()
    await write('What is asked?', 'question')
    agents.dispose()
    expect(brain.cancels).toEqual([{ board: 'b1' }])
    place(s, 'nums = [1]', 'example', 'P')
    await settle()
    expect(brain.calls).toHaveLength(1)
  })
})
