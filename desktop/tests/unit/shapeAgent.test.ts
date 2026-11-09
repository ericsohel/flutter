import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { shapeOps, shapeRequest, shapeEligible, ideasOf } from '../../src/renderer/agents/shape'
import { parseReply } from '../../src/renderer/agents/guards'
import { against as failed } from '../../src/renderer/layout/shapes'
import { trim } from '../../src/renderer/pen/label'
import { OWN_WORDS } from '../../src/renderer/agents/prompts'
import { derive } from '../../src/shared/derive'
import type { BoardNode, BoardState, Kind, Link, LinkType, Op } from '../../src/shared/types'

interface Row { i: number; prompt: string; text: string }
const rows: Row[] = JSON.parse(readFileSync(join(__dirname, '../fixtures/calls/shape.json'), 'utf8'))

let T = 0
const t = () => ++T
/** a board: the problem, one open question `q` and its ideas (and whatever else the ops say) */
function board(...ops: Op[]): BoardState {
  return derive([{ t: t(), op: 'problem', text: 'Find the answer.' }, { t: t(), op: 'question', id: 'q', parent: 'P', text: 'How?' }, ...ops])
}
const idea = (id: string, kind: Kind, text = 'a try ' + id): Op => ({ t: t(), op: 'idea', id, on: 'q', kind, text })

