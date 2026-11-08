/**
 * The layout engine: a pure port of the prototype's tuned layout (app/lantern/lantern.html:
 * anchorOf, own, hangAt, freeAngle, slots, step, solve). It returns target positions only;
 * drawing, springs and the DOM live elsewhere. No randomness, no clock: the same input and
 * `prev` always give the same output.
 * On top of the prototype (the approved graph-shape proposal, app/shape-review): `flow` lays a question's ideas by
 * what builds on what, and `polish` moves each free question, with its cluster, to the best-scoring spot around its
 * anchor (`boardCost`).
 */
import type { Kind, Link, Shape } from '../../shared/types'
import { against as againstOf, localShape } from './shapes'

export interface LNode {
  id: string
  type: 'P' | 'q' | 'i'
  parent?: string
  from?: string
  kind?: Kind
  struck?: boolean
  refuted?: boolean
  open?: boolean
  vis: boolean
  shape?: Shape
  order?: string[]
  against?: string[]
  /** sticky side a question's ideas grow toward; returned by `solve`, pass it back next time */
  side?: 1 | -1
  w: number
  h: number
  x?: number
  y?: number
  pinned?: boolean
}

export interface LayoutInput {
  nodes: LNode[]
  viewport: { w: number; h: number; margin: number }
  /** the board's links: `localShape` (when a question has no shape yet) and the split's failed side read them */
  links?: Link[]
}

type XY = { x: number; y: number }

interface N {
  id: string
  type: 'P' | 'q' | 'i'
  parent?: string
  from?: string
  kind?: Kind
  struck?: boolean
  refuted?: boolean
  w: number
  h: number
  fixed: boolean
  pinned: boolean
  x: number
  y: number
  vx: number
  vy: number
  placed: boolean
  slot: XY | null
  side?: 1 | -1
  /** the side given (or kept from prev) before this solve */
  side0?: 1 | -1
  /** the caller asked for a side other than the last solve's: it holds, even where another spot would score better */
  sideAsked?: boolean
  shape?: Shape
  order: string[] | null
  againstSet: Set<string> | null
  /** its ideas are laid in rows (chain, stack, split, or a fan of 4+) */
  rows?: boolean
  /** visible ideas of this node, in input order */
  ideas: N[]
  /** visible children of any type */
  kids: N[]
}

interface S {
  all: Map<string, N>
  vis: N[]
  links: Link[]
  perMax: number
  P?: N
  /** every input node, visible or not (hidden parents are walked through) */
  inputs: Map<string, LNode>
}

const PI = Math.PI
/** the prototype's `moving`: a card farther than this from its slot is still travelling to it */
const TRAVEL = 40
const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, +v || 0))
const ext = (n: { w: number; h: number }, ux: number, uy: number) => (Math.abs(ux) * n.w) / 2 + (Math.abs(uy) * n.h) / 2

/** Every visible node's anchor is visible; a hidden parent passes the role up to its nearest visible ancestor (or P). */
function visParent(S: S, n: N): N | undefined {
  let id = n.parent
  for (let g = 0; id && g < 50; g++) {
    const p = S.all.get(id)
    if (p && p.placed) return p
    id = (p ?? S.inputs.get(id))?.parent
  }
  return n.type === 'P' ? undefined : S.P && S.P !== n ? S.P : undefined
}

/** a question hangs from the idea it grew out of (its origin), not from wherever its question has free space */
function anchorOf(S: S, n: N): N | undefined {
  const f = n.type === 'q' && n.from ? S.all.get(n.from) : undefined
  return f && f.placed ? f : visParent(S, n)
}
const hung = (S: S, n: N) => n.type === 'q' && anchorOf(S, n)?.type === 'i'
/** a card never pushes its own question (or the question hung from it): that loop made whole branches drift away */
const own = (c: N, q: N) => c.parent === q.id || q.from === c.id
function upOf(S: S, c: N): N[] {
  const out: N[] = []
  let x: N | undefined = c
  let g = 0
  while (x && g++ < 40) {
    const p: N | undefined = x.type === 'q' ? anchorOf(S, x) : visParent(S, x)
    if (!p || out.includes(p)) break
    out.push(p)
    x = p
  }
  return out
}
/** an overlap between a card in a shape and another question: that question steps aside, unless fixed, the card's own, or above it */
const yields = (S: S, q: N, c: N) => !q.fixed && !own(c, q) && !upOf(S, c).includes(q)

function hangAt(S: S, n: N, p: N): XY {
  const g = (p.parent ? S.all.get(p.parent) : undefined) ?? S.P
  if (!g) return { x: p.x, y: p.y + ext(p, 0, 1) + ext(n, 0, 1) + 48 }
  // p sits in a row of its question's ideas: the question grown from it carries on along the branch, sideways in
  // the direction the rows grow (g's sticky side); if the next card of the row is there, it hangs past the far edge
  // of p's column, away from the divide (split's holding side: up; every other row: down, the way rows wrap).
  // It never turns back toward g or the row g sits in. (The prototype took the line's direction from g's anchor
  // angle, from before rows were laid wide-before-tall; for the problem's own ideas that hung a question into the
  // next card of the problem's row, and the pressed jam that followed never came to rest.)
  if (p.slot && g.rows && g.side) {
    const side = g.side
    const sibs = g.ideas.filter((k) => k !== p && k.slot)
    const ps = p.slot
    const taken = sibs.some((k) => Math.abs(k.slot!.y - ps.y) < 1 && (k.slot!.x - ps.x) * side > 0)
    if (!taken) return { x: p.x + side * (ext(p, 1, 0) + ext(n, 1, 0) + 48), y: p.y }
    const v = ps.y < g.y - 1 ? -1 : 1
    let far = ext(p, 0, 1)
    for (const k of sibs) {
      const ks = k.slot!
      if (Math.abs(ks.x - ps.x) >= (k.w + p.w) / 2 || (ks.y - ps.y) * v <= 0) continue
      far = Math.max(far, (ks.y - ps.y) * v + ext(k, 0, 1))
    }
    return { x: p.x, y: p.y + v * (far + 48 + ext(n, 0, 1)) }
  }
  let ux = p.x - g.x
  let uy = p.y - g.y
  const ud = Math.hypot(ux, uy) || 1
  ux /= ud
  uy /= ud
  const R = ext(p, ux, uy) + ext(n, ux, uy) + 48
  return { x: p.x + ux * R, y: p.y + uy * R }
}

