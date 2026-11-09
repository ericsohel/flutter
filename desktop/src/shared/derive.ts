import type { BoardNode, BoardState, Kind, Link, LinkType, Op, Red, Shape } from './types'

// enum-like fields come from the coach model and from disk: only known values reach the state
const KINDS: readonly string[] = ['answer', 'example', 'observation', 'conjecture', 'attempt', 'check', 'counter', 'reframing', 'diagram']
const SHAPES: readonly string[] = ['fan', 'chain', 'stack', 'split']
const LINK_TYPES: readonly string[] = ['serves', 'sub', 'uses', 'refutes', 'corrects', 'opens']
export const isKind = (k: unknown): k is Kind => typeof k === 'string' && KINDS.includes(k)
export const isShape = (k: unknown): k is Shape => typeof k === 'string' && SHAPES.includes(k)
export const isLinkType = (k: unknown): k is LinkType => typeof k === 'string' && LINK_TYPES.includes(k)

const CODE_START =
  /^(def |class \w+\s*[:(]|for |while |print\(|return |import |from [\w.]+ import |@\w|let |const |function )/

/** Code is code by its shape (ported from the prototype's isCode). */
export const isCode = (t: string): boolean => /\n/.test(t) || CODE_START.test(t)

/** a code card's language, by its shape (the prototype's isJs, L678): JavaScript when it looks like it and has no
 *  Python `def` or `print(`; else Python. Not stored: the same source always runs the same way */
export const langOf = (src: string): 'py' | 'js' =>
  /=>|console\.|\b(let|const|var|function)\s/.test(src) && !/\bdef\s|\bprint\(/.test(src) ? 'js' : 'py'

/**
 * The board is an op log; this folds it into the board state.
 * Pure, and never throws: an op that references a missing id (or is unknown) is skipped.
 */
export function derive(ops: Op[]): BoardState {
  return deriveFrom({ nodes: new Map(), order: [], links: [], notes: [], phase: 'gathering', liveFigs: {} }, ops)
}

/** fold more ops into `s` (changed in place): `derive(a.concat(b))` equals `deriveFrom(derive(a), b)` */
export function deriveFrom(s: BoardState, ops: Op[]): BoardState {
  for (const o of ops) {
    try {
      apply(s, o)
    } catch {
      // a malformed op never breaks the board
    }
  }
  return s
}

/** a card's own check red pens that still fail (a later pass on the same card takes one back) */
function ownFails(reds: Red[]): boolean {
  const live = new Set<string>()
  for (const r of reds) {
    if (r.ok) live.delete(r.from)
    else live.add(r.from)
  }
  return live.size > 0
}

function add(s: BoardState, n: BoardNode): BoardNode {
  s.nodes.set(n.id, n)
  s.order.push(n.id)
  return n
}

function addLink(s: BoardState, l: Link): void {
  s.links.push(l)
}

function apply(s: BoardState, o: Op): void {
  const get = (id: string) => s.nodes.get(id)
  switch (o.op) {
    case 'problem': {
      if (get('P')) return
      add(s, { id: 'P', type: 'P', text: o.text, vis: true })
      s.phase = 'gathering'
      return
    }
    case 'restate': {
      const P = get('P')
      if (P) P.text = o.text
      return
    }
    case 'question': {
      const p = get(o.parent) ?? get('P')
      if (!p || get(o.id)) return
      add(s, { id: o.id, type: 'q', parent: p.id, text: o.text, open: true, vis: true })
      addLink(s, { a: o.id, b: p.id, t: 'sub' })
      return
    }
    case 'idea': {
      const q = get(o.on) ?? get('P')
      if (!q || get(o.id)) return
      const code = o.kind === 'attempt' && isCode(o.text)
      const n: BoardNode = { id: o.id, type: 'i', parent: q.id, text: o.text, vis: true }
      if (typeof o.t === 'number') n.t = o.t
      if (isKind(o.kind)) n.kind = o.kind // an unknown kind is dropped
      if (code) n.src = o.text
      if (o.fig) n.fig = o.fig
      add(s, n)
      addLink(s, { a: o.id, b: q.id, t: 'serves' })
      return
    }
    case 'rel': {
      const a = get(o.a)
      const b = get(o.b)
      if (!isLinkType(o.t2)) return
      if (!a || !b || s.links.some((l) => l.a === o.a && l.b === o.b && l.t === o.t2)) return
      addLink(s, { a: o.a, b: o.b, t: o.t2 })
      if (o.t2 === 'refutes' && b.type === 'i') b.refuted = true
      if (o.t2 === 'corrects' && b.type === 'i') {
        b.corrected = true
        // a new version of a code card (the editor, Plan 3 Task 4a): the old one folds behind it, with its own
        // earlier versions. A struck card is the red pen's correction, shown as it was (and see `strike`)
        if (a.type === 'i' && a.src != null && b.src != null && b.vis && !b.struck && !b.versionOf) {
          a.versions = [...(a.versions ?? []), ...(b.versions ?? []), b.id]
          b.vis = false
          b.versionOf = a.id
        }
      }
      return
    }
    case 'sig': {
      const n = get(o.id)
      if (n) n.sig = o.ch
      return
    }
    case 'strike': {
      const n = get(o.id)
      if (!n) return
      n.struck = true
      // the red pen's correction (place.ts, and recordings) writes `rel corrects` and then strikes the old attempt in
      // the same instant: that is a struck card, shown, not a folded version
      const v = n.versionOf ? get(n.versionOf) : undefined
      if (v) {
        const mine = new Set([n.id, ...(n.versions ?? [])])
        v.versions = v.versions?.filter((x) => !mine.has(x))
        if (!v.versions?.length) delete v.versions
        n.vis = true
        delete n.versionOf
      }
      return
    }
    case 'close': {
      const q = get(o.id)
      if (!q || !q.open) return
      q.open = false
      q.claim = o.claim
      q.sig = ''
      const ks: BoardNode[] = []
      const walk = (pid: string) => {
        for (const k of s.nodes.values()) {
          if (k.parent === pid && k.vis && k.type === 'i') {
            ks.push(k)
            walk(k.id)
          }
        }
      }
      walk(o.id)
      q.folded = ks.map((k) => k.id)
      for (const k of ks) k.vis = false
      return
    }
    case 'suggest':
    case 'run':
      // transient prompts / actions: no lasting state. A run's `running…` is the page's own (render/cards.ts
      // setRunning), never derived: a stored or replayed `run` shows nothing until its `out`
      return
    case 'think': {
      const n = get(o.at) ?? get('P')
      if (!n) return
      const note: (typeof s.notes)[number] = { at: n.id, text: o.text, t: o.t }
      if (o.tone) note.tone = o.tone
      if (o.red) note.red = true
      if (o.fig) note.fig = o.fig
      s.notes.push(note)
      return
    }
    case 'redpen': {
      const n = get(o.id)
      if (!n) return
      const text = typeof o.text === 'string' ? o.text : ''
      if (typeof o.from === 'string') {
        // one of the learner's own checks, run on their code (Plan 3 Task 3): what ran and what it gave are in the op
        const r: Red = { from: o.from, test: String(o.test ?? ''), result: String(o.result ?? ''), line: String(o.line ?? ''), t: o.t }
        if (typeof o.want === 'string') r.want = o.want
        if (o.ok) r.ok = true
        n.reds = [...(n.reds ?? []), r]
        s.reds = (s.reds ?? 0) + 1
        if (o.ok) {
          // a later version passes it: a plain note, and this card is red only for what still fails on it
          n.redpen = !!n.redl?.length || ownFails(n.reds)
          if (text) s.notes.push({ at: n.id, text, t: o.t })
          return
        }
      } else if (typeof o.line === 'string' && o.line.trim()) {
        n.redl = [...(n.redl ?? []), o.line]
      }
      n.redpen = true
      s.notes.push({ at: n.id, text, tone: 'red pen', red: true, t: o.t })
      return
    }
    case 'out': {
      const n = get(o.id)
      if (!n) return
      n.out = o.out
      n.err = !!o.err
      if (typeof o.t === 'number') n.ranAt = o.t
      return
    }
    case 'text': {
      const n = get(o.id)
      if (!n) return
      // a code card's text is its code: a small fix (place.ts placeFix, Plan 3 Task 4b) updates it in place; words
      // (the Scribe's tidying) never replace code
      if (n.src != null) {
        if (!isCode(o.text)) return
        n.src = o.text
        n.text = o.text
        return
      }
      n.orig = n.orig ?? n.text
      n.text = o.text
      return
    }
    case 'move': {
      const n = get(o.id)
      const q = get(o.to)
      if (!n || !q || q.id === n.parent || q.id === n.id) return
      const old = n.parent
      n.parent = q.id
      for (const l of s.links) if (l.a === n.id && l.b === old && (l.t === 'serves' || l.t === 'sub')) l.b = q.id
      return
    }
    case 'kind': {
      const n = get(o.id)
      if (n && n.type === 'i' && isKind(o.kind)) n.kind = o.kind
      return
    }
    case 'shape': {
      const n = get(o.q)
      if (!n || !isShape(o.shape)) return
      n.shape = o.shape
      n.order = o.order && o.order.length ? [...o.order] : undefined
      n.against = o.against && o.against.length ? [...o.against] : undefined
      if (o.mine) n.shapeMine = true
      return
    }
    case 'fig': {
      const n = get(o.id)
      if (n) n.fig = o.fig
      return
    }
    case 'livefig':
      s.liveFigs[o.key] = o.fig
      return
    case 'from': {
      const q = get(o.q)
      const f = get(o.from)
      if (!q || !f || q.type !== 'q' || f.type !== 'i' || f.parent !== q.parent || q.from === o.from) return
      q.from = o.from
      s.links = s.links.filter((l) => !((l.a === q.id && l.b === f.id) || (l.a === f.id && l.b === q.id)))
      return
    }
    case 'phase':
      s.phase = o.p
      return
    default:
      return // unknown op: skip
  }
}