/** the board the Shape agent was shown, rebuilt from the logged prompt (null when the log cut the prompt short) */
function rebuild(prompt: string): { st: BoardState; qid: string } | null {
  const m = prompt.match(/\nQuestion: "([\s\S]*?)"\nIdeas, in the order written:\n([\s\S]*?)\nLinks between them:\n([\s\S]*?)\nReply with only JSON/)
  if (!m) return null
  const nodes = new Map<string, BoardNode>()
  const order: string[] = ['P', 'q']
  nodes.set('P', { id: 'P', type: 'P', text: 'The problem', vis: true })
  nodes.set('q', { id: 'q', type: 'q', parent: 'P', text: m[1], open: true, vis: true })
  for (const chunk of m[2].split(/\n(?=#\S+ \w+[ :])/)) {
    const k = chunk.match(/^#(\S+) (\w+)((?: \((?:struck out|refuted|red-penned)\))*): ([\s\S]*)$/)
    if (!k) return null
    nodes.set(k[1], {
      id: k[1], type: 'i', parent: 'q', kind: k[2] as Kind, text: k[4].split('\n')[0], vis: true,
      struck: k[3].includes('struck out'), refuted: k[3].includes('refuted'), redpen: k[3].includes('red-penned')
    })
    order.push(k[1])
  }
  const links: Link[] = m[3] === 'none' ? [] : m[3].split('\n').map((l) => {
    const x = l.match(/^#(\S+) (\w+) #(\S+)$/)!
    return { a: x[1], t: x[2] as LinkType, b: x[3] }
  })
  return { st: { nodes, order, links, notes: [], phase: 'exploring', liveFigs: {} }, qid: 'q' }
}

describe('the Shape agent', () => {
  it('all 99 recorded Shape replies validate or downgrade as L does', () => {
    expect(rows.length).toBe(99)
    // the prototype's own guard code (L457-459), run on the same reply and board
    const src = readFileSync(join(__dirname, '../../../app/lantern/lantern.html'), 'utf8')
    const a = src.indexOf("if(res.shape==='split'&&!ks.some(")
    const b = src.indexOf("rec({op:'shape'", a)
    expect(a).toBeGreaterThan(0)
    expect(b).toBeGreaterThan(a)
    const ref = new Function('res', 'ks', 'ids', 'against', 'byId', src.slice(a, b) + '\nreturn {shape:res.shape,ord,ag}')
    let checked = 0
    let skipped = 0
    const seen = { downgraded: 0, split: 0, filtered: 0 }
    for (const r of rows) {
      const b0 = rebuild(r.prompt)
      if (!b0) { skipped++; continue }
      const { st, qid } = b0
      const reply = parseReply(r.text) as { shape?: string; against?: string[]; order?: string[] } | null
      const ks = ideasOf(st, qid)
      expect(ks.length, 'row ' + r.i).toBeGreaterThanOrEqual(2)
      // the same board, as the agent would be asked: the request is the logged prompt's board lines
      const want = reply && ['fan', 'chain', 'stack', 'split'].includes(reply.shape ?? '')
        ? ref({ ...reply }, ks, new Set(ks.map((k) => k.id)), (k: BoardNode) => failed(k, st.links), (id: string) => st.nodes.get(id))
        : null
      const ops = shapeOps(reply, st, qid, 1)
      if (!want) { expect(ops, 'row ' + r.i).toEqual([]); checked++; continue }
      const got = ops[0] as Extract<Op, { op: 'shape' }> | undefined
      // an op is missing only when it would change nothing (here no question has a shape yet, so never)
      expect(got, 'row ' + r.i).toBeTruthy()
      expect(got!.shape, 'row ' + r.i).toBe(want.shape)
      expect(got!.order, 'row ' + r.i).toEqual(want.ord)
      expect(got!.against, 'row ' + r.i).toEqual(want.shape === 'split' ? want.ag : [])
      if (reply!.shape === 'split') seen.split++
      if (reply!.shape === 'split' && want.shape === 'chain') seen.downgraded++
      if ((reply!.against ?? []).length > want.ag.length) seen.filtered++
      checked++
    }
    console.info('Shape rows checked', checked, 'skipped (prompt cut short by the log)', skipped, seen)
    expect(checked).toBeGreaterThanOrEqual(80)
    expect(seen.split).toBeGreaterThan(10)
  })

  it('split with no failed idea becomes chain', () => {
    const st = board(idea('a', 'attempt'), idea('b', 'check'))
    const [op] = shapeOps({ shape: 'split', order: ['a', 'b'], against: ['a'], why: 'x' }, st, 'q', 5) as Array<Extract<Op, { op: 'shape' }>>
    expect(op).toMatchObject({ op: 'shape', q: 'q', shape: 'chain', order: ['a', 'b'], against: [], t: 5 })
  })

  it('a red-penned idea, a struck one, a refuted one or a counterexample that names no target keeps the split', () => {
    for (const mk of [
      (): Op[] => [idea('a', 'attempt'), idea('b', 'check'), { t: t(), op: 'redpen', id: 'a', line: '1', text: 'x' }],
      (): Op[] => [idea('a', 'attempt'), idea('b', 'check'), { t: t(), op: 'strike', id: 'a' }],
      (): Op[] => [idea('a', 'attempt'), idea('b', 'check'), idea('c', 'counter'), { t: t(), op: 'rel', a: 'c', b: 'a', t2: 'refutes' }],
      (): Op[] => [idea('a', 'attempt'), idea('b', 'counter')]
    ]) {
      const st = board(...mk())
      const [op] = shapeOps({ shape: 'split', against: ['a', 'b'] }, st, 'q') as Array<Extract<Op, { op: 'shape' }>>
      expect(op.shape).toBe('split')
      expect(op.against!.length).toBeGreaterThan(0)
    }
  })

  it('against with a correct idea is filtered out', () => {
    const st = board(idea('a', 'attempt'), idea('b', 'attempt'), idea('c', 'check'), { t: t(), op: 'strike', id: 'a' })
    const [op] = shapeOps({ shape: 'split', order: [], against: ['#a', 'b', 'c', 'zz'] }, st, 'q') as Array<Extract<Op, { op: 'shape' }>>
    expect(op.shape).toBe('split')
    expect(op.against).toEqual(['a'])
  })

  it('a counterexample that names its target is evidence: it is not against, its target is', () => {
    const st = board(idea('a', 'attempt'), idea('c', 'counter'), { t: t(), op: 'rel', a: 'c', b: 'a', t2: 'refutes' })
    const [op] = shapeOps({ shape: 'split', against: ['c', 'a'] }, st, 'q') as Array<Extract<Op, { op: 'shape' }>>
    expect(op.against).toEqual(['a'])
  })

  it('order is filtered to the known ids (a leading # is allowed); against only counts for a split', () => {
    const st = board(idea('a', 'example'), idea('b', 'example'), { t: t(), op: 'strike', id: 'a' })
    const [op] = shapeOps({ shape: 'chain', order: ['#b', 'nope', 'a', 7], against: ['a'] }, st, 'q') as Array<Extract<Op, { op: 'shape' }>>
    expect(op.order).toEqual(['b', 'a'])
    expect(op.against).toEqual([])
  })

  it('an unknown shape, or a reply of the wrong kind, yields []', () => {
    const st = board(idea('a', 'example'), idea('b', 'example'))
    for (const r of [{ shape: 'spiral' }, { order: ['a'] }, {}, null, 'fan', ['fan'], 3, { shape: 7 }]) expect(shapeOps(r, st, 'q')).toEqual([])
  })

  it('only a question that is open, has 2+ ideas and no shape of the person\'s own is shaped', () => {
    const ok = board(idea('a', 'example'), idea('b', 'example'))
    expect(shapeEligible(ok, 'q')).toBe(true)
    expect(shapeOps({ shape: 'stack' }, ok, 'q')).toHaveLength(1)
    const one = board(idea('a', 'example'))
    expect(shapeEligible(one, 'q')).toBe(false)
    expect(shapeOps({ shape: 'stack' }, one, 'q')).toEqual([])
    const closed = board(idea('a', 'example'), idea('b', 'example'), { t: t(), op: 'close', id: 'q', claim: 'done' })
    expect(shapeEligible(closed, 'q')).toBe(false)
    expect(shapeOps({ shape: 'stack' }, closed, 'q')).toEqual([])
    const mine = board(idea('a', 'example'), idea('b', 'example'), { t: t(), op: 'shape', q: 'q', shape: 'fan', mine: true })
    expect(shapeEligible(mine, 'q')).toBe(false)
    expect(shapeOps({ shape: 'stack' }, mine, 'q')).toEqual([])
    expect(shapeEligible(ok, 'P')).toBe(false)
    expect(shapeEligible(ok, 'gone')).toBe(false)
  })

  it('a reply that changes nothing the question already shows gives no op', () => {
    const st = board(idea('a', 'example'), idea('b', 'example'), { t: t(), op: 'shape', q: 'q', shape: 'stack', order: ['b', 'a'] })
    expect(shapeOps({ shape: 'stack', order: ['b', 'a'] }, st, 'q')).toEqual([])
    expect(shapeOps({ shape: 'stack', order: ['a', 'b'] }, st, 'q')).toHaveLength(1)
    expect(shapeOps({ shape: 'fan' }, st, 'q')).toHaveLength(1)
  })

  it('the op derives onto the question', () => {
    const st = board(idea('a', 'attempt'), idea('b', 'attempt'), { t: t(), op: 'strike', id: 'a' })
    const ops = shapeOps({ shape: 'split', order: ['b', 'a'], against: ['a'] }, st, 'q')
    const after = derive([{ t: 1, op: 'problem', text: 'P' }, { t: 2, op: 'question', id: 'q', parent: 'P', text: 'How?' },
      idea('a', 'attempt'), idea('b', 'attempt'), { t: 3, op: 'strike', id: 'a' }, ...ops])
    expect(after.nodes.get('q')).toMatchObject({ shape: 'split', order: ['b', 'a'], against: ['a'] })
  })

  describe('the request', () => {
    it('is the prototype\'s own prompt (L450-453), word for word, on every recorded board', () => {
      const src = readFileSync(join(__dirname, '../../../app/lantern/lantern.html'), 'utf8')
      const a = src.indexOf('const lines=ks.map(k=>')
      const b = src.indexOf('try{const res=await Promise.race', a)
      expect(a).toBeGreaterThan(0)
      expect(b).toBeGreaterThan(a)
      const body = src.slice(a, b)
      expect(body).toMatch(/Use only the ids above, without #\.';\s*$/)
      const proto = new Function('ks', 'ids', 'q', 'links', 'trim', 'OWN_WORDS', body + '\nreturn prompt')
      let n = 0
      for (const r of rows) {
        const b0 = rebuild(r.prompt)
        if (!b0) continue
        const { st, qid } = b0
        // the logged prompts predate the final wording of the shapes line: compare with the prototype's code as it is now
        const q = { text: st.nodes.get(qid)!.text }
        const ks = ideasOf(st, qid).map((k) => ({ ...k }))
        // the log keeps only the first line of a text: the cards are rebuilt from it, so both sides see the same text
        const want = proto(ks, new Set(ks.map((k) => k.id)), q, st.links, trim, OWN_WORDS) as string
        expect(shapeRequest(st, qid), 'row ' + r.i).toBe(want)
        n++
      }
      expect(n).toBeGreaterThan(80)
    })

    it('shows what failed, what the code printed and the links', () => {
      const st = board(
        idea('a', 'example', 'first'),
        { t: t(), op: 'idea', id: 'b', on: 'q', kind: 'attempt', text: 'def f(): return 1' },
        { t: t(), op: 'idea', id: 'c', on: 'q', kind: 'attempt', text: 'def g(): return 2' },
        { t: t(), op: 'strike', id: 'a' },
        { t: t(), op: 'out', id: 'c', out: 'x\ny' },
        { t: t(), op: 'rel', a: 'b', b: 'a', t2: 'uses' },
        { t: t(), op: 'redpen', id: 'b', line: '1', text: 'no' }
      )
      const p = shapeRequest(st, 'q')
      expect(p).toContain('Question: "How?"')
      expect(p).toContain('#a example (struck out): first')
      expect(p).toContain('#b attempt (red-penned): ')
      expect(p).toContain('(not run yet)')
      expect(p).toContain('it ran and printed: x | y')
      expect(p).toContain('Links between them:\n#b uses #a\nReply')
      expect(shapeRequest(board(idea('a', 'example'), idea('b', 'example')), 'q')).toContain('Links between them:\nnone\nReply')
    })
  })
})