function freeAngle(S: S, p: N, away: number | null): number {
  const used: number[] = []
  for (const n of S.vis) {
    if (n === p || !n.placed) continue
    if (n.parent === p.id || n.id === p.parent) used.push(Math.atan2(n.y - p.y, n.x - p.x))
  }
  let best = away ?? 0
  let score = -1
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * PI * 2
    let m = PI
    for (const u of used) {
      let d = Math.abs(a - u) % (2 * PI)
      d = Math.min(d, 2 * PI - d)
      m = Math.min(m, d)
    }
    if (away != null) {
      let d = Math.abs(a - away) % (2 * PI)
      d = Math.min(d, 2 * PI - d)
      m -= d * 0.35
    }
    m -= Math.abs(Math.sin(a)) * 0.6 // wide before tall: left and right have more room than up and down
    if (m > score) {
      score = m
      best = a
    }
  }
  return best
}


/** ideas of one question laid out by what builds on what: each thread of ideas that use one another reads outward
 * (an idea one column past what it uses, in the same row when it can), threads and loose ideas are packed in shelves,
 * wide before tall. Returns false when no idea uses a sibling (then the plain rows stay). */
const DEP = new Set(['uses', 'refutes', 'corrects'])
/** every ordering of `xs`, the given order first */
function orders<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs]
  const out: T[][] = []
  xs.forEach((x, i) => { for (const rest of orders([...xs.slice(0, i), ...xs.slice(i + 1)])) out.push([x, ...rest]) })
  return out
}
function flow(S: S, q: N, ord: N[], ux: number, E0: number, G: number, sg = 0): boolean {
  if (!ord.length) return false
  const ids = new Map(ord.map((k, i) => [k.id, i]))
  const deps = ord.map(() => [] as number[])
  for (const l of S.links) {
    if (!DEP.has(l.t)) continue
    const a = ids.get(l.a), b = ids.get(l.b)
    if (a === undefined || b === undefined || a === b) continue
    if (!deps[a].includes(b)) deps[a].push(b)
  }
  if (!deps.some((d) => d.length)) return false
  // layers, with cycles broken by written order (a later idea never sits before what it uses)
  const layer = ord.map(() => 0)
  for (let it = 0; it < ord.length; it++) {
    let ch = false
    for (let i = 0; i < ord.length; i++)
      for (const j of deps[i]) if (j < i || layer[j] < ord.length) { const v = layer[j] + 1; if (v > layer[i] && v < ord.length) { layer[i] = v; ch = true } }
    if (!ch) break
  }
  // threads: connected parts
  const comp = ord.map((_, i) => i)
  const find = (i: number): number => (comp[i] === i ? i : (comp[i] = find(comp[i])))
  deps.forEach((d, i) => d.forEach((j) => { comp[find(i)] = find(j) }))
  const groups = new Map<number, number[]>()
  ord.forEach((_, i) => { const r = find(i); (groups.get(r) ?? groups.set(r, []).get(r)!).push(i) })
  type Block = { items: number[]; col: number[]; row: number[]; cols: number; rows: number }
  const blocks: Block[] = []
  for (const items of groups.values()) {
    const base = Math.min(...items.map((i) => layer[i]))
    const col = new Map<number, number>(), row = new Map<number, number>()
    const taken = new Set<string>()
    let rows = 0
    // layer by layer: an idea takes the row of the first thing it uses, or the nearest free row below it. Within a
    // layer the ideas take their rows in the order that keeps the links shortest (fewest rows between an idea and
    // what it uses; written order breaks ties), so the idea that builds on the most sits level with it and the
    // others stack beside it
    const place = (i: number, c: number, take: Set<string>, rw: Map<number, number>): number => {
      const want = deps[i].filter((j) => rw.has(j)).map((j) => rw.get(j)!)
      let r = want.length ? Math.min(...want) : rows
      while (take.has(c + ':' + r)) r++
      take.add(c + ':' + r); rw.set(i, r)
      return want.reduce((s, w) => s + Math.abs(w - r), 0)
    }
    // knots: on a rough grid of the block (q beside its first column), the lines drawn so far that cross each other
    // or run through a card. A line through a card must bend round it, and the bend is where knots come from.
    const pw = Math.max(...items.map((i) => 2 * ext(ord[i], 1, 0))) + G
    const ph = Math.max(...items.map((i) => 2 * ext(ord[i], 0, 1))) + G
    const qx = -(E0 + pw / 2), qy = sg ? -ph / 2 : 0
    const knots = (cl: Map<number, number>, rw: Map<number, number>): number => {
      const at = (i: number) => ({ x: cl.get(i)! * pw, y: rw.get(i)! * ph, w: ord[i].w, h: ord[i].h })
      const placed = items.filter((i) => rw.has(i))
      const lines: [number, number][] = []
      for (const i of placed) {
        const ds = deps[i].filter((j) => rw.has(j))
        if (!deps[i].length) lines.push([i, -1]) // a root keeps its line to the question
        for (const j of ds) lines.push([i, j])
      }
      const pt = (i: number) => (i < 0 ? { x: qx, y: qy, w: q.w, h: q.h } : at(i))
      let k = 0
      for (const [a, b] of lines) {
        const A = pt(a), B = pt(b)
        for (const n of placed) {
          if (n === a || n === b) continue
          const C = at(n)
          for (let t = 0.12; t < 0.9; t += 0.06) {
            const x = A.x + (B.x - A.x) * t, y = A.y + (B.y - A.y) * t
            // a line that only clips a corner bends a little round it; one through the middle of a card is a knot
            if (Math.abs(x - C.x) < C.w / 2 && Math.abs(y - C.y) < C.h * 0.375) { k++; break }
          }
        }
      }
      for (let u = 0; u < lines.length; u++)
        for (let v = u + 1; v < lines.length; v++) {
          const [a, b] = lines[u], [c, d] = lines[v]
          if (a === c || a === d || b === c || b === d) continue
          if (crosses(pt(a), pt(b), pt(c), pt(d))) k++
        }
      return k
    }
    const layers = [...new Set(items.map((i) => layer[i]))].sort((a, b) => a - b)
    for (const L of layers) {
      const here = items.filter((i) => layer[i] === L).sort((a, b) => a - b)
      const c = L - base
      let best = here, bestCost = Infinity
      // a wide layer (rare) is not searched: the idea that builds on the most goes first. A stacked column takes the
      // order with the fewest knots, then the shortest links
      const tries = here.length <= 4 ? orders(here) : [here.slice().sort((a, b) => deps[b].length - deps[a].length || a - b)]
      for (const p of tries) {
        const take = new Set(taken), rw = new Map(row), cl = new Map(col)
        let cost = 0
        for (const i of p) { cost += place(i, c, take, rw); cl.set(i, c) }
        if (here.length > 1) cost += 1000 * knots(cl, rw)
        if (cost < bestCost) { bestCost = cost; best = p }
      }
      for (const i of best) { place(i, c, taken, row); col.set(i, c); rows = Math.max(rows, row.get(i)! + 1) }
    }
    const cols = Math.max(...items.map((i) => col.get(i)!)) + 1
    blocks.push({ items, col: items.map((i) => col.get(i)!), row: items.map((i) => row.get(i)!), cols, rows })
  }
  // threads first (the biggest first), loose ideas after, in written order
  blocks.sort((a, b) => (b.items.length > 1 ? 1 : 0) - (a.items.length > 1 ? 1 : 0) || (a.items.length > 1 ? b.items.length - a.items.length : 0) || a.items[0] - b.items[0])
  const limit = Math.max(S.perMax, ...blocks.map((b) => b.cols))
  // shelves: blocks side by side along u until the shelf is `limit` columns wide
  const shelves: Block[][] = []
  let cur: Block[] = [], used = 0
  for (const b of blocks) {
    if (cur.length && used + b.cols > limit) { shelves.push(cur); cur = []; used = 0 }
    cur.push(b); used += b.cols
  }
  if (cur.length) shelves.push(cur)
  const CW = (i: number) => ext(ord[i], 1, 0), RH = (i: number) => ext(ord[i], 0, 1)
  // shelf heights and positions, centred on the question like the plain rows
  const shelfH = shelves.map((sh) => Math.max(...sh.map((b) => {
    const hs = Array.from({ length: b.rows }, (_, r) => Math.max(0, ...b.items.filter((_, t) => b.row[t] === r).map((i) => 2 * RH(i))))
    return hs.reduce((s, h) => s + h, 0) + G * (b.rows - 1)
  })))
  let y = 0
  shelves.forEach((sh, si) => {
    let d = E0
    for (const b of sh) {
      const cw = Array.from({ length: b.cols }, (_, c) => Math.max(0, ...b.items.filter((_, t) => b.col[t] === c).map((i) => 2 * CW(i))))
      const rh = Array.from({ length: b.rows }, (_, r) => Math.max(0, ...b.items.filter((_, t) => b.row[t] === r).map((i) => 2 * RH(i))))
      const cx: number[] = [], ry: number[] = []
      let acc = d
      // a column's cards sit against its inner edge (nearest what they build on), like the plain rows
      cw.forEach((w, c) => { cx[c] = acc; acc += w + G })
      let ay = y
      rh.forEach((h, r) => { ry[r] = ay + h / 2; ay += h + G })
      b.items.forEach((i, t) => { ord[i].slot = { x: q.x + ux * (cx[b.col[t]] + CW(i)), y: q.y + ry[b.row[t]] } })
      d = acc
    }
    y += shelfH[si] + G
  })
  // plain rows: the first row sits level with the question; a split's holding side grows up from the divide, its failed side down
  const ys = ord.map((k) => k.slot!.y)
  let dy: number
  if (sg < 0) dy = q.y - G / 2 - Math.max(...ord.map((k) => k.slot!.y + ext(k, 0, 1)))
  else if (sg > 0) dy = q.y + G / 2 - Math.min(...ord.map((k) => k.slot!.y - ext(k, 0, 1)))
  else dy = q.y - Math.min(...ys)
  if (sg < 0) {
    // grow upward: mirror the shelves so the first shelf sits nearest the divide
    const lo = Math.min(...ys), hi = Math.max(...ord.map((k) => k.slot!.y + ext(k, 0, 1)))
    for (const k of ord) k.slot = { x: k.slot!.x, y: lo + hi - k.slot!.y - 0 }
    dy = q.y - G / 2 - Math.max(...ord.map((k) => k.slot!.y + ext(k, 0, 1)))
  }
  for (const k of ord) k.slot = { x: k.slot!.x, y: k.slot!.y + dy }
  return true
}

