import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { builtinOps, checkFig, diagramDesc, drawOps, drawRequest, mayLead, nextPictureId, pictureCards, pictureOf, proposeOps, samePicture, SKIP_CLAUSE, TASTE_CLAUSE, visualLead, visualOps, visualRequest } from '../../src/renderer/agents/visual'
import { figOf, guardBuiltin, justData, placedFig } from '../../src/renderer/render/figof'
import { boardText } from '../../src/renderer/agents/board'
import { boardNumbers, figIssues, parseReply, worthDrawing } from '../../src/renderer/agents/guards'
import { DRAW_RULES, FIGFMT } from '../../src/renderer/agents/prompts'
import { derive, deriveFrom, isKind } from '../../src/shared/derive'
import { nextId } from '../../src/renderer/pen/place'
import { autoFig } from '../../src/renderer/render/figs'
import type { BoardState, Fig, Kind, Op } from '../../src/shared/types'

interface VRow { i: number; prompt: string; board: string; kind: string | null; idea: string | null; problem: string; truncated: boolean; text: string }
interface DRow { i: number; prompt: string; desc: string | null; board: string | null; problem: string; text: string }
const vrows: VRow[] = JSON.parse(readFileSync(join(__dirname, '../fixtures/calls/visualizer.json'), 'utf8'))
const drows: DRow[] = JSON.parse(readFileSync(join(__dirname, '../fixtures/calls/drawings.json'), 'utf8'))

let T = 0
const t = () => ++T

/**
 * A board rebuilt from the "#id kind on #parent (flags): text" lines of a logged prompt (continuation lines belong
 * to the card above; "it ran and printed" gives the card its output), plus Flutter's last note when the prompt
 * quotes one.
 */
