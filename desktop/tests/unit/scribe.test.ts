import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { scribeAsked, scribeOps, scribeRequest, scribeRuns } from '../../src/renderer/agents/scribe'
import { boardText } from '../../src/renderer/agents/board'
import { parseReply, keepsMeaning } from '../../src/renderer/agents/guards'
import { derive, deriveFrom, isKind, isLinkType } from '../../src/shared/derive'
import { nextId } from '../../src/renderer/pen/place'
import type { BoardState, Kind, Op } from '../../src/shared/types'

type Row = { i: number; raw: string | null; board: string | null; from: string | null; localKind: string | null; text: string }
const rows: Row[] = JSON.parse(readFileSync(join(__dirname, '../fixtures/calls/scribe.json'), 'utf8'))

const ops = (...o: Array<Omit<Op, 't'> & Record<string, unknown>>): Op[] => o.map((x, i) => ({ ...x, t: i }) as Op)
const clone = (st: BoardState): BoardState => structuredClone(st)

/**
 * The board the Scribe saw, rebuilt from the "#id kind on #parent (flags): text" lines of its prompt (continuation
 * lines belong to the card above), with the line itself added as the next card where it was sent.
 */
function rebuild(r: Row): { st: BoardState; id: string } {
  const out: Array<Omit<Op, 't'> & Record<string, unknown>> = []
  const flags: Array<{ id: string; f: string }> = []
  for (const line of r.board!.split('\n')) {
    const m = line.match(/^#(\w+) (problem|question|\w+) ?(?:on #(\w+))?((?: \([^)]*\))*): ([\s\S]*)$/)
    if (!m) {
      const last = out[out.length - 1]
      if (last && !/^\s+(it ran and printed|\(code, not run yet)/.test(line)) last.text = String(last.text) + '\n' + line
      continue
    }
    const [, id, kind, parent, fl, text] = m
    if (id === 'P') out.push({ op: 'problem', text })
    else if (kind === 'question') {
      out.push({ op: 'question', id, parent: parent ?? 'P', text: fl.includes('closed') ? '?' : text })
      if (fl.includes('closed')) flags.push({ id, f: 'closed:' + text })
    } else {
      out.push({ op: 'idea', id, on: parent ?? 'P', kind, text })
      for (const f of ['struck out', 'refuted', 'red-penned']) if (fl.includes(f)) flags.push({ id, f })
    }
  }
  const st = derive(ops(...out))
  for (const { id, f } of flags) {
    const n = st.nodes.get(id)!
    if (f.startsWith('closed:')) { n.open = false; n.claim = f.slice(7) }
    if (f === 'struck out') n.struck = true
    if (f === 'refuted') n.refuted = true
    if (f === 'red-penned') n.redpen = true
  }
  const id = nextId(st)
  const from = st.nodes.has(r.from!) ? r.from! : 'P'
  const card: Op = r.localKind === 'question'
    ? { t: 99, op: 'question', id, parent: st.nodes.get(from)!.type === 'i' ? st.nodes.get(from)!.parent ?? 'P' : from, text: r.raw! }
    : { t: 99, op: 'idea', id, on: from, kind: (r.localKind as Kind) ?? 'observation', text: r.raw! }
  deriveFrom(st, [card])
  return { st, id }
}

/** every op a Scribe reply may give, checked against the board it lands on */
function checkOp(o: Op, st: BoardState, id: string, raw: string): string | null {
  const n = st.nodes.get(id)!
  switch (o.op) {
    case 'text': return o.id === id && keepsMeaning(raw, o.text) && o.text !== n.text ? null : 'text'
    case 'kind': return o.id === id && isKind(o.kind) && !['question', 'answer', 'diagram'].includes(o.kind) && n.type === 'i' && !n.src && n.kind !== 'answer' ? null : 'kind'
    case 'move': {
      const t = st.nodes.get(o.to)
      return o.id === id && !!t && (t.type === 'P' || (t.type === 'q' && !!t.open)) && o.to !== n.parent && o.to !== id && n.kind !== 'answer' ? null : 'move'
    }
    case 'rel': return o.a === id && isLinkType(o.t2) && st.nodes.has(o.b) && o.b !== id ? null : 'rel'
    case 'from': return o.q === id && n.type === 'q' && st.nodes.get(o.from)?.type === 'i' ? null : 'from'
    default: return 'op ' + o.op
  }
}

describe('scribeOps on the recorded replies', () => {
  const whole = rows.filter((r) => r.board !== null && r.raw !== null && r.from !== null)
  it('every recorded Scribe reply yields ops that derive without error', () => {
    expect(whole.length).toBe(158)
    const seen = new Map<string, number>()
    for (const r of whole) {
      const { st, id } = rebuild(r)
      const before = clone(st)
      const got = scribeOps(parseReply(r.text), st, id, r.raw!, 7)
      expect(st, 'row ' + r.i + ': the state is not changed').toEqual(before)
      for (const o of got) {
        expect(checkOp(o, st, id, r.raw!), 'row ' + r.i + ' ' + JSON.stringify(o)).toBeNull()
        expect(o.t).toBe(7)
        seen.set(o.op, (seen.get(o.op) ?? 0) + 1)
      }
      const after = deriveFrom(clone(st), got)
      expect(after.nodes.has(id), 'row ' + r.i).toBe(true)
      // a move lands; links are drawn (a question's grow-from removes its own link, so it is not counted)
      for (const o of got) if (o.op === 'move') expect(after.nodes.get(id)!.parent).toBe(o.to)
      for (const o of got) if (o.op === 'rel') expect(after.links.some((l) => l.a === id && l.b === o.b && l.t === o.t2), 'row ' + r.i).toBe(true)
    }
    // the recorded replies exercise every kind of op the Scribe gives
    for (const k of ['text', 'kind', 'rel']) expect(seen.get(k) ?? 0, k).toBeGreaterThan(5)
    expect(seen.get('move') ?? 0).toBeGreaterThan(0)
  })
})

describe('scribeOps: the rules', () => {
  const base = () =>
    derive(ops(
      { op: 'problem', text: 'Find two numbers in a list of 10 that add up to a target.' },
      { op: 'question', id: 'u1', parent: 'P', text: 'What if the list is sorted?' },
      { op: 'idea', id: 'u2', on: 'u1', kind: 'conjecture', text: 'Maybe walk from both ends' },
      { op: 'question', id: 'u3', parent: 'P', text: 'Can a table help?' },
      { op: 'close', id: 'u3', claim: 'a table of seen numbers' },
      { op: 'idea', id: 'u4', on: 'u1', kind: 'attempt', text: 'check every pair' },
      { op: 'strike', id: 'u4' },
      { op: 'idea', id: 'u5', on: 'u1', kind: 'counter', text: 'but 3 3 with target 6 breaks it' }
    ))
  const reply = (o: Record<string, unknown>) => ({ text: 'but 3, 3 with target 6 breaks it', kind: 'counter', on: '#u1', links: [], why: 'x', ...o })

  it('a refutes link to a struck idea is dropped', () => {
    const st = base()
    const got = scribeOps(reply({ links: [{ to: '#u4', rel: 'refutes' }, { to: '#u2', rel: 'refutes' }] }), st, 'u5', 'but 3 3 with target 6 breaks it', 1)
    expect(got.filter((o) => o.op === 'rel')).toEqual([{ t: 1, op: 'rel', a: 'u5', b: 'u2', t2: 'refutes' }])
  })

  it('a field the person changed since the ask is theirs: its op is left out, the rest applies', () => {
    const st = base()
    const n = st.nodes.get('u5')!
    const raw = 'but 3 3 with target 6 breaks it'
    const r = reply({ on: '#P', kind: 'check' })
    // as asked: every field applies
    expect(scribeOps(r, st, 'u5', raw, 1, scribeAsked(n)).map((o) => o.op)).toEqual(['text', 'kind', 'move'])
    // the person moved it (put it back), reworded it and re-kinded it meanwhile: nothing of those three lands
    const before = { parent: 'P', text: 'but 3 3 breaks it', kind: 'observation' as Kind }
    expect(scribeOps(r, st, 'u5', raw, 1, { ...scribeAsked(n), parent: before.parent }).map((o) => o.op)).toEqual(['text', 'kind'])
    expect(scribeOps(r, st, 'u5', raw, 1, { ...scribeAsked(n), text: before.text }).map((o) => o.op)).toEqual(['kind', 'move'])
    expect(scribeOps(r, st, 'u5', raw, 1, { ...scribeAsked(n), kind: before.kind }).map((o) => o.op)).toEqual(['text', 'move'])
  })

  it('on to a closed question is dropped and the rest applies', () => {
    const st = base()
    const got = scribeOps(reply({ on: '#u3', kind: 'check', links: [{ to: 'u2', rel: 'uses' }] }), st, 'u5', 'but 3 3 with target 6 breaks it', 1)
    expect(got).toEqual([
      { t: 1, op: 'text', id: 'u5', text: 'but 3, 3 with target 6 breaks it' },
      { t: 1, op: 'kind', id: 'u5', kind: 'check' },
      { t: 1, op: 'rel', a: 'u5', b: 'u2', t2: 'uses' }
    ])
  })

  it('a reply with a wrong shape yields []', () => {
    const st = base()
    const raw = 'but 3 3 with target 6 breaks it'
    for (const bad of [null, undefined, 'text', 3, [], [reply({})], { skip: true }, {}, reply({ text: 5 }), reply({ kind: ['x'] }), reply({ on: 7 }), reply({ links: 'u2' }), reply({ links: [3] })])
      expect(scribeOps(bad, st, 'u5', raw, 1), JSON.stringify(bad)).toEqual([])
    // a card that is not on the board (undone meanwhile), or the problem itself
    expect(scribeOps(reply({}), st, 'u9', raw, 1)).toEqual([])
    expect(scribeOps(reply({}), st, 'P', raw, 1)).toEqual([])
  })

  it('refute + correct of the same target yields one corrects', () => {
    const st = derive(ops(
      { op: 'problem', text: 'Search a rotated sorted array.' },
      { op: 'idea', id: 'u1', on: 'P', kind: 'conjecture', text: 'go left when target < a[mid]' },
      { op: 'idea', id: 'u2', on: 'P', kind: 'counter', text: 'wrong: go left when a[lo] <= target < a[mid]' }
    ))
    const both = scribeOps({ kind: 'counter', links: [{ to: 'u1', rel: 'refutes' }, { to: '#u1', rel: 'corrects' }] }, st, 'u2', 'x', 1)
    expect(both).toEqual([{ t: 1, op: 'kind', id: 'u2', kind: 'conjecture' }, { t: 1, op: 'rel', a: 'u2', b: 'u1', t2: 'corrects' }])
    // corrects keeps the rules of refutes: an idea, not struck, not the card itself; a question never corrects
    const struck = deriveFrom(clone(st), [{ t: 0, op: 'strike', id: 'u1' }])
    expect(scribeOps({ links: [{ to: 'u1', rel: 'corrects' }] }, struck, 'u2', 'x', 1)).toEqual([])
    expect(scribeOps({ links: [{ to: 'u2', rel: 'corrects' }] }, st, 'u2', 'x', 1)).toEqual([])
    // two proposals that refute each other stay a refutation unless the Scribe says corrects
    const two = derive(ops(
      { op: 'problem', text: 'Two sum.' },
      { op: 'idea', id: 'u1', on: 'P', kind: 'conjecture', text: 'the pair is always adjacent' },
      { op: 'idea', id: 'u2', on: 'P', kind: 'conjecture', text: 'no, 1 5 2 4 with target 6 has 2 and 4 too' }
    ))
    expect(scribeOps({ links: [{ to: 'u1', rel: 'refutes' }] }, two, 'u2', 'x', 1)).toEqual([{ t: 1, op: 'rel', a: 'u2', b: 'u1', t2: 'refutes' }])
    // code that corrects is an attempt
    const code = derive(ops({ op: 'problem', text: 'Two sum.' }, { op: 'idea', id: 'u1', on: 'P', kind: 'conjecture', text: 'x' }, { op: 'idea', id: 'u2', on: 'P', kind: 'counter', text: 'for i in a: pass' }))
    expect(scribeOps({ links: [{ to: 'u1', rel: 'corrects' }] }, code, 'u2', 'x', 1)[0]).toEqual({ t: 1, op: 'kind', id: 'u2', kind: 'attempt' })
  })

  describe('trial 7: the line that refuted the old rule and gave the fixed one', () => {
    const row = (i: number) => rows.find((r) => r.i === i)!
    it('row 332 as recorded (refutes, no corrects) still refutes: red, and the old rule is marked refuted', () => {
      const r = row(332)
      const { st, id } = rebuild(r)
      const got = scribeOps(parseReply(r.text), st, id, r.raw!, 1)
      expect(got.filter((o) => o.op === 'rel' && o.b === 'u11')).toEqual([{ t: 1, op: 'rel', a: id, b: 'u11', t2: 'refutes' }])
      expect(got.some((o) => o.op === 'kind')).toBe(false) // a counter, as the Scribe said
      expect(deriveFrom(clone(st), got).nodes.get('u11')).toMatchObject({ refuted: true })
    })
    it('row 332 with corrects: ink corrects, the card is no counter, and the old rule gets the quiet mark', () => {
      const r = row(332)
      const { st, id } = rebuild(r)
      const reply = parseReply(r.text) as { links: Array<{ to: string; rel: string }> }
      reply.links[0].rel = 'corrects'
      const got = scribeOps(reply, st, id, r.raw!, 1)
      expect(got.filter((o) => o.op === 'rel' && o.b === 'u11')).toEqual([{ t: 1, op: 'rel', a: id, b: 'u11', t2: 'corrects' }])
      expect(got.find((o) => o.op === 'kind')).toEqual({ t: 1, op: 'kind', id, kind: 'conjecture' })
      const after = deriveFrom(clone(st), got)
      expect(after.nodes.get('u11')).toMatchObject({ corrected: true })
      expect(after.nodes.get('u11')!.refuted).toBeUndefined()
      expect(after.nodes.get('u11')!.struck).toBeUndefined()
      expect(after.nodes.get(id)!.kind).toBe('conjecture')
    })
    it('row 362 keeps its refutation', () => {
      const r = row(362)
      const { st, id } = rebuild(r)
      const got = scribeOps(parseReply(r.text), st, id, r.raw!, 1)
      expect(got.filter((o) => o.op === 'rel' && o.b === 'u11')).toEqual([{ t: 1, op: 'rel', a: id, b: 'u11', t2: 'refutes' }])
      expect(deriveFrom(clone(st), got).nodes.get('u11')).toMatchObject({ refuted: true })
    })
  })

  it('kind: the reply decides by meaning; a counter is never a question; code, questions and answers keep theirs', () => {
    const st = derive(ops(
      { op: 'problem', text: 'Two sum.' },
      { op: 'idea', id: 'u1', on: 'P', kind: 'observation', text: 'walk the list once and remember what I saw' },
      { op: 'idea', id: 'u2', on: 'P', kind: 'counter', text: 'but why??' },
      { op: 'idea', id: 'u3', on: 'P', kind: 'attempt', text: 'def f(a):\n  pass' },
      { op: 'idea', id: 'u4', on: 'P', kind: 'answer', text: 'a table' },
      { op: 'question', id: 'u5', parent: 'P', text: 'why?' }
    ))
    expect(scribeOps({ kind: 'attempt' }, st, 'u1', 'x', 1)).toEqual([{ t: 1, op: 'kind', id: 'u1', kind: 'attempt' }])
    expect(scribeOps({ kind: 'question' }, st, 'u2', 'x', 1)).toEqual([{ t: 1, op: 'kind', id: 'u2', kind: 'observation' }])
    expect(scribeOps({ kind: 'question' }, st, 'u1', 'x', 1)).toEqual([])
    expect(scribeOps({ kind: 'diagram' }, st, 'u1', 'x', 1)).toEqual([])
    expect(scribeOps({ kind: 'check' }, st, 'u3', 'x', 1)).toEqual([])
    expect(scribeOps({ kind: 'check' }, st, 'u4', 'x', 1)).toEqual([])
    expect(scribeOps({ kind: 'observation' }, st, 'u5', 'x', 1)).toEqual([])
    // an answer card is never moved either
    expect(scribeOps({ on: '#u5' }, st, 'u4', 'x', 1)).toEqual([])
  })

  it('on: the problem or an open question, never the parent, never onto itself or below itself', () => {
    const st = derive(ops(
      { op: 'problem', text: 'Two sum.' },
      { op: 'question', id: 'u1', parent: 'P', text: 'sorted?' },
      { op: 'question', id: 'u2', parent: 'u1', text: 'both ends?' },
      { op: 'idea', id: 'u3', on: 'u2', kind: 'observation', text: 'hm' }
    ))
    expect(scribeOps({ on: '#u1' }, st, 'u3', 'x', 1)).toEqual([{ t: 1, op: 'move', id: 'u3', to: 'u1' }])
    expect(scribeOps({ on: 'u2' }, st, 'u3', 'x', 1)).toEqual([])
    expect(scribeOps({ on: 'u3' }, st, 'u3', 'x', 1)).toEqual([])
    expect(scribeOps({ on: 'u1' }, st, 'u1', 'x', 1)).toEqual([])
    expect(scribeOps({ on: 'u2' }, st, 'u1', 'x', 1)).toEqual([]) // a question under itself would hang from nothing
    expect(scribeOps({ on: 'u9' }, st, 'u3', 'x', 1)).toEqual([])
    expect(scribeOps({ on: 'P' }, st, 'u2', 'x', 1)).toEqual([{ t: 1, op: 'move', id: 'u2', to: 'P' }])
  })

  it('links: at most 2, to cards on the board that are not the card or its parent; a question grows from the idea it uses', () => {
    const st = derive(ops(
      { op: 'problem', text: 'Two sum.' },
      { op: 'idea', id: 'u1', on: 'P', kind: 'observation', text: 'a table of seen numbers' },
      { op: 'question', id: 'u2', parent: 'P', text: 'what goes in the table?' },
      { op: 'idea', id: 'u3', on: 'P', kind: 'example', text: '1 2 3' },
      { op: 'idea', id: 'u4', on: 'P', kind: 'observation', text: 'hm' }
    ))
    expect(scribeOps({ links: [{ to: '#P', rel: 'uses' }, { to: 'u4', rel: 'uses' }, { to: 'u9', rel: 'uses' }, { to: 'u1', rel: 'uses' }] }, st, 'u4', 'x', 1)).toEqual([])
    expect(scribeOps({ links: [{ to: 'u1', rel: 'uses' }, { to: 'u3', rel: 'uses' }, { to: 'u2', rel: 'opens' }] }, st, 'u4', 'x', 1))
      .toEqual([{ t: 1, op: 'rel', a: 'u4', b: 'u1', t2: 'uses' }, { t: 1, op: 'rel', a: 'u4', b: 'u3', t2: 'uses' }])
    // opens needs a question; refutes needs an idea → idea; unknown rels are dropped
    expect(scribeOps({ links: [{ to: 'u3', rel: 'opens' }, { to: 'u2', rel: 'refutes' }] }, st, 'u4', 'x', 1)).toEqual([])
    expect(scribeOps({ links: [{ to: 'u3', rel: 'loves' }, { to: 'u2', rel: 'opens' }] }, st, 'u4', 'x', 1)).toEqual([{ t: 1, op: 'rel', a: 'u4', b: 'u2', t2: 'opens' }])
    // a question that uses (or is opened by) an idea beside it grows from it, once; a second link is a plain link
    expect(scribeOps({ links: [{ to: 'u1', rel: 'uses' }, { to: 'u3', rel: 'uses' }] }, st, 'u2', 'x', 1))
      .toEqual([{ t: 1, op: 'from', q: 'u2', from: 'u1' }, { t: 1, op: 'rel', a: 'u2', b: 'u3', t2: 'uses' }])
    // a question never refutes
    expect(scribeOps({ links: [{ to: 'u1', rel: 'refutes' }] }, st, 'u2', 'x', 1)).toEqual([])
    // the same link twice, or one already drawn, is given once
    const drawn = deriveFrom(clone(st), [{ t: 0, op: 'rel', a: 'u4', b: 'u1', t2: 'uses' }])
    expect(scribeOps({ links: [{ to: 'u1', rel: 'uses' }, { to: 'u3', rel: 'uses' }] }, drawn, 'u4', 'x', 1)).toEqual([{ t: 1, op: 'rel', a: 'u4', b: 'u3', t2: 'uses' }])
    expect(scribeOps({ links: [{ to: 'u3', rel: 'uses' }, { to: 'u3', rel: 'uses' }] }, st, 'u4', 'x', 1)).toEqual([{ t: 1, op: 'rel', a: 'u4', b: 'u3', t2: 'uses' }])
  })

  it('links and the move: the parent after the move is the one a link may not name', () => {
    const st = derive(ops(
      { op: 'problem', text: 'Two sum.' },
      { op: 'question', id: 'u1', parent: 'P', text: 'sorted?' },
      { op: 'idea', id: 'u2', on: 'P', kind: 'observation', text: 'hm' }
    ))
    expect(scribeOps({ on: 'u1', links: [{ to: 'u1', rel: 'opens' }] }, st, 'u2', 'x', 1)).toEqual([{ t: 1, op: 'move', id: 'u2', to: 'u1' }])
  })

  it('text: kept only when it keeps the meaning and changes something', () => {
    const st = base()
    expect(scribeOps({ text: 'but 3 3 with target 7 breaks it' }, st, 'u5', 'but 3 3 with target 6 breaks it', 1)).toEqual([])
    expect(scribeOps({ text: ' but 3 3 with target 6 breaks it ' }, st, 'u5', 'but 3 3 with target 6 breaks it', 1)).toEqual([])
    expect(scribeOps({ text: '' }, st, 'u5', 'but 3 3 with target 6 breaks it', 1)).toEqual([])
  })
})

describe('scribeRequest', () => {
  const st = derive(ops(
    { op: 'problem', text: 'Find two numbers that add up to 10.' },
    { op: 'question', id: 'u1', parent: 'P', text: 'What if the list is sorted?' },
    { op: 'question', id: 'u2', parent: 'P', text: 'closed one' },
    { op: 'close', id: 'u2', claim: 'done' },
    { op: 'idea', id: 'u3', on: 'u1', kind: 'observation', text: 'walk from both ends, e.g. $x_i + x_j$' }
  ))
  /** the prototype's own prompt code (app/lantern/lantern.html L926-934), run on the same board */
  const proto = (cardId: string, raw: string, localKind: string, from: string) => {
    const src = readFileSync(join(__dirname, '../../../app/lantern/lantern.html'), 'utf8').split('\n')
    // L926-934: the lines after `async function scribe(` (found by name: the file's line numbers move)
    const at = src.findIndex((l) => l.startsWith('async function scribe('))
    expect(at).toBeGreaterThan(0)
    const body = src.slice(at + 1, at + 10).join('\n')
    expect(body).toMatch(/^\s*const opts=nodes\.filter/)
    expect(body).toMatch(/"why":"at most 8 words on where it went"\}';$/)
    const nodes = st.order.map((id) => ({ ...st.nodes.get(id)! }))
    const n = nodes.find((x) => x.id === cardId)
    const f = new Function('nodes', 'n', 'boardText', 'raw', 'localKind', 'from', body + '\nreturn prompt')
    const p = f(nodes, n, () => boardText(st), raw, localKind, from) as string
    // the one change from the prototype's wording (LOG.md L101): "corrects" is offered, and named in the format
    const a1 = 'never to an idea this line agrees with), "opens"'
    const a2 = '"rel":"uses|refutes|opens"'
    expect(p).toContain(a1)
    expect(p).toContain(a2)
    return p
      .replace(a1, 'never to an idea this line agrees with), "corrects" (the line says that idea was wrong AND gives the fixed version in the same line; "refutes" is for a line that only shows it is wrong), "opens"')
      .replace(a2, '"rel":"uses|refutes|corrects|opens"')
  }
  it('is the prototype\'s prompt, word for word (L927-934), but for the corrects sentence', () => {
    expect(scribeRequest(st, 'u3', 'walk from both ends, e.g. x_i + x_j', 'observation')).toBe(proto('u3', 'walk from both ends, e.g. x_i + x_j', 'observation', 'u1'))
    expect(scribeRequest(st, 'u1', 'what if it is sorted?', 'question')).toBe(proto('u1', 'what if it is sorted?', 'question', 'P'))
    const p = scribeRequest(st, 'u3', 'x', 'observation')
    expect(p).not.toContain('#u3 observation')
    expect(p).toContain('one of #P, #u1.')
    expect(p).toContain('They sent it while on #u1. The page guessed kind: observation.')
  })
})

describe('scribeRuns: which new cards the Scribe tidies', () => {
  const idea = (kind: Kind, text: string): Op => ({ t: 1, op: 'idea', id: 'u9', on: 'P', kind, text })
  it('ideas, questions and answers; not code, a diagram, or a correction the Pen already linked', () => {
    expect(scribeRuns([idea('observation', 'hm')])).toBe(true)
    expect(scribeRuns([idea('answer', 'a table')])).toBe(true)
    expect(scribeRuns([{ t: 1, op: 'question', id: 'u9', parent: 'P', text: 'why?' }])).toBe(true)
    expect(scribeRuns([idea('attempt', 'loop over pairs and test each')])).toBe(true)
    expect(scribeRuns([idea('attempt', 'def f(a):\n  pass')])).toBe(false)
    expect(scribeRuns([idea('diagram', 'draw the list')])).toBe(false)
    expect(scribeRuns([idea('attempt', 'for x in a: pass'), { t: 1, op: 'rel', a: 'u9', b: 'u1', t2: 'corrects' }])).toBe(false)
    expect(scribeRuns([{ t: 1, op: 'problem', text: 'x' }])).toBe(false)
    expect(scribeRuns([{ t: 1, op: 'close', id: 'u1', claim: 'x' }])).toBe(false)
  })
})