function slots(S: S): void {
  for (const q of S.vis) {
    if (q.type === 'i') continue
    const ks = q.ideas
    for (const k of ks) k.slot = null
    q.rows = false
    if (!ks.length) continue
    if (!q.shape) continue
    // wide before tall: ideas grow sideways, away from the parent (the problem's own ideas take the emptier side), in rows. The side is sticky.
    const p = anchorOf(S, q)
    if (!q.side) {
      if (p && Math.abs(q.x - p.x) > 20) q.side = Math.sign(q.x - p.x) as 1 | -1
      else {
        const kq = q.kids.filter((n) => n.type === 'q')
        q.side = kq.filter((n) => n.x > q.x).length > kq.filter((n) => n.x < q.x).length ? -1 : 1
      }
    }
    const ux = q.side, uy = 0, vx = 0, vy = 1, a = q.side > 0 ? 0 : PI
    const live = ks.filter((k) => !k.pinned)
    const per = Math.max(2, Math.min(S.perMax, Math.ceil(Math.sqrt(live.length * 1.6))))
    const pos = (k: N) => {
      const i = q.order ? q.order.indexOf(k.id) : -1
      return i < 0 ? 1e3 + live.indexOf(k) : i
    }
    const ord = live.slice().sort((x, y) => pos(x) - pos(y))
    const E0 = ext(q, ux, uy) + 36
    const G = 26
    // lay items in short lines outward along u, wrapping sideways along v
    const pack = (items: N[], per: number, dv: number, sg: number): number => {
      let far = E0
      for (let i = 0; i < items.length; i += per) {
        const line = items.slice(i, i + per)
        const th = Math.max(...line.map((k) => ext(k, vx, vy)))
        if (i || sg) dv += (sg || 1) * th
        let d = E0
        for (const k of line) {
          const e = ext(k, ux, uy)
          d += e
          k.slot = { x: q.x + ux * d + vx * dv, y: q.y + uy * d + vy * dv }
          d += e + G
        }
        far = Math.max(far, d)
        dv += (sg || 1) * (th + G)
      }
      return far
    }
    // Rows, wide before tall. Two departures from the prototype, both so 4+ ideas make a block wider than tall:
    // a split packs `per` cards per row on each side (the prototype: always 3),
    // and a fan of 4+ ideas is laid in rows like a stack (the prototype's arc of up to 1.3 rad is taller than wide
    // for 4+ cards); the arc stays for 2-3 ideas.
    q.rows = q.shape !== 'fan' || ord.length >= 4
    if (q.shape === 'split') {
      const isA = (k: N) => (q.againstSet ? q.againstSet.has(k.id) : againstOf(k, S.links))
      const hold = ord.filter((k) => !isA(k)), fail = ord.filter(isA)
      if (!flow(S, q, hold, ux, E0, G, -1)) pack(hold, per, -G / 2, -1)
      if (!flow(S, q, fail, ux, E0, G, 1)) pack(fail, per, G / 2, 1)
    } else if (q.rows && flow(S, q, ord, ux, E0, G)) {
      /* laid by what builds on what */
    } else if (q.rows) pack(ord, per, 0, 0)
    else {
      const n = ord.length
      const span = Math.min(1.3, 0.45 * (n - 1))
      const ts = ord.map((_, i) => (n > 1 ? a - span / 2 + (span * i) / (n - 1) : a))
      const base = ord.map((k, i) => ext(q, Math.cos(ts[i]), Math.sin(ts[i])) + 64 + ext(k, Math.cos(ts[i]), Math.sin(ts[i])))
      // tall neighbours on the arc would sit on each other (and stay pressed apart, never at rest): push the arc out
      // just far enough that each pair clears by the row gap
      let extra = 0
      for (let i = 0; i + 1 < n; i++) {
        const s0 = Math.sin(ts[i]), s1 = Math.sin(ts[i + 1]), d = s1 - s0
        if (Math.abs(d) < 1e-9) continue
        const need = ext(ord[i], 0, 1) + ext(ord[i + 1], 0, 1) + G
        extra = Math.max(extra, (need - Math.sign(d) * (base[i + 1] * s1 - base[i] * s0)) / Math.abs(d))
      }
      ord.forEach((k, i) => {
        const cx = Math.cos(ts[i]), cy = Math.sin(ts[i])
        const R = base[i] + extra
        k.slot = { x: q.x + cx * R, y: q.y + cy * R }
      })
    }
  }
}

