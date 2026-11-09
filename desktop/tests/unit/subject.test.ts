/**
 * The camera's subject after every change (Task 0's transition table): what BoardSession records for each step and
 * what the stage frames for it.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BoardSession, opSubject, subjectCard, surroundings } from '../../src/renderer/model/session'
import type { FlutterStoreApi } from '../../src/shared/api'
import type { Op, StoredOp } from '../../src/shared/types'
import { derive } from '../../src/shared/derive'
import { focusCause } from '../../src/renderer/model/subject'
import { Camera } from '../../src/renderer/motion/camera'

function store(initial: StoredOp[] = []): FlutterStoreApi {
  return {
    openBoard: async () => ({ ops: initial, snapshot: null, title: '' }),
    renameBoard: async () => {},
    createBoard: async () => ({}),
    appendOps: async () => {},
    setFlags: async () => {}
  } as unknown as FlutterStoreApi
}

const P: Op = { t: 0, op: 'problem', text: 'p' }
const q1: Op = { t: 1, op: 'question', id: 'q1', parent: 'P', text: 'why?' }
const a: Op = { t: 2, op: 'idea', id: 'a', on: 'q1', kind: 'example', text: 'a' }
const b: Op = { t: 3, op: 'idea', id: 'b', on: 'q1', kind: 'example', text: 'b' }

async function board(...steps: Op[][]): Promise<BoardSession> {
  const s = new BoardSession(store())
  await s.open('b')
  for (const st of steps) {
    s.beginStep()
    for (const o of st) s.apply(o)
  }
  return s
}

describe('opSubject', () => {
  it('a new card is its own subject; a fold names the folded question; a link, strike or from names none', () => {
    expect(opSubject(a)).toEqual({ id: 'a', rank: 2, adds: true })
    expect(opSubject({ t: 0, op: 'close', id: 'q1', claim: 'c' })).toEqual({ id: 'q1', rank: 2, adds: false })
    expect(opSubject({ t: 0, op: 'move', id: 'a', to: 'q2' })?.id).toBe('a')
    expect(opSubject({ t: 0, op: 'text', id: 'a', text: 'x' })?.id).toBe('a')
    for (const o of [
      { t: 0, op: 'rel', a: 'a', b: 'b', t2: 'refutes' },
      { t: 0, op: 'strike', id: 'a' },
      { t: 0, op: 'from', q: 'q1', from: 'a' },
      { t: 0, op: 'think', at: 'a', text: 'hm' },
      { t: 0, op: 'phase', p: 'back' }
    ] as Op[]) expect(opSubject(o)).toBeNull()
  })
})

describe('BoardSession.subject: the transition table', () => {
  it('write an idea or question: the new card, caused by the person', async () => {
    const s = await board([P], [q1], [a])
    expect(s.subject).toMatchObject({ id: 'a', cause: 'write' })
  })

  it('a correction (idea + rel + strike in one step) keeps the new idea as the subject', async () => {
    const s = await board([P], [q1], [a], [b, { t: 4, op: 'rel', a: 'b', b: 'a', t2: 'corrects' }, { t: 4, op: 'strike', id: 'a' }])
    expect(s.subject.id).toBe('b')
  })

  it('a claim that closes and folds a question: the folded question', async () => {
    const s = await board([P], [q1], [a], [{ t: 5, op: 'close', id: 'q1', claim: 'so' }])
    expect(s.subject).toMatchObject({ id: 'q1', cause: 'write' })
  })

  it('a close played in the same step as the idea before it (the replay) still names the fold', async () => {
    const s = await board([P], [q1], [a, { t: 5, op: 'close', id: 'q1', claim: 'so' }])
    expect(s.subject.id).toBe('q1')
  })

  it('one step holding a whole session (a loaded board): its last new card or fold', async () => {
    const s = await board([P, q1, a, { t: 5, op: 'close', id: 'q1', claim: 'so' }, b, { t: 6, op: 'strike', id: 'a' }])
    expect(s.subject.id).toBe('b')
  })

  it('each change moves the counter, so the same card written on twice is framed twice', async () => {
    const s = await board([P], [q1], [a])
    const v = s.subject.v
    s.beginStep()
    s.apply({ t: 9, op: 'text', id: 'a', text: 'a2' })
    expect(s.subject.v).toBe(v + 1)
    s.beginStep()
    s.apply({ t: 9, op: 'text', id: 'a', text: 'a3' })
    expect(s.subject.v).toBe(v + 2)
  })

  it('undo of a step that added a card: the subject of the live step before it', async () => {
    const s = await board([P], [q1], [a], [b])
    s.undo()
    expect(s.subject).toMatchObject({ id: 'a', cause: 'undo' })
  })

  it('undo past steps with no subject (an agent\'s) finds the newest live step that has one', async () => {
    const s = await board([P], [q1], [{ t: 2, op: 'phase', p: 'back' }], [a])
    s.undo()
    expect(s.subject.id).toBe('q1')
  })

  it('undo back to the problem alone: the problem; undo to an empty board: none', async () => {
    const s = await board([P], [q1])
    s.undo()
    expect(s.subject.id).toBe('P')
    s.undo()
    expect(s.subject.id).toBeNull()
  })

  it('undo of a fold, a move or a text change: the card that unfolded, moved back or changed', async () => {
    const s = await board([P], [q1], [a], [b])
    for (const o of [
      { t: 5, op: 'close', id: 'q1', claim: 'so' },
      { t: 5, op: 'text', id: 'a', text: 'a, better' },
      { t: 5, op: 'move', id: 'a', to: 'P' }
    ] as Op[]) {
      s.beginStep()
      s.apply(o)
      s.undo()
      expect(s.subject).toMatchObject({ id: (o as { id: string }).id, cause: 'undo' })
    }
  })

  it('redo: the subject the step had when first done', async () => {
    const s = await board([P], [q1], [a], [b], [{ t: 5, op: 'close', id: 'q1', claim: 'so' }])
    s.undo()
    s.undo()
    s.redo()
    expect(s.subject).toMatchObject({ id: 'b', cause: 'redo' })
    s.redo()
    expect(s.subject).toMatchObject({ id: 'q1', cause: 'redo' })
  })

  it('subjectOf(step) is recorded when a step is applied, and kept while it is undone', async () => {
    const s = await board([P], [q1], [a])
    expect([1, 2, 3].map((k) => s.subjectOf(k))).toEqual(['P', 'q1', 'a'])
    s.undo()
    expect(s.subjectOf(3)).toBe('a')
  })

  it('an agent\'s op with a subject is caused by the agent, not the person', async () => {
    const s = await board([P], [q1], [a])
    s.beginStep()
    s.apply({ t: 6, op: 'shape', q: 'q1', shape: 'chain' } as Op)
    expect(s.subject.id).toBe('a') // an agent's reshape names no subject: the current one stays
    s.apply({ t: 6, op: 'shape', q: 'q1', shape: 'chain', mine: true } as Op)
    expect(s.subject).toMatchObject({ id: 'q1', cause: 'write' })
  })

  it('open a board: the newest live step\'s subject, caused by opening', async () => {
    const ops: StoredOp[] = [P, q1, a, b].map((op, i) => ({ seq: i + 1, step: i + 1, undone: false, dead: false, op }))
    ops[3].undone = true
    const s = new BoardSession(store(ops))
    await s.open('x')
    expect(s.subject).toMatchObject({ id: 'a', cause: 'open' })
    s.redo()
    expect(s.subject.id).toBe('b')
    s.openNew()
    expect(s.subject).toMatchObject({ id: null, cause: 'open' })
  })
})

describe('subjectCard and surroundings', () => {
  const run5 = JSON.parse(readFileSync(join(__dirname, '../fixtures/run-5.json'), 'utf8')).ops as Op[]
  it('a subject folded away is stood for by its nearest shown ancestor; none at all: the latest shown card', () => {
    const st = derive(run5)
    const vis = st.order.filter((id) => st.nodes.get(id)!.vis)
    const hidden = st.order.find((id) => !st.nodes.get(id)!.vis && st.nodes.get(id)!.type === 'i')!
    const at = subjectCard(st, hidden, vis)
    expect(vis).toContain(at)
    let p = st.nodes.get(hidden)!.parent
    while (p && !vis.includes(p)) p = st.nodes.get(p)?.parent
    expect(at).toBe(p ?? 'P')
    expect(subjectCard(st, null, vis)).toBe(vis[vis.length - 1])
    expect(subjectCard(st, 'gone', vis)).toBe(vis[vis.length - 1])
  })
  it('surroundings: the problem, the subject\'s question, then the cards it links to, shown ones only', () => {
    const st = derive(run5.slice(0, 40))
    const vis = st.order.filter((id) => st.nodes.get(id)!.vis)
    const linked = st.links.find((l) => vis.includes(l.a) && vis.includes(l.b) && l.a !== 'P' && l.b !== 'P')!
    const around = surroundings(st, linked.a, vis)
    expect(around[0]).toBe('P')
    expect(around).toContain(linked.b)
    expect(around).not.toContain(linked.a)
    for (const id of around) expect(vis).toContain(id)
  })
})

describe('focusCause: who a change is, for the camera', () => {
  it('the person\'s line, undo and opening a board may take a held camera back; an agent\'s change never does', () => {
    expect(focusCause('write')).toBe('person')
    expect(focusCause('undo')).toBe('person')
    expect(focusCause('open')).toBe('person')
    expect(focusCause('agent')).toBe('auto')
    expect(focusCause('redraw')).toBe('layout')
  })

  it('redo does not count as new for the camera hold (P1 final review minor)', () => {
    expect(focusCause('redo')).toBe('auto')
    // a held camera, a redo whose card comes back off-screen: the hold stays and nothing moves
    const c = new Camera(1440, 900)
    c.userPan(-4000, -3000)
    const at = [c.x, c.y, c.s]
    const ko = { top: 64, bottom: 140, right: 0 }
    c.focus({ x: 0, y: 0, w: 220, h: 90 }, { minScale: 0.9, keepOut: ko, cause: focusCause('redo') })
    expect(c.userHold).toBe(true)
    expect(c.step(1 / 120)).toBe(false)
    expect([c.x, c.y, c.s]).toEqual(at)
    // the person's own new line there does take it back
    c.focus({ x: 0, y: 0, w: 220, h: 90 }, { minScale: 0.9, keepOut: ko, cause: focusCause('write') })
    expect(c.userHold).toBe(false)
  })
})
