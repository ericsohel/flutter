import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkFig, diagramDesc, drawOps, drawRequest, liveKey, SKIP_CLAUSE, visualLead, visualOps, visualRequest } from '../../src/renderer/agents/visual'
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
      // the op lands under the card's key and derives
      if (!id) continue
      const ops = visualOps(reply, st, id, 1)
      expect(ops).toEqual([{ t: 1, op: 'livefig', key: liveKey(st.nodes.get(id)!), fig: c.fig }])
      deriveFrom(st, ops)
      expect(st.liveFigs[liveKey(st.nodes.get(id)!)]).toEqual(c.fig)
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

  it('the Visualizer\'s prompt is the prototype\'s (L891, with L842\'s skip clause) on the recorded boards', () => {
    let same = 0
    let unworthy = 0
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
      expect(visualRequest(st, id!), 'row ' + r.i).toBe(r.prompt + SKIP_CLAUSE)
      same++
    }
    console.log('Visualizer prompt: same on', same, 'recorded boards; not asked (not worth drawing) on', unworthy)
    expect(same).toBeGreaterThanOrEqual(8)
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
    // an example with an array has its own picture (the Pen gives it one)
    expect(visualRequest(derive([P(), { ...idea('u1', 'For example [2, 7, 11] with target 9', 'example'), fig: autoFig('[2, 7, 11]') } as Op]), 'u1')).toBeNull()
    const drawn = derive([P(), idea('u1', 'Every number has one partner here')])
    deriveFrom(drawn, [{ t: t(), op: 'livefig', key: 'i:u1:Every number has one partner here', fig: fig([label('x')]) as Fig }])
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
    expect(ops).toHaveLength(1)
    const f = (ops[0] as Extract<Op, { op: 'livefig' }>).fig
    expect(f.els.map((e) => (e.t === 'text' ? e.s : e.t))).toEqual(['rect', '2 + 7', 'pair'])
    expect(f.caption).toBe('Each number and its partner.')
    expect(ops[0]).toMatchObject({ t: 5, op: 'livefig', key: 'i:u2:Every number has one partner that makes the target' })
  })

  it('a long label with an off-board number never reaches the caption', () => {
    const st = st0()
    const ops = visualOps(fig([{ t: 'rect', x: 10, y: 50, w: 30, h: 20 }, label('the partner of 2 is 7, and of 4 it is 5'), label('ok 7', 120, 90)]), st, 'u2')
    const f = (ops[0] as Extract<Op, { op: 'livefig' }>).fig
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

  it('a failed drawing falls back to the board\'s own array figure, unless the card already shows it; else nothing', () => {
    const arr = board('draw [2, 7, 11]')
    const ops = drawOps({ skip: true }, arr, 'u1', 1)
    expect(ops).toHaveLength(1)
    expect(ops[0]).toMatchObject({ op: 'fig', id: 'u1', fig: { caption: '[2, 7, 11]' } })
    deriveFrom(arr, ops)
    expect(drawOps(null, arr, 'u1')).toEqual([])
    expect(drawOps('nonsense', board('draw pairs as arcs'), 'u1')).toEqual([])
    expect(drawOps(fig([{ t: 'rect', x: 1, y: 1, w: 9, h: 9 }]), derive([P(), idea('u1', 'not a diagram card')]), 'u1')).toEqual([])
  })
})