function step(S: S): void {
  const vis = S.vis
  slots(S)
  for (const n of vis) {
    if (n.fixed) continue
    const p = anchorOf(S, n)
    if (!p) continue
    if (n.type === 'q' && p.type === 'i') {
      const h = hangAt(S, n, p)
      n.vx += (h.x - n.x) * 0.03
      n.vy += (h.y - n.y) * 0.03
      continue
    }
    if (n.slot) {
      n.vx += (n.slot.x - n.x) * 0.03
      n.vy += (n.slot.y - n.y) * 0.03
      continue
    }
    const dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy) || 1
    const want =
      n.type === 'q'
        ? (p.type === 'P' ? 290 : 220) + (Math.max(n.w, n.h) + Math.max(p.w, p.h)) * 0.25
        : 110 + (Math.max(n.w, n.h) + Math.max(p.w, p.h)) * 0.32
    const f = (d - want) * 0.012
    n.vx -= (dx / d) * f
    n.vy -= (dy / d) * f
    if (n.type === 'i' && p.parent) {
      const g = S.all.get(p.parent)
      if (g && g.placed) {
        const ox = p.x - g.x, oy = p.y - g.y, od = Math.hypot(ox, oy) || 1
        n.vx += (ox / od) * 0.05
        n.vy += (oy / od) * 0.05
      }
    }
  }
  for (let i = 0; i < vis.length; i++)
    for (let j = i + 1; j < vis.length; j++) {
      const a = vis[i], b = vis[j]
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1
      const k = (a.type === 'q' && b.type !== 'i') || (b.type === 'q' && a.type !== 'i') ? 2600 : 700
      if (d < 520) {
        const f = k / (d * d)
        let ma = a.fixed ? 0 : 1, mb = b.fixed ? 0 : 1
        // a card held in its question's shape never pushes questions: otherwise the branch drifts forever
        if (b.slot && a.type !== 'i' && (!hung(S, a) || own(b, a))) ma = 0
        if (a.slot && b.type !== 'i' && (!hung(S, b) || own(a, b))) mb = 0
        a.vx -= (dx / d) * f * ma
        a.vy -= (dy / d) * f * ma
        b.vx += (dx / d) * f * mb
        b.vy += (dy / d) * f * mb
      }
    }
  for (const n of vis) {
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y) || Math.abs(n.x) > 8000 || Math.abs(n.y) > 8000) {
      const p = anchorOf(S, n) ?? S.P
      n.x = (p && Number.isFinite(p.x) ? p.x : 0) + 60
      n.y = (p && Number.isFinite(p.y) ? p.y : 0) + 60
      n.vx = n.vy = 0
    }
  }
  for (const n of vis) {
    if (n.fixed) continue
    n.vx *= 0.86
    n.vy *= 0.86
    n.x += cl(n.vx, -8, 8)
    n.y += cl(n.vy, -8, 8)
  }
  for (let it = 0; it < 3; it++)
    for (let i = 0; i < vis.length; i++)
      for (let j = i + 1; j < vis.length; j++) {
        const a = vis[i], b = vis[j]
        const M = 22
        const ox = (a.w + b.w) / 2 + M - Math.abs(a.x - b.x)
        const oy = (a.h + b.h) / 2 + M - Math.abs(a.y - b.y)
        if (ox <= 0 || oy <= 0) continue
        if (a.fixed && b.fixed) continue
        let wa = a.fixed ? 0 : b.fixed ? 1 : 0.5
        if (b.slot && a.type !== 'i') wa = yields(S, a, b) ? 1 : 0
        if (a.slot && b.type !== 'i') wa = yields(S, b, a) ? 0 : 1
        // a fixed node (P, a pinned card, a settled branch) never moves: the other one takes the whole step.
        // For P this is exactly what the rules above already give.
        if (a.fixed) wa = 0
        else if (b.fixed) wa = 1
        const wb = 1 - wa
        if (ox < oy) {
          const s = Math.sign(b.x - a.x) || 1
          a.x -= s * ox * wa
          b.x += s * ox * wb
        } else {
          const s = Math.sign(b.y - a.y) || 1
          a.y -= s * oy * wa
          b.y += s * oy * wb
        }
        if (wa) (a.vx *= 0.5), (a.vy *= 0.5)
        if (wb) (b.vx *= 0.5), (b.vy *= 0.5)
      }
}

/** a node without a previous place starts where the prototype put it when it was made (question()/idea()) */
function seed(S: S, n: N, prev: Map<string, XY>, guard = 0): void {
  if (n.placed) return
  const at = (x: number, y: number) => {
    n.x = x
    n.y = y
    n.placed = true
  }
  const input = S.inputs.get(n.id)!
  const pv = prev.get(n.id)
  const given = Number.isFinite(input.x) && Number.isFinite(input.y) ? { x: input.x!, y: input.y! } : undefined
  if (n.type === 'P') return given ? at(given.x, given.y) : at(0, 0)
  if (n.pinned && given) return at(given.x, given.y)
  if (pv && Number.isFinite(pv.x) && Number.isFinite(pv.y)) return at(pv.x, pv.y)
  if (given) return at(given.x, given.y)
  // the parent (or the problem) is placed first
  const raw = (n.parent ? S.all.get(n.parent) : undefined) ?? S.P
  if (raw && raw !== n && !raw.placed && guard < 50) seed(S, raw, prev, guard + 1)
  const p = (raw && raw.placed ? raw : undefined) ?? (S.P?.placed ? S.P : undefined)
  if (!p) return at(0, 0)
  if (n.type === 'q') {
    const pp = p.parent ? S.all.get(p.parent) : undefined
    const away = pp && pp.placed ? Math.atan2(p.y - pp.y, p.x - pp.x) : null
    const a = freeAngle(S, p, away)
    const L = p.type === 'P' ? 300 : 230
    return at(p.x + Math.cos(a) * L, p.y + Math.sin(a) * L * 0.8)
  }
  const par = p.parent ? anchorOf(S, p) : undefined
  const out = par ? Math.atan2(p.y - par.y, p.x - par.x) : PI / 2
  const a = freeAngle(S, p, out)
  at(p.x + Math.cos(a) * 170, p.y + Math.sin(a) * 130)
}