function rebuild(board: string, problem: string, note?: string): BoardState {
  const out: Op[] = []
  const flags: Array<{ id: string; f: string }> = []
  const outs = new Map<string, string>()
  let last: Extract<Op, { op: 'idea' | 'question' | 'problem' }> | null = null
  let ran: string | null = null
  for (const line of board.split('\n')) {
    const m = line.match(/^#(\w+) (problem|question|\w+) ?(?:on #(\w+))?((?: \([^)]*\))*): ([\s\S]*)$/)
    if (!m) {
      const r = line.match(/^ {3}it ran and printed: ([\s\S]*)$/)
      if (r && last && last.op === 'idea') outs.set((ran = last.id), r[1])
      else if (ran) outs.set(ran, outs.get(ran) + '\n' + line)
      else if (last && !/^ {3}\(code, not run yet/.test(line)) last.text = last.text + '\n' + line
      continue
    }
    ran = null
    const [, id, kind, parent, fl, text] = m
    if (id === 'P') out.push((last = { t: t(), op: 'problem', text }))
    else if (kind === 'question') {
      out.push((last = { t: t(), op: 'question', id, parent: parent ?? 'P', text: fl.includes('closed') ? '?' : text }))
      if (fl.includes('closed')) flags.push({ id, f: 'closed:' + text })
    } else {
      out.push((last = { t: t(), op: 'idea', id, on: parent ?? 'P', kind: (isKind(kind) ? kind : 'observation') as Kind, text }))
      for (const f of ['struck out', 'refuted', 'red-penned']) if (fl.includes(f)) flags.push({ id, f })
    }
  }
  if (!out.some((o) => o.op === 'problem')) out.unshift({ t: t(), op: 'problem', text: problem })
  for (const [id, o] of outs) out.push({ t: t(), op: 'out', id, out: o })
  if (note) out.push({ t: t(), op: 'think', at: 'P', text: note })
  const st = derive(out)
  for (const { id, f } of flags) {
    const n = st.nodes.get(id)!
    if (f.startsWith('closed:')) { n.open = false; n.claim = f.slice(7) }
    if (f === 'struck out') n.struck = true
    if (f === 'refuted') n.refuted = true
    if (f === 'red-penned') n.redpen = true
  }
  return st
}

/** the card the Visualizer was asked about: the newest whose text (cut to 600, as the prompt does) is the idea's */
function ideaId(st: BoardState, idea: string): string | null {
  const ids = [...st.order].reverse()
  return ids.find((id) => {
    const n = st.nodes.get(id)!
    const s = String(n.src || n.claim || n.text || '')
    return s === idea || (idea.endsWith('…') && s.startsWith(idea.slice(0, -1)))
  }) ?? null
}

/** what every kept figure must be: elements, no label touching anything, and only numbers the board has */
function sound(f: Fig, st: BoardState): string | null {
  const have = boardNumbers(st)
  if (!f.els.length) return 'empty'
  if (figIssues(f)) return 'issues'
  for (const e of f.els) if (e.t === 'text' && (String(e.s).match(/\d+/g) || []).some((x) => !have.has(x))) return 'label number ' + e.s
  if ((String(f.caption ?? '').match(/\d+/g) || []).some((x) => !have.has(x))) return 'caption number ' + f.caption
  if (f.els.some((e) => e.t === 'text' && String(e.s).length > 32)) return 'long label'
  return null
}

const P = (text = 'Find two numbers in [2, 7, 11, 15] that add up to 9.'): Op => ({ t: t(), op: 'problem', text })
const idea = (id: string, text: string, kind: Kind = 'observation', on = 'P'): Op => ({ t: t(), op: 'idea', id, on, kind, text })
const fig = (els: unknown[], caption?: string, w = 200, h = 100) => ({ w, h, els, ...(caption ? { caption } : {}) })

describe('the Visualizer and drawings on the recorded replies', () => {
  it('all 119 Visualizer and 10 drawing replies parse to figures with no issues, or are rejected with a reason', () => {
    expect(vrows.length).toBe(119)
    expect(drows.length).toBe(10)
    const reasons = new Map<string, number>()
    let kept = 0
    let leaked = 0
    for (const r of vrows) {
      const st = rebuild(r.board, r.problem)
      const id = ideaId(st, r.idea!)
      const reply = parseReply(r.text)
      const c = checkFig(reply, st)
      if ('reason' in c) {
        reasons.set(c.reason.replace(/^\d+ /, 'n '), (reasons.get(c.reason.replace(/^\d+ /, 'n ')) ?? 0) + 1)
        if (id) expect(visualOps(reply, st, id)).toEqual([])
        continue
      }
      kept++
      expect(sound(c.fig, st), 'row ' + r.i).toBeNull()
      const before = (reply as Fig).els.filter((e) => e.t === 'text').length
      if (c.fig.els.filter((e) => e.t === 'text').length < before) leaked++
      // the picture lands as a new diagram card on the line's question, linked to the line with `uses`, and derives
      if (!id) continue
      const ops = visualOps(reply, st, id, 1)
      const pid = nextPictureId(st)
      expect(ops).toEqual([
        { t: 1, op: 'idea', id: pid, on: st.nodes.get(id)!.parent ?? 'P', kind: 'diagram', text: c.fig.caption || 'a picture', fig: c.fig },
        { t: 1, op: 'rel', a: pid, b: id, t2: 'uses' }
      ])
      deriveFrom(st, ops)
      expect(pictureOf(st, id)?.fig).toEqual(c.fig)
    }
    console.log('Visualizer: kept', kept, 'of', vrows.length, '(labels removed in', leaked + '); rejected:', Object.fromEntries(reasons))
    expect(kept + [...reasons.values()].reduce((a, b) => a + b, 0)).toBe(119)
    expect(kept).toBeGreaterThan(40)
    for (const k of reasons.keys()) expect(k).toMatch(/^(not JSON|no els|no elements|skip|every element had an off-board number|n label\(s\) touch a shape or a label)$/)

    const dreasons: string[] = []
    let dkept = 0
    for (const r of drows) {
      const st = rebuild(r.board ?? '#P problem: ' + r.problem, r.problem)
      const id = nextId(st)
      deriveFrom(st, [{ t: t(), op: 'idea', id, on: 'P', kind: 'diagram', text: 'draw ' + r.desc }])
      const c = checkFig(parseReply(r.text), st)
      const ops = drawOps(parseReply(r.text), st, id, 1)
      if ('reason' in c) {
        dreasons.push(c.reason)
        // the fallback: the board's own figure for an array it names, else nothing
        for (const o of ops) expect(o.op === 'fig' && o.fig.els.every((e) => e.t !== 'text' || /^-?\d+$/.test(String(e.s)) || e.s === '')).toBe(true)
        continue
      }
      dkept++
      expect(sound(c.fig, st), 'drawing row ' + r.i).toBeNull()
      expect(ops).toEqual([{ t: 1, op: 'fig', id, fig: { ...c.fig, caption: c.fig.caption || r.desc } }])
    }
    console.log('drawings: kept', dkept, 'of 10; rejected:', dreasons)
    expect(dkept + dreasons.length).toBe(10)
    expect(dkept).toBeGreaterThan(3)
  })

  it('the Visualizer\'s prompt is the prototype\'s (L891, with L842\'s skip clause) on the recorded boards, its first line saying the picture is a card, with the taste rule', () => {
    let same = 0
    let unworthy = 0
    let quiet = 0
    for (const r of vrows) {
      // the prompt as L891 builds it today: with OWN_WORDS and what is still open (the older rows predate both)
      if (r.truncated || !r.prompt.endsWith(FIGFMT) || !r.prompt.includes(DRAW_RULES) || !r.prompt.includes('\nStill open for the learner')) continue
      const note = (r.prompt.match(/\nFlutter just asked them: "([\s\S]*?)"\nYour picture/) || [])[1]
      const st = rebuild(r.board, r.problem, note)
      if (boardText(st) !== r.board) continue // a board the rebuild cannot give back exactly
      const id = ideaId(st, r.idea!)
      expect(id, 'row ' + r.i).not.toBeNull()
      // the prototype asked about an import line too (askLead has no worthDrawing check); the desktop does not (L854)
      if (!worthDrawing(st.nodes.get(id!))) {
        expect(visualRequest(st, id!), 'row ' + r.i).toBeNull()
        unworthy++
        continue
      }
      // the taste rule: code stays quiet (it already is a picture of the idea), and a line the board has its own
      // picture for gets it with no call
      if (!mayLead(st.nodes.get(id!)) || figOf(st, st.nodes.get(id!))) {
        expect(visualRequest(st, id!), 'row ' + r.i).toBeNull()
        quiet++
        continue
      }
      const p = visualRequest(st, id!)!
      const tail = (x: string) => x.slice(x.indexOf('\n'))
      expect(p.startsWith('You are the Visualizer on a learning board where a learner is discovering a solution themselves. Draw their latest idea as one small ink picture on its own card beside it on the board.\n'), 'row ' + r.i).toBe(true)
      expect(tail(p).startsWith(tail(r.prompt)), 'row ' + r.i).toBe(true)
      expect(p.slice(r.prompt.length - r.prompt.indexOf('\n') + p.indexOf('\n'))).toBe(TASTE_CLAUSE + '\nAdd "about": a few words naming what the picture is of (the thing drawn, not what this line says about it).' + SKIP_CLAUSE)
      same++
    }
    console.log('Visualizer prompt: same on', same, 'recorded boards; not asked (not worth drawing) on', unworthy, '; quiet (code, or a picture of the board\'s own) on', quiet)
    // 12 today: the rows that are code, or that the board has its own picture for, are now quiet (the floor was 8
    // before the taste rule)
    expect(same).toBeGreaterThanOrEqual(5)
  })

  it('the drawing prompt is the prototype\'s (L976) on the recorded boards', () => {
    let same = 0
    for (const r of drows) {
      // the prompt as L976 builds it today (the oldest rows predate the board and OWN_WORDS; all but the last predate
      // FIGFMT's layout rules, which are added to what they were sent)
      if (r.board === null || !r.prompt.includes('where they discover the answer themselves')) continue
      const sent = r.prompt.endsWith(FIGFMT) ? r.prompt : r.prompt + FIGFMT.slice(FIGFMT.indexOf(' LAYOUT RULES:'))
      const st = rebuild(r.board, r.problem)
      if (boardText(st) !== r.board) continue
      const id = nextId(st)
      deriveFrom(st, [{ t: t(), op: 'idea', id, on: 'P', kind: 'diagram', text: 'draw ' + r.desc }])
      expect(drawRequest(st, id, diagramDesc('draw ' + r.desc)), 'drawing row ' + r.i).toBe(sent)
      same++
    }
    // 12 today: the rows that are code, or that the board has its own picture for, are now quiet (the floor was 8
    // before the taste rule)
    expect(same).toBeGreaterThanOrEqual(5)
  })
})

describe('the Visualizer', () => {
  const st0 = () => derive([P(), { t: t(), op: 'question', id: 'u1', parent: 'P', text: 'Which pair works?' }, idea('u2', 'Every number has one partner that makes the target', 'conjecture', 'u1')])
  const label = (s: string, x = 20, y = 30) => ({ t: 'text', x, y, s })

  it('asks about the newest idea worth drawing, with the skip clause, what is still open and the board', () => {
    const st = st0()
    const p = visualRequest(st, 'u2')!
    expect(p.startsWith('You are the Visualizer on a learning board')).toBe(true)
    expect(p).toContain('\nThe idea (conjecture): "Every number has one partner that makes the target"\nBoard:\n' + boardText(st) + '\nStill open for the learner')
    expect(p.endsWith(SKIP_CLAUSE)).toBe(true)
  })

  it('is not asked for a short line, an older idea, a counterexample on top, a card with a picture, or one already drawn', () => {
    expect(visualRequest(derive([P(), idea('u1', 'two numbers')]), 'u1')).toBeNull()
    const st = derive([P(), idea('u1', 'Every number has one partner here'), idea('u2', 'And the partner is target minus the number')])
    expect(visualRequest(st, 'u1')).toBeNull()
    expect(visualRequest(st, 'u2')).not.toBeNull()
    expect(visualRequest(derive([P(), idea('u1', 'Every number has one partner here'), idea('u2', '3 and 3 fails for target 6', 'counter')]), 'u2')).toBeNull()
    // an example with an array: the board's own picture (builtinOps, no call)
    expect(visualRequest(derive([P(), idea('u1', 'For example [2, 7, 11] with target 9', 'example')]), 'u1')).toBeNull()
    // code stays quiet
    expect(visualRequest(derive([P(), { ...idea('u1', 'def f(x):\n    return x + 1\nprint(f(2))', 'attempt') }]), 'u1')).toBeNull()
    const drawn = derive([P(), idea('u1', 'Every number has one partner here')])
    deriveFrom(drawn, proposeOps(drawn, 'u1', fig([label('x')]) as Fig, t()))
    expect(pictureOf(drawn, 'u1')).not.toBeNull()
    expect(visualRequest(drawn, 'u1')).toBeNull()
    expect(visualRequest(drawn, 'nope')).toBeNull()
    // a diagram, an answer or a question written since does not take the lead from the idea
    const later = derive([P(), idea('u1', 'Every number has one partner here'), idea('u2', 'draw the pairs', 'diagram'), idea('u3', 'keep a table of the numbers seen', 'answer'),
      { t: t(), op: 'question', id: 'u4', parent: 'P', text: 'Why does it work?' }])
    expect(visualRequest(later, 'u1')).not.toBeNull()
    // nor does a counterexample, a check or a line too short to draw
    const quiet = derive([P(), idea('u1', 'Every number has one partner here'), idea('u2', '3 and 3 fails for target 6', 'counter'), idea('u3', 'it checks out fine', 'check'), idea('u4', 'ok then')])
    expect(visualLead(quiet)).toBe('u1')
    expect(visualRequest(quiet, 'u1')).not.toBeNull()
  })

  it('skip yields no op', () => {
    const st = st0()
    expect(visualOps({ skip: true }, st, 'u2')).toEqual([])
    expect(visualOps(parseReply('{"skip":true}'), st, 'u2')).toEqual([])
    expect(checkFig({ skip: true }, st)).toEqual({ reason: 'skip' })
  })

  it('a figure label with an off-board number is removed', () => {
    const st = st0()
    // 2 and 7 are on the board (the problem); 4 is not; the caption's sentence with 13 goes too
    const reply = fig([{ t: 'rect', x: 10, y: 50, w: 30, h: 20 }, label('2 + 7', 10, 20), label('= 4?', 110, 20), label('pair', 110, 90)], 'Each number and its partner. The answer is 13.')
    const ops = visualOps(reply, st, 'u2', 5)
    expect(ops).toHaveLength(2)
    const f = (ops[0] as Extract<Op, { op: 'idea' }>).fig!
    expect(f.els.map((e) => (e.t === 'text' ? e.s : e.t))).toEqual(['rect', '2 + 7', 'pair'])
    expect(f.caption).toBe('Each number and its partner.')
    expect(ops[0]).toMatchObject({ t: 5, op: 'idea', id: 'v1', on: 'u1', kind: 'diagram', text: 'Each number and its partner.' })
    expect(ops[1]).toEqual({ t: 5, op: 'rel', a: 'v1', b: 'u2', t2: 'uses' })
  })

  it('a long label with an off-board number never reaches the caption', () => {
    const st = st0()
    const ops = visualOps(fig([{ t: 'rect', x: 10, y: 50, w: 30, h: 20 }, label('the partner of 2 is 7, and of 4 it is 5'), label('ok 7', 120, 90)]), st, 'u2')
    const f = (ops[0] as Extract<Op, { op: 'idea' }>).fig!
    expect(f.caption).toBeUndefined()
    expect(f.els).toHaveLength(2)
  })

  it('a reply that is not a figure, or whose labels still collide, or that has nothing left, gives no op', () => {
    const st = st0()
    for (const r of [null, 'text', [], {}, { els: [] }, { els: 'x' }, { els: [1, 'a', null] }]) expect(visualOps(r, st, 'u2')).toEqual([])
    // a label against the left edge, pushed right onto a line by the lint's 2 px margin
    const pushed = fig([{ t: 'line', x1: 13.5, y1: 0, x2: 13.5, y2: 100 }, label('ab', -1, 30)])
    expect(figIssues(pushed as Fig)).toBe(1)
    expect(checkFig(pushed, st)).toEqual({ reason: '1 label(s) touch a shape or a label' })
    expect(visualOps(pushed, st, 'u2')).toEqual([])
    expect(checkFig(fig([label('99')]), st)).toEqual({ reason: 'every element had an off-board number' })
    expect(visualOps(fig([label('ok')]), st, 'gone')).toEqual([])
  })
})

describe('drawings', () => {
  const board = (text: string) => derive([P(), { t: t(), op: 'idea', id: 'u1', on: 'P', kind: 'diagram', text }])

  it('asks with what was asked for, the board without the card\'s own line, OWN_WORDS and DRAW_ASKED', () => {
    const st = board('draw pairs as arcs')
    expect(diagramDesc('draw me the pairs as arcs')).toBe('the pairs as arcs')
    const p = drawRequest(st, 'u1', diagramDesc(st.nodes.get('u1')!.text))
    expect(p).toContain('Draw: "pairs as arcs". Use the learner\'s own words')
    expect(p).toContain('\nBoard:\n#P problem: Find two numbers in [2, 7, 11, 15] that add up to 9.\nReply with only JSON FIG.\n')
    expect(p).not.toContain('#u1 ')
  })

  it('a drawing lands as the card\'s figure, captioned with what was asked when it has no caption; its off-board labels go', () => {
    const st = board('draw pairs as arcs')
    const ops = drawOps(fig([{ t: 'path', d: 'M0 50 C 20 0 40 0 60 50' }, { t: 'text', x: 10, y: 90, s: '2' }, { t: 'text', x: 120, y: 90, s: '6' }]), st, 'u1', 3)
    expect(ops).toEqual([{ t: 3, op: 'fig', id: 'u1', fig: { w: 200, h: 100, els: [{ t: 'path', d: 'M0 50 C 20 0 40 0 60 50' }, { t: 'text', x: 10, y: 90, s: '2' }], caption: 'pairs as arcs' } }])
  })

  it('a failed drawing falls back to the board\'s own figure for what was asked, unless the card already shows one; else nothing', () => {
    // taste sheet row 9: more than the data goes to Claude; the array drawn as cells is only the fallback
    const arr = board('draw [4, 5, 6, 7, 0, 1, 2] as heights')
    const ops = drawOps({ skip: true }, arr, 'u1', 1)
    expect(ops).toHaveLength(1)
    expect(ops[0]).toMatchObject({ op: 'fig', id: 'u1', fig: { caption: '[4, 5, 6, 7, 0, 1, 2] as heights' } })
    deriveFrom(arr, ops)
    expect(drawOps(null, arr, 'u1')).toEqual([])
    // nothing but the data: the array is its own caption
    const only = drawOps(null, board('draw [2, 7, 11]'), 'u1', 1)
    expect(only).toHaveLength(1)
    expect((only[0] as Extract<Op, { op: 'fig' }>).fig.caption).toBeUndefined()
    expect(drawOps('nonsense', board('draw pairs as arcs'), 'u1')).toEqual([])
    expect(drawOps(fig([{ t: 'rect', x: 1, y: 1, w: 9, h: 9 }]), derive([P(), idea('u1', 'not a diagram card')]), 'u1')).toEqual([])
  })
})

describe('drawings are cards (Plan 3 Task 2)', () => {
  const Q = (): Op => ({ t: t(), op: 'question', id: 'u1', parent: 'P', text: 'Which pair works?' })
  const ex = (id: string, text: string): Op => ({ t: t(), op: 'idea', id, on: 'u1', kind: 'example', text })
  const line = (id: string, text: string, kind: Kind = 'observation'): Op => ({ t: t(), op: 'idea', id, on: 'u1', kind, text })
  const box = (x = 10) => ({ t: 'rect', x, y: 10, w: 40, h: 20 })
  const kinds = (st: BoardState) => pictureCards(st).map((n) => n.fig!.kind)

  it('a line with a shape: the board\'s own figure as a new ◫ diagram card on its question, linked with uses; no call', () => {
    const st = derive([P(), Q(), ex('u2', 'nums = [3, 2, 4], target = 6 → [1, 2]')])
    expect(visualRequest(st, 'u2')).toBeNull()
    const ops = builtinOps(st, 'u2', 7)
    expect(ops).toHaveLength(2)
    expect(ops[0]).toMatchObject({ t: 7, op: 'idea', id: 'v1', on: 'u1', kind: 'diagram', text: 'Your example, drawn.', fig: { kind: 'example', about: 'example array 3 2 4' } })
    expect(ops[1]).toEqual({ t: 7, op: 'rel', a: 'v1', b: 'u2', t2: 'uses' })
    deriveFrom(st, ops)
    expect(pictureOf(st, 'u2')?.id).toBe('v1')
    // the example itself carries no figure (the Pen no longer draws one inside it)
    expect(st.nodes.get('u2')!.fig).toBeUndefined()
  })

  it('another kind of figure on the same numbers is a new picture card; the example\'s card keeps its own picture', () => {
    const st = derive([P(), Q(), ex('u2', 'nums = [3, 2, 4], target = 6 → [1, 2]')])
    deriveFrom(st, builtinOps(st, 'u2', 1))
    deriveFrom(st, [line('u3', 'keep a table of every number seen so far')])
    expect(figOf(st, st.nodes.get('u3'))?.about).toBe('memo array 3 2 4')
    const ops = builtinOps(st, 'u3', 2)
    expect(ops[0]).toMatchObject({ op: 'idea', id: 'v2', kind: 'diagram', fig: { kind: 'memo' } })
    expect(ops[1]).toEqual({ t: 2, op: 'rel', a: 'v2', b: 'u3', t2: 'uses' })
    deriveFrom(st, ops)
    expect(st.nodes.get('v1')!.fig!.kind).toBe('example')
    deriveFrom(st, [line('u4', 'sort it first, then walk in from both ends')])
    deriveFrom(st, builtinOps(st, 'u4', 3))
    deriveFrom(st, [line('u5', 'every number has a partner, the complement')])
    deriveFrom(st, builtinOps(st, 'u5', 4))
    expect(kinds(st)).toEqual(['example', 'memo', 'sorted', 'mirror'])
    // each picture card uses the line it came from
    for (const [v, u] of [['v1', 'u2'], ['v2', 'u3'], ['v3', 'u4'], ['v4', 'u5']]) expect(pictureOf(st, u)?.id).toBe(v)
  })

  it('a redraw of the same kind on the same numbers updates that card in place (one fig op and a uses link, on the new line\'s step); an identical one changes nothing', () => {
    const st = derive([P(), Q(), ex('u2', 'nums = [3, 2, 4], target = 6 → [1, 2]')])
    deriveFrom(st, builtinOps(st, 'u2', 1))
    deriveFrom(st, [line('u3', 'keep a table of every number seen so far')])
    deriveFrom(st, builtinOps(st, 'u3', 2))
    expect(samePicture(st, 'Memo  array 3 2 4')?.id).toBe('v2')
    // the same array with another target: the example's picture and the memo picture are each redrawn in place
    deriveFrom(st, [ex('u4', 'nums = [3, 2, 4], target = 7 → [0, 2]')])
    const a = builtinOps(st, 'u4', 3)
    expect(a.map((o) => o.op)).toEqual(['fig', 'rel'])
    expect(a[0]).toMatchObject({ op: 'fig', id: 'v1', fig: { kind: 'example' } })
    expect(a[1]).toEqual({ t: 3, op: 'rel', a: 'v1', b: 'u4', t2: 'uses' })
    deriveFrom(st, a)
    deriveFrom(st, [line('u5', 'a table of what I have seen finds the partner')])
    const b = builtinOps(st, 'u5', 4)
    expect(b[0]).toMatchObject({ op: 'fig', id: 'v2', fig: { kind: 'memo' } })
    deriveFrom(st, b)
    expect(kinds(st)).toEqual(['example', 'memo'])
    expect(proposeOps(st, 'u5', st.nodes.get('v2')!.fig!, 5)).toEqual([])
  })

  it('the Two Sum demo\'s lines in turn: one picture card per kind of figure, none merged', () => {
    const demo = JSON.parse(readFileSync(join(__dirname, '../../resources/demos/two-sum.json'), 'utf8')) as { ops: Op[] }
    // the learner's lines only, without the figures the recording carries, each followed by what the Visualizer
    // proposes from the board's own figures
    const st = derive([])
    for (const o of demo.ops) {
      if (o.op === 'think' || o.op === 'livefig' || o.op === 'fig' || (o.op === 'rel' && o.t2 === 'uses' && o.a.startsWith('v')) || (o.op === 'idea' && o.id.startsWith('v'))) continue
      deriveFrom(st, [o.op === 'idea' ? { ...o, fig: null } : o])
      if (o.op === 'idea') deriveFrom(st, builtinOps(st, o.id, o.t))
    }
    // every picture card made (a closed question folds its cards, so not all are shown at the end)
    const k = [...st.nodes.values()].filter((n) => n.id.startsWith('v')).map((n) => n.fig!.kind)
    expect(k).toEqual(['example', 'sorted', 'mirror', 'memo'])
  })

  it('run-5 (climbing stairs) has no data for the board\'s own figures: no picture card from them', () => {
    const run5 = JSON.parse(readFileSync(join(__dirname, '../fixtures/run-5.json'), 'utf8')) as { ops: Op[] }
    const st = derive([])
    for (const o of run5.ops) {
      if (o.op === 'livefig' || o.op === 'fig') continue
      deriveFrom(st, [o])
      if (o.op === 'idea') expect(builtinOps(st, o.id, o.t)).toEqual([])
    }
  })

  it('no reveal: with no answer written, memo and mirror show no pair and no target − x number; once written, they may', () => {
    const st = derive([P('Find two numbers that add up to a target.'), Q(), ex('u2', 'nums = [3, 5, 2, 8], target = 10')])
    deriveFrom(st, [line('u3', 'keep a table of every number seen so far')])
    const memo = figOf(st, st.nodes.get('u3'))!
    expect(memo.kind).toBe('memo')
    expect(memo.els.some((e) => e.t === 'rect' && e.hl)).toBe(false)
    expect(memo.caption).toBe('One walk, remembering where each value was.')
    const shown = (f: Fig) => [f.caption ?? '', ...f.els.filter((e) => e.t === 'text').map((e) => String((e as { s: unknown }).s))].join(' ')
    expect(shown(memo)).not.toMatch(/\b(7|5|8)\b.*finds|asks the table for/)
    deriveFrom(st, [line('u4', 'every number has a partner, the complement')])
    const mirror = figOf(st, st.nodes.get('u4'))!
    expect(mirror.kind).toBe('mirror')
    expect(mirror.els.some((e) => e.t === 'path' && e.hl)).toBe(false)
    expect(mirror.caption).not.toMatch(/meet/)
    // no number the board lacks (t − x: 7, 5 is on the board, 8 is; 7 is not)
    expect(shown(mirror)).not.toMatch(/\b7\b/)
    expect(shown(memo)).not.toMatch(/\b7\b/)
    // the learner writes the answer: the pair may show
    deriveFrom(st, [{ t: t(), op: 'idea', id: 'u5', on: 'P', kind: 'answer', text: '2 and 8 add up to 10' }])
    expect(figOf(st, st.nodes.get('u3'))!.els.some((e) => e.t === 'rect' && e.hl)).toBe(true)
    expect(figOf(st, st.nodes.get('u4'))!.els.some((e) => e.t === 'path' && e.hl)).toBe(true)
  })

  it('no reveal: a mirror with no answer written draws no dashed rings either (which partners are missing names the pair)', () => {
    const st = derive([P('Find two numbers that add up to a target.'), Q(), ex('u2', 'nums = [3, 5, 2, 8], target = 10')])
    deriveFrom(st, [line('u4', 'every number has a partner, the complement')])
    const mirror = figOf(st, st.nodes.get('u4'))!
    expect(mirror.kind).toBe('mirror')
    expect(mirror.els.some((e) => e.t === 'circle')).toBe(false)
    expect(mirror.caption ?? '').not.toMatch(/[Rr]ings/)
    deriveFrom(st, [{ t: t(), op: 'idea', id: 'u5', on: 'P', kind: 'answer', text: '2 and 8 add up to 10' }])
    expect(figOf(st, st.nodes.get('u4'))!.els.some((e) => e.t === 'circle' && e.dash)).toBe(true)
  })

  it('guardBuiltin allows an index into the array cells only: a table box is not a cell', () => {
    const st = derive([P('Find two numbers that add up to a target.'), Q(), ex('u2', 'nums = [1, 1], target = 9')])
    const cell = (x: number) => ({ t: 'rect' as const, x, y: 6, w: 30, h: 26 })
    const f: Fig = {
      w: 120, h: 80,
      els: [cell(6), cell(36), { t: 'rect', x: 10, y: 50, w: 70, h: 22 }, { t: 'text', x: 20, y: 46, s: 1, mono: 1 }, { t: 'text', x: 60, y: 66, s: '2 → 0', mono: 1 }]
    }
    const g = guardBuiltin(f, st)!
    const texts = g.els.filter((e) => e.t === 'text').map((e) => String((e as { s: unknown }).s))
    // 1 is an index into the two cells; 2 is not (the box would have made it one)
    expect(texts).toEqual(['1'])
  })

  it('a built-in caption sentence with a number the board does not have goes (memo: "asks the table for 9")', () => {
    const st = derive([P('Find two numbers that add up to a target.'), Q(), ex('u2', 'nums = [3, 5, 1], target = 10')])
    deriveFrom(st, [line('u3', 'keep a table of every number seen so far')])
    const f = figOf(st, st.nodes.get('u3'))!
    expect(f.caption ?? '').not.toMatch(/9/)
  })

  it('a new picture is a new card: another array, or a figure that names no subject', () => {
    const st = derive([P(), Q(), ex('u2', 'nums = [3, 2, 4], target = 6 → [1, 2]')])
    deriveFrom(st, builtinOps(st, 'u2', 1))
    deriveFrom(st, [ex('u3', 'nums = [3, 3], target = 6 → [0, 1]')])
    const ops = builtinOps(st, 'u3', 2)
    expect(ops[0]).toMatchObject({ op: 'idea', id: 'v2', kind: 'diagram', fig: { about: 'example array 3 3' } })
    deriveFrom(st, ops)
    // Claude's figure with no `about` is always a new card; one with an about it repeats is that picture
    deriveFrom(st, [line('u4', 'the steps grow like a staircase of climbs', 'conjecture')])
    const a = visualOps(fig([box()]), st, 'u4', 3)
    expect(a[0]).toMatchObject({ op: 'idea', id: 'v3' })
    deriveFrom(st, visualOps({ ...fig([box()]), about: 'the staircase' }, st, 'u4', 4))
    const v4 = pictureCards(st).pop()!
    expect(v4.fig!.about).toBe('the staircase')
    expect(visualOps({ ...fig([box(30)]), about: 'The staircase' }, st, 'u4', 5)).toEqual([{ t: 5, op: 'fig', id: v4.id, fig: expect.objectContaining({ about: 'The staircase' }) }])
  })

  it('a line with no shape gets no drawing: no built-in, and the Visualizer\'s skip leaves the board still', () => {
    const st = derive([P(), Q(), line('u2', '1,2,3... so is it just n ways? feels too easy', 'conjecture')])
    expect(builtinOps(st, 'u2', 1)).toEqual([])
    const p = visualRequest(st, 'u2')!
    expect(p).toContain(TASTE_CLAUSE)
    expect(p.endsWith(SKIP_CLAUSE)).toBe(true)
    expect(visualOps({ skip: true }, st, 'u2')).toEqual([])
  })

  it('"draw …" uses the board\'s own figure at once only when it asks for nothing but data (taste sheet row 9 goes to Claude)', () => {
    expect(justData('[1, 2, 3]')).toBe(true)
    expect(justData('the array [2, 7, 11, 15] with target = 9 → [0, 1]')).toBe(true)
    expect(justData('[4,5,6,7,0,1,2] as heights')).toBe(false)
    expect(justData('[4,5,6,7,0,1,2] as heights: climbing then the cliff down to 0, with lo mid hi marked')).toBe(false)
    expect(justData('[2, 7, 11] with pointers')).toBe(false)
    expect(justData('the seen table')).toBe(false)
    const st = derive([P(), Q()])
    expect(placedFig(st, '[1, 2, 3]')).not.toBeNull()
    expect(placedFig(st, '[4,5,6,7,0,1,2] as heights')).toBeNull()
  })

  it('the prompt lists the pictures already on the board by their about; an about with an off-board number is dropped', () => {
    const st = derive([P(), Q(), ex('u2', 'nums = [3, 2, 4], target = 6 → [1, 2]')])
    deriveFrom(st, builtinOps(st, 'u2', 1))
    deriveFrom(st, [line('u3', 'the numbers line up like steps going upward each time', 'conjecture')])
    const p = visualRequest(st, 'u3')!
    expect(p).toContain('use its about exactly and it is redrawn in place:\n- "example array 3 2 4"')
    const c = checkFig({ ...fig([box()]), about: 'the 99 bottles' }, st)
    expect('fig' in c).toBe(true)
    expect('fig' in c ? c.fig.about : 'none').toBeUndefined()
  })
})

describe('a "draw …" drawn at once (Plan 3 Task 2, fix round 1)', () => {
  it('keeps every number the learner is writing in that line, though the board does not have it yet', () => {
    const st = derive([P('Find two numbers that add up to a target.')])
    const f = placedFig(st, '[2, 7, 11, 15]')!
    expect(f.els.filter((e) => e.t === 'text' && (e as { mono?: unknown }).mono).map((e) => String((e as { s: unknown }).s))).toEqual(['2', '7', '11', '15'])
  })
})