/** What a node's place depends on. A node whose key is unchanged since the last solve has not changed. */
function keyOf(S: S, n: N, l: LNode): string {
  const k = [n.type, n.parent ?? '', n.from ?? '', Math.round(n.w / 6), Math.round(n.h / 6), n.pinned ? `pin${l.x},${l.y}` : '']
  if (n.type === 'i') k.push(n.kind ?? '', n.struck ? 's' : '', n.refuted ? 'r' : '', againstOf(n, S.links) ? 'a' : '', builds(S, n))
  else k.push(l.open === false ? 'c' : '', n.shape ?? '', n.order?.join(',') ?? '', n.againstSet ? [...n.againstSet].join(',') : '', S.perMax)
  return k.join(SEP)
}
const SEP = '\u001f'
/** the shown sibling ideas an idea builds on (its uses, refutes and corrects links inside its question): `flow` lays its
 *  question's rows by them, so a link drawn after the card re-flows the rows */
function builds(S: S, n: N): string {
  const out: string[] = []
  for (const l of S.links) {
    const b = l.a === n.id && DEP.has(l.t) ? S.all.get(l.b) : undefined
    if (!b || b.type !== 'i' || b.parent !== n.parent) continue
    out.push(l.t + '>' + l.b)
  }
  return out.sort().join(',')
}
/** the parent a node had when `key` was made */
const parentIn = (key: string | undefined) => (key ? key.split(SEP)[1] || undefined : undefined)
/** the type a node had when `key` was made */
const typeIn = (key: string | undefined) => (key ? key.split(SEP)[0] : undefined)

/** the child of P whose subtree holds this node (walking hidden parents too); undefined for P itself */
function topOf(S: S, id: string): string | undefined {
  const P = S.P?.id
  let cur = id
  for (let g = 0; g < 60; g++) {
    if (cur === P) return undefined
    const p = S.inputs.get(cur)?.parent
    if (!p || p === P || !S.inputs.has(p)) return cur
    cur = p
  }
  return cur
}

/**
 * The branches that must be solved again: the top-level branches (subtrees under P's children) holding a node that is
 * new, changed (its key differs), or no longer shown; the branches of every idea beside a changed idea (they share its
 * rows); and the branches of questions hung from ideas in those. Everything else stays where it was.
 * Returns null when the whole board must be solved (no usable `prev`, or P itself changed).
 */
function staleBranches(S: S, prev: Map<string, Prev>, keys: Map<string, string>, misplaced: Set<string>): Set<string> | null {
  const region = new Set<string>()
  const dirtyIdeas: string[] = []
  const mark = (id: string): boolean => {
    const t = topOf(S, id)
    if (t === undefined) return false
    region.add(t)
    const l = S.inputs.get(id)
    if (l?.type === 'i') dirtyIdeas.push(id)
    return true
  }
  for (const n of S.vis) {
    const pv = prev.get(n.id)
    const input = S.inputs.get(n.id)!
    const changed =
      !pv || !Number.isFinite(pv.x) || !Number.isFinite(pv.y) ||
      (pv.key === undefined ? misplaced.has(n.id) : pv.key !== keys.get(n.id)) ||
      (input.side != null && pv.side != null && input.side !== pv.side)
    if (!changed) continue
    if (n === S.P) {
      // the problem's own size sets every question's distance: everything follows it. Its rows (shape, order,
      // perMax) only place its own ideas: their branches follow.
      const was = pv?.key?.split(SEP), now = keys.get(n.id)!.split(SEP)
      const moved = !pv || (input.x !== undefined && (input.x !== pv.x || input.y !== pv.y))
      if (!was || was[3] !== now[3] || was[4] !== now[4] || moved) return null
      for (const k of n.ideas) mark(k.id)
      continue
    }
    if (!mark(n.id)) return null
    // moved from another question: the rows it left close up
    const was = parentIn(pv?.key)
    if (was && was !== n.parent && !left(was, n.type === 'i')) return null
  }
  // the rows a node left (moved away, or gone from the board) close up: its old question's branch, and for an idea
  // its old siblings (each of the problem's ideas is a branch of its own)
  function left(was: string, idea: boolean): boolean {
    const q = S.all.get(was)
    if (!q) return S.inputs.has(was) && mark(was) // its question is hidden now: that question's branch
    if (q.type !== 'P') { const t = topOf(S, q.id); if (t) region.add(t) }
    if (idea) for (const k of q.ideas) { const t = topOf(S, k.id); if (t) region.add(t) }
    return true
  }
  for (const [id, pv] of prev) {
    if (S.all.has(id)) continue
    if (S.inputs.has(id)) { if (!mark(id)) return null; continue } // hidden
    // gone from the input (an undone add): recover where it was from its key, or solve it all
    const was = parentIn(pv.key)
    if (!was || !left(was, typeIn(pv.key) === 'i')) return null
  }
  // ideas share their question's rows: a change to one re-packs its siblings
  for (const id of dirtyIdeas) {
    const parent = S.inputs.get(id)?.parent
    const q = parent ? S.all.get(parent) : undefined
    if (q) for (const k of q.ideas) { const t = topOf(S, k.id); if (t) region.add(t) }
  }
  closeOver(S, region)
  return region
}

/** a question hangs from its card: when the card's branch moves, so does the question's */
function closeOver(S: S, region: Set<string>): void {
  for (let grew = true; grew; ) {
    grew = false
    for (const n of S.vis) {
      if (n.type !== 'q' || !n.from) continue
      const t = topOf(S, n.id), tf = topOf(S, n.from)
      if (t && tf && region.has(tf) && !region.has(t)) { region.add(t); grew = true }
    }
  }
}

/**
 * The held branches a solved branch could not fit among: for each solved node left overlapping a held one, every held
 * branch it presses against (within the separation margin). Empty when everything fits; 'P' alone when only the
 * fixed problem (or pinned cards) block it.
 */
function blockers(S: S): Set<string> {
  const out = new Set<string>()
  const vis = S.vis
  const over = (a: N, b: N, m: number) =>
    (a.w + b.w) / 2 + m - Math.abs(a.x - b.x) > 0 && (a.h + b.h) / 2 + m - Math.abs(a.y - b.y) > 0
  for (const a of vis) {
    // left overlapping anything: a held card, or a solved one it was pressed onto by a held card on its place
    if (a.fixed || !vis.some((b) => b !== a && over(a, b, 0))) continue
    const at = a.slot ? { w: a.w, h: a.h, x: a.slot.x, y: a.slot.y } as N : undefined
    let any = false
    for (const b of vis) {
      if (!b.fixed || b.pinned || b.type === 'P' || !(over(a, b, 22) || (at && over(at, b, 22)))) continue
      const t = topOf(S, b.id)
      if (t !== undefined) { out.add(t); any = true }
    }
    if (!any) out.add('P')
  }
  return out
}

/**
 * A `prev` without keys (positions kept on their own, e.g. a restored board) cannot say what changed. Infer it: a node
 * whose shape slot (or hang point), laid out from the `prev` places, is more than TRAVEL from its `prev` place has
 * changed; a free question with a `prev` place has not. Returns the ids judged changed.
 */
function misplacedKeyless(S: S, prev: Map<string, Prev>, off: Map<string, number>): Set<string> {
  const out = new Set<string>()
  for (const [id, d] of off) if (prev.get(id)!.key === undefined && d >= TRAVEL) out.add(id)
  return out
}

/**
 * For every node with a `prev` place: how far its slot (or hang point), laid out from the `prev` places, has moved
 * from where it was against that place last time (`off`; without it, from the place itself). A free question: 0.
 */
function offTarget(S: S, prev: Map<string, Prev>): Map<string, number> {
  const out = new Map<string, number>()
  for (const n of S.vis) {
    n.placed = false
    n.slot = null
    n.side = n.side0
  }
  for (const n of S.vis) seed(S, n, prev)
  slots(S)
  for (const n of S.vis) {
    const pv = prev.get(n.id)
    if (!pv || !Number.isFinite(pv.x) || !Number.isFinite(pv.y) || n.type === 'P' || n.pinned) continue
    const p = anchorOf(S, n)
    const t = n.type === 'q' && p && p.type === 'i' ? hangAt(S, n, p) : n.slot
    const o = pv.off ?? { x: 0, y: 0 } // where it sat against its point last time (a pressed card is not at it)
    out.set(n.id, t ? Math.hypot(t.x - n.x - o.x, t.y - n.y - o.y) : 0)
  }
  return out
}

/**
 * The held nodes to let go: any held node left really overlapping something, and every held node pressing (within
 * the separation margin) on a moving node that is left overlapping something.
 */
function clashes(S: S, held: Set<string>): string[] {
  const out = new Set<string>()
  const vis = S.vis
  const over = (a: N, b: N, m: number) => (a.w + b.w) / 2 + m - Math.abs(a.x - b.x) > 0 && (a.h + b.h) / 2 + m - Math.abs(a.y - b.y) > 0
  for (let i = 0; i < vis.length; i++)
    for (let j = i + 1; j < vis.length; j++) {
      const a = vis[i], b = vis[j]
      if (!over(a, b, 0)) continue
      for (const n of [a, b]) if (held.has(n.id)) out.add(n.id)
      for (const n of [a, b]) {
        if (n.fixed) continue
        // a moving node stuck in an overlap: whatever holds it in is let go, and so is the rest of its branch (its
        // question may have to move with it)
        const t = topOf(S, n.id)
        for (const c of vis) {
          if (!held.has(c.id) || c === n) continue
          if (over(n, c, 22) || (t !== undefined && topOf(S, c.id) === t)) out.add(c.id)
        }
      }
    }
  return [...out]
}

/** let a held node move again, with everything placed from it: a question's ideas, and questions hung from a card */
function release(S: S, held: Set<string>, id: string): void {
  if (!held.delete(id)) return
  const n = S.all.get(id)
  if (!n) return
  for (const k of n.ideas) release(S, held, k.id)
  for (const q of S.vis) if (q.type === 'q' && q.from === id) release(S, held, q.id)
}

/** seed and run the forces to rest; nodes outside `region` (when given) hold their previous places */
function settle(S: S, prev: Map<string, Prev>, region: Set<string> | null, held?: Set<string>): void {
  for (const n of S.vis) {
    n.placed = false
    n.x = n.y = n.vx = n.vy = 0
    n.slot = null
    n.side = n.side0
    n.fixed = n.type === 'P' || n.pinned
    if (region) { const t = topOf(S, n.id); if (t !== undefined && !region.has(t)) n.fixed = true }
    if (held?.has(n.id)) n.fixed = true
  }
  for (const n of S.vis) seed(S, n, prev)
  for (let k = 0; k < 3; k++) {
    slots(S)
    for (const n of S.vis) {
      if (n.fixed) continue
      const p = anchorOf(S, n)
      const t = n.type === 'q' && p && p.type === 'i' ? hangAt(S, n, p) : n.slot
      if (!t) continue
      // a card already within the prototype's "travelling" distance of its place stays where it was drawn (the jump
      // only exists so cards that must change places don't block each other)
      if (prev.has(n.id) && Math.hypot(t.x - n.x, t.y - n.y) < TRAVEL) continue
      n.x = t.x
      n.y = t.y
    }
  }
  if (!S.vis.some((n) => !n.fixed)) return
  for (let i = 0; i < 500; i++) {
    step(S)
    if (i > 30) {
      let e = 0
      for (const n of S.vis) e += Math.abs(n.vx) + Math.abs(n.vy)
      if (e < 0.02 * S.vis.length) break
    }
  }
  polish(S, prev)
}

/* ---------- placement by score ----------
 * Each free question carries its ideas, the questions hung from them and its own sub-questions as one rigid cluster.
 * A cluster tries spots around its anchor and keeps the one that scores best: short lines, few crossings, no line
 * through a card, no overlap, a compact board, and (for a cluster already on the board) little travel. */
/** the score's weights (the approved proposal): board size, aspect off 1.6, travel of a card already placed */
const K_AREA = 0.5
const K_ASPECT = 1
const K_TRAVEL = 4
function drawnLines(S: S): [N, N, number][] {
  const out: [N, N, number][] = []
  const seen = new Set<string>()
  const key = (a: N, b: N) => (a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id)
  for (const n of S.vis) {
    const p = n.type === 'q' ? anchorOf(S, n) : visParent(S, n)
    if (!p) continue
    if (n.type === 'i' && S.links.some((l) => DEP.has(l.t) && l.a === n.id && S.all.get(l.b)?.parent === n.parent && S.all.get(l.b)?.type === 'i')) continue
    seen.add(key(n, p)); out.push([n, p, 1])
  }
  for (const l of S.links) {
    if (l.t === 'serves' || l.t === 'sub') continue
    const a = S.all.get(l.a), b = S.all.get(l.b)
    if (!a || !b || seen.has(key(a, b))) continue
    seen.add(key(a, b)); out.push([a, b, 1.3])
  }
  return out
}
function crosses(a: XY, b: XY, c: XY, d: XY): boolean {
  const o = (p: XY, q: XY, r: XY) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0
}
function through(a: N, b: N, n: N): boolean {
  for (let t = 0.12; t < 0.9; t += 0.06) {
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t
    if (Math.abs(x - n.x) < n.w / 2 + 4 && Math.abs(y - n.y) < n.h / 2 + 4) return true
  }
  return false
}
function boardCost(S: S, moved: N[], prev: Map<string, Prev>): number {
  const vis = S.vis
  for (let i = 0; i < vis.length; i++)
    for (let j = i + 1; j < vis.length; j++) {
      const a = vis[i], b = vis[j]
      if ((a.w + b.w) / 2 + 14 - Math.abs(a.x - b.x) > 0 && (a.h + b.h) / 2 + 14 - Math.abs(a.y - b.y) > 0) return Infinity
    }
  const lines = drawnLines(S)
  let c = 0
  for (const [a, b, w] of lines) {
    const gap = Math.max(0, Math.abs(a.x - b.x) - (a.w + b.w) / 2) + Math.max(0, Math.abs(a.y - b.y) - (a.h + b.h) / 2)
    c += w * Math.max(0, gap - 40)
    for (const n of vis) if (n !== a && n !== b && through(a, b, n)) c += 260
  }
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      const [a, b] = lines[i], [d, e] = lines[j]
      if (a === d || a === e || b === d || b === e) continue
      if (crosses(a, b, d, e)) c += 180
    }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const n of vis) { x0 = Math.min(x0, n.x - n.w / 2); x1 = Math.max(x1, n.x + n.w / 2); y0 = Math.min(y0, n.y - n.h / 2); y1 = Math.max(y1, n.y + n.h / 2) }
  const W = x1 - x0, H = y1 - y0
  c += Math.sqrt(W * H) * K_AREA + Math.abs(Math.log(W / H / 1.6)) * 400 * K_ASPECT
  for (const n of moved) { const pv = prev.get(n.id); if (pv) c += Math.hypot(n.x - pv.x, n.y - pv.y) * K_TRAVEL }
  return c
}
/** everything whose place follows q: its ideas, hung questions, sub-questions, and theirs */
function clusterOf(S: S, q: N): N[] {
  const out = [q]
  for (let i = 0; i < out.length; i++) {
    const x = out[i]
    for (const n of S.vis) if (!out.includes(n) && !n.fixed && (n.parent === x.id || (n.type === 'q' && n.from === x.id))) out.push(n)
  }
  return out
}
function reflow(S: S): void {
  for (let k = 0; k < 3; k++) {
    slots(S)
    for (const n of S.vis) {
      if (n.fixed) continue
      const p = anchorOf(S, n)
      const t = n.type === 'q' && p && p.type === 'i' ? hangAt(S, n, p) : n.slot
      if (t) { n.x = t.x; n.y = t.y }
    }
  }
}
function polish(S: S, prev: Map<string, Prev>): void {
  const free = S.vis.filter((n) => n.type === 'q' && !n.fixed && !hung(S, n))
  if (!free.length) return
  const depth = (n: N) => upOf(S, n).length
  free.sort((a, b) => depth(a) - depth(b))
  for (let pass = 0; pass < 2; pass++)
    for (const q of free) {
      const p = anchorOf(S, q)
      if (!p) continue
      const cl = clusterOf(S, q)
      // the whole board is saved, not just the cluster: a reflow moves every card that is not held, so the board kept
      // is exactly the one scored (and with no better spot, the board as it stood, never a reflowed one)
      const save = () => S.vis.map((n) => [n.x, n.y, n.side] as const)
      const load = (v: (readonly [number, number, 1 | -1 | undefined])[]) => S.vis.forEach((n, i) => { n.x = v[i][0]; n.y = v[i][1]; n.side = v[i][2] })
      const best0 = save()
      let best = boardCost(S, cl, prev), bestV = best0
      const r0 = Math.max(200, Math.hypot(q.x - p.x, q.y - p.y))
      for (let ai = 0; ai < 16; ai++)
        for (const f of [0.7, 0.85, 1, 1.2]) {
          const a = (ai / 16) * 2 * PI
          const nx = p.x + Math.cos(a) * r0 * f, ny = p.y + Math.sin(a) * r0 * f * 0.8
          load(best0)
          const dx = nx - q.x, dy = ny - q.y
          for (const n of cl) if (n.type === 'q' && !hung(S, n)) { n.x += dx; n.y += dy }
          // the question takes the side its new spot faces, unless the caller just asked for the other one
          if (!q.sideAsked && Math.abs(q.x - p.x) > 20 && q.ideas.length) q.side = Math.sign(q.x - p.x) as 1 | -1
          reflow(S)
          const c = boardCost(S, cl, prev)
          if (c < best - 1) { best = c; bestV = save() }
        }
      load(bestV)
    }
}

/** the size fields of a key (`keyOf`: w and h in 6 px buckets) */
const SIZE_AT = [3, 4]
const sameBut = (a: string, b: string, skip: number[]) => {
  const x = a.split(SEP), y = b.split(SEP)
  return x.length === y.length && x.every((v, i) => v === y[i] || skip.includes(i))
}
/** the board is unchanged but for cards that changed size (a run's output, a measured card): same cards, same
 *  keys apart from w and h, and at least one card resized */
function resizedOnly(S: S, prev: Map<string, Prev>, keys: Map<string, string>): boolean {
  let any = false
  for (const n of S.vis) {
    const pv = prev.get(n.id), k = keys.get(n.id)!
    if (!pv || pv.key === undefined || !sameBut(pv.key, k, SIZE_AT)) return false
    if (pv.key !== k) any = true
  }
  for (const id of prev.keys()) if (!S.all.has(id)) return false
  return any
}
/**
 * After a resize alone, every card that did not change keeps its place when it moved less than the travelling
 * distance and its old place is clear: a neighbour growing in its row re-centres the row, but must not nudge the
 * cards beside it there and back (only the card that grew, and what it would overlap, move).
 */
function holdNeighbours(S: S, prev: Map<string, Prev>, keys: Map<string, string>): void {
  const clear = (a: N) => S.vis.every((b) => b === a ||
    !((a.w + b.w) / 2 + 14 - Math.abs(a.x - b.x) > 0 && (a.h + b.h) / 2 + 14 - Math.abs(a.y - b.y) > 0))
  for (const n of S.vis) {
    const pv = prev.get(n.id)!
    if (n.fixed || pv.key !== keys.get(n.id)) continue
    const d = Math.hypot(n.x - pv.x, n.y - pv.y)
    if (d < 6 || d >= TRAVEL) continue
    const x = n.x, y = n.y
    n.x = pv.x
    n.y = pv.y
    if (!clear(n)) { n.x = x; n.y = y }
  }
}

/** a previous place: a `Target` from the last solve, or just a position (then what changed is inferred) */
export type Prev = { x: number; y: number; side?: 1 | -1; key?: string; off?: XY }
/** `key` and `off` are opaque: pass results back as `prev` */
export type Target = { x: number; y: number; side?: 1 | -1; key: string; off?: XY }

/**
 * Solve the board to rest (port of the prototype's solve). Seeds each card at its place in its question's shape (and
 * each hung question at its hang point) three times, then runs the forces up to 500 iterations. Only branches that
 * changed since `prev` are solved; the rest hold their places (as fixed obstacles). A node that moved less than 6 px
 * from its `prev` place keeps it, so a re-solve never nudges a still board.
 */
export function solve(input: LayoutInput, prev: Map<string, Prev>): Map<string, Target> {
  // counted per realm: the window's count is the e2e's proof that no solve ever runs on the main thread
  const g = globalThis as { __flutterSolves?: number }
  g.__flutterSolves = (g.__flutterSolves ?? 0) + 1
  const out = new Map<string, Target>()
  const visIn = input.nodes.filter((n) => n.vis)
  if (!visIn.length) return out
  const S: S = { all: new Map(), vis: [], links: input.links ?? [], perMax: 2, inputs: new Map() }
  for (const l of input.nodes) if (!S.inputs.has(l.id)) S.inputs.set(l.id, l)
  const { w, margin } = input.viewport
  // rows as wide as the screen shows at a readable size. The prototype divided by 270·0.9 = 243, which gives 3 per row
  // at 1440 px (floor(970/243) = 3.99 → 3) and left long-card splits taller than wide; 240 gives 4 there, and a row of
  // 4 cards (1126 px, 1013 px at the 0.9 minimum scale) still fits the 1130 px beside the notes.
  S.perMax = Math.max(2, Math.min(4, Math.floor((w - margin - 160) / 240)))
  for (const l of visIn) {
    if (S.all.has(l.id)) continue
    const side = l.side === 1 || l.side === -1 ? l.side : prev.get(l.id)?.side
    const n: N = {
      id: l.id, type: l.type, parent: l.parent, from: l.from, kind: l.kind, struck: l.struck, refuted: l.refuted,
      w: Number.isFinite(l.w) ? l.w : 0, h: Number.isFinite(l.h) ? l.h : 0,
      fixed: l.type === 'P' || !!l.pinned, pinned: !!l.pinned,
      x: 0, y: 0, vx: 0, vy: 0, placed: false, slot: null,
      side: side === 1 || side === -1 ? side : undefined,
      side0: side === 1 || side === -1 ? side : undefined,
      sideAsked: (l.side === 1 || l.side === -1) && l.side !== prev.get(l.id)?.side,
      shape: l.shape, order: l.order && l.order.length ? l.order : null,
      againstSet: l.shape === 'split' && l.against && l.against.length ? new Set(l.against) : null,
      ideas: [], kids: []
    }
    S.all.set(n.id, n)
    S.vis.push(n)
    if (n.type === 'P' && !S.P) S.P = n
  }
  for (const n of S.vis) {
    const p = n.parent ? S.all.get(n.parent) : undefined
    if (!p || p === n) continue
    p.kids.push(n)
    if (n.type === 'i') p.ideas.push(n)
  }
  // a question with ideas and no chosen shape takes its local shape (the prototype's reshape)
  for (const q of S.vis) if (q.type !== 'i' && q.ideas.length && !q.shape) q.shape = localShape(q, q.ideas, S.links)
  const keys = new Map(S.vis.map((n) => [n.id, keyOf(S, n, S.inputs.get(n.id)!)]))

  const off = offTarget(S, prev)
  let region = staleBranches(S, prev, keys, misplacedKeyless(S, prev, off))
  for (let round = 0; ; round++) {
    if (!region) {
      // the whole board: everything already at its place (within TRAVEL of its slot or hang point, or a free
      // question) holds it while the rest settles; a held node is let go only when it is left in a clash, with all
      // that is placed from it. So a full solve moves what must move, and nothing drifts.
      const held = new Set([...off].filter(([, d]) => d < TRAVEL).map(([id]) => id))
      for (let r = 0; ; r++) {
        settle(S, prev, null, held)
        const hit = held.size ? clashes(S, held) : []
        if (!hit.length) break
        if (r >= 4) held.clear()
        else for (const id of hit) release(S, held, id)
      }
      break
    }
    settle(S, prev, region)
    // the changed branch could not fit among the held ones: the ones it hits make room too (P cannot: then all do)
    const hit = blockers(S)
    if (!hit.size) break
    if ((hit.has('P') && hit.size === 1) || round >= 3) region = null
    else {
      for (const t of hit) if (t !== 'P') region.add(t)
      closeOver(S, region)
    }
  }
  if (resizedOnly(S, prev, keys)) holdNeighbours(S, prev, keys)
  for (const n of S.vis) {
    const pv = prev.get(n.id)
    let x = n.x, y = n.y
    if (pv && Number.isFinite(pv.x) && Number.isFinite(pv.y) && Math.hypot(x - pv.x, y - pv.y) < 6) {
      x = pv.x // a nudge of a few px: stay put
      y = pv.y
    }
    n.x = x
    n.y = y
  }
  // where each node sits relative to its slot or hang point, at rest: a card pressed off its slot by a neighbour is
  // still at its place next time, as long as that offset hasn't changed
  slots(S)
  for (const n of S.vis) {
    const x = n.x, y = n.y
    const t: Target = { x, y, key: keys.get(n.id)! }
    const p = anchorOf(S, n)
    const at = n.type === 'q' && p && p.type === 'i' ? hangAt(S, n, p) : n.slot
    if (at) t.off = { x: at.x - x, y: at.y - y }
    // the side sticks while the question shows ideas; with none shown there is nothing to keep in place, and a
    // stale side would send returning ideas (an undone close) onto whatever moved in beside the question since
    if (n.side && n.ideas.length) t.side = n.side
    out.set(n.id, t)
  }
  return out
}
