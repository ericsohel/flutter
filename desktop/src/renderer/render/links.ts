/**
 * The board's lines (port of the prototype's LST and drawLinks, with the approved graph-shape drawing rules from
 * app/shape-review), drawn on a 2D canvas from the drawn (spring) positions, behind the cards (whose paper background
 * hides each line's end).
 * - every link is a gentle quadratic curve between the two cards' edges (6 px outside each box);
 * - `serves` goes from a chain card to its predecessor in the chain (the first card serves the question);
 * - trunk: an idea that uses, refutes or corrects a sibling idea draws no `serves` line to its question (the link
 *   to the sibling carries it);
 * - `sub` goes from a question to its anchor (the idea it grew from, if shown, else its parent);
 * - at most one line per pair of cards: the tree lines (`serves`, `sub`) first, then the other links;
 * - route: a line that would pass through other cards bends (bulge at most 110 px), and if it still crosses cards,
 *   detours as a cubic leaving each card sideways; lines leaving a card at nearly one angle fan apart;
 * - an open question trails a dashed frontier line outward, away from its anchor;
 * - an open split question shows its divide: a dotted rule between what holds and what broke.
 * Routes are chosen from the settled (target) places and cached per layout (`LinkRouter`); each frame applies the
 * cached choice to the drawn places, so no hit-testing runs while cards glide.
 * A link to a hidden (folded) or not-yet-placed card is not drawn. Struck cards keep their lines, as in the prototype.
 * Two weights: the main line (`serves`) solid, the side links faint until one of their cards is hovered, `refutes` red
 * (see LST). The hovered card comes from the stage, found on pointer moves only; nothing is hit-tested per frame.
 */
import type { BoardNode, BoardState, LinkType } from '../../shared/types'
import { localShape } from '../layout/shapes'

/** a drawn card: centre and size, in world px */
export interface Placed { x: number; y: number; w: number; h: number }

/** the part of CanvasRenderingContext2D this uses */
export interface LinkCtx {
  strokeStyle: string | CanvasGradient | CanvasPattern
  lineWidth: number
  globalAlpha: number
  beginPath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void
  setLineDash(d: number[]): void
  stroke(): void
}

export interface LinkColors { ink: string; ink2: string; ink3: string; red: string; rule: string }
const LIGHT: LinkColors = { ink: '#1b1916', ink2: '#5c5750', ink3: '#9a948a', red: '#b3362c', rule: '#d9d2c4' }

type Style = { c: keyof LinkColors; w: number; a?: number; dash?: number[] }
/**
 * Lines in two weights (Plan 3 Task 7; Eric, app/living/DECISIONS.md "The board"): `serves` (a card to its question)
 * is the main line, solid; the side links (`uses`, `opens`, `sub`, `corrects`) are faint, `--ink3` at SIDE_ALPHA, and
 * show at full weight (these styles) while the person hovers one of their two cards; `refutes` is red and always
 * shows. Red is only for refutations: `opens` and `corrects` are ink, no longer red.
 */
export const LST: Record<LinkType, Style> = {
  serves: { c: 'ink3', w: 0.7, a: 0.7 },
  sub: { c: 'ink2', w: 1 },
  refutes: { c: 'red', w: 1.1 },
  opens: { c: 'ink2', w: 0.9, dash: [3, 4] },
  corrects: { c: 'ink2', w: 0.9, dash: [1, 4] },
  uses: { c: 'ink2', w: 0.8, dash: [5, 4] }
}
/** the side links: faint unless one of their cards is hovered */
export const SIDE: ReadonlySet<LinkType> = new Set<LinkType>(['uses', 'opens', 'sub', 'corrects'])
/** a faint side link's opacity (in `--ink3`) */
export const SIDE_ALPHA = 0.32
const faint = new Map<LinkType, Style>([...SIDE].map((t) => [t, { ...LST[t], c: 'ink3', a: SIDE_ALPHA }]))
const NO_DASH: number[] = []
/** the row gap the layout leaves between cards (solve.ts `G`) */
const GAP = 26

/** where the line from n toward (tx, ty) leaves n's box, 6 px outside it */
function edge(n: Placed, tx: number, ty: number): [number, number] {
  const dx = tx - n.x
  const dy = ty - n.y
  if (!dx && !dy) return [n.x, n.y]
  const s = Math.min((n.w / 2 + 6) / Math.abs(dx || 1e-9), (n.h / 2 + 6) / Math.abs(dy || 1e-9), 1)
  return [n.x + dx * s, n.y + dy * s]
}

/** where the lines land on the screen: device pixels per world px (devicePixelRatio x the camera's scale), and the
 *  world origin in device pixels */
export interface DevicePx { px: number; ox: number; oy: number }

/** A line never thinner than one device pixel: below that a stroke breaks into a faint, crawling dotted trail (a
 *  zoomed-out board, a 1x display), so it is drawn one device pixel wide and keeps its weight as lighter ink */
export function strokeOf(w: number, a: number, px: number): { w: number; a: number } {
  const d = w * px
  return d >= 1 ? { w, a } : { w: 1 / px, a: a * d }
}

function style(ctx: LinkCtx, col: LinkColors, s: Style, dev?: DevicePx): void {
  const k = dev ? strokeOf(s.w, s.a ?? 1, dev.px) : { w: s.w, a: s.a ?? 1 }
  ctx.strokeStyle = col[s.c]
  ctx.lineWidth = k.w
  ctx.globalAlpha = k.a
  ctx.setLineDash(s.dash ?? NO_DASH)
}

/** a horizontal line's world y and width placed on the device pixel grid: a whole number of device pixels wide, its
 *  edges on pixel edges (an odd width centred on a pixel's centre, an even one on a pixel edge), so it is drawn in
 *  full rows of ink, never smeared over a row more */
export function onGrid(y: number, w: number, dev: DevicePx): { y: number; w: number } {
  const dw = Math.max(1, Math.round(w * dev.px))
  const Y = y * dev.px + dev.oy
  const Ys = dw % 2 ? Math.floor(Y) + 0.5 : Math.round(Y)
  return { y: (Ys - dev.oy) / dev.px, w: dw / dev.px }
}

/** the idea a question grew from, if shown; else its parent */
function anchorOf(st: BoardState, n: BoardNode): BoardNode | undefined {
  const f = n.type === 'q' && n.from ? st.nodes.get(n.from) : undefined
  return f && f.vis ? f : n.parent ? st.nodes.get(n.parent) : undefined
}

/** visible ideas of each question, in board order */
function ideasByQuestion(st: BoardState): Map<string, BoardNode[]> {
  const m = new Map<string, BoardNode[]>()
  for (const id of st.order) {
    const n = st.nodes.get(id)
    if (!n || n.type !== 'i' || !n.vis || !n.parent) continue
    let a = m.get(n.parent)
    if (!a) m.set(n.parent, (a = []))
    a.push(n)
  }
  return m
}

const shapeOf = (st: BoardState, q: BoardNode, ks: BoardNode[]) => q.shape ?? localShape(q, ks, st.links)

/** a line between two shown cards */
export interface Line { a: string; b: string; t: LinkType }

const DEP = new Set<LinkType>(['uses', 'refutes', 'corrects'])
const pairKey = (a: string, b: string) => (a < b ? a + '|' + b : b + '|' + a)

/** the lines drawn between cards, in drawing order: the tree lines first, then the other links, one per pair */
export function boardLines(st: BoardState): Line[] {
  const ideas = ideasByQuestion(st)
  // a chain card's predecessor, in the chain's reading order
  const prevOf = new Map<string, string>()
  for (const [qid, ks] of ideas) {
    const q = st.nodes.get(qid)
    if (!q || shapeOf(st, q, ks) !== 'chain') continue
    const order = q.order
    const at = (k: BoardNode) => {
      const i = order ? order.indexOf(k.id) : -1
      return i < 0 ? 1e3 + ks.indexOf(k) : i
    }
    const ord = ks.slice().sort((a, b) => at(a) - at(b))
    for (let i = 1; i < ord.length; i++) prevOf.set(ord[i].id, ord[i - 1].id)
  }
  // trunk: ideas that build on a shown sibling idea
  const onSibling = new Set<string>()
  for (const L of st.links) {
    if (!DEP.has(L.t)) continue
    const a = st.nodes.get(L.a), b = st.nodes.get(L.b)
    if (a && b && a.type === 'i' && b.type === 'i' && b.vis && a.parent && b.parent === a.parent && a !== b) onSibling.add(a.id)
  }
  const out: Line[] = []
  const seen = new Set<string>()
  for (const tree of [true, false])
    for (const L of st.links) {
      if ((L.t === 'serves' || L.t === 'sub') !== tree) continue
      const an = st.nodes.get(L.a)
      if (!an || !an.vis) continue
      const pred = L.t === 'serves' ? prevOf.get(L.a) : undefined
      if (L.t === 'serves' && !pred && onSibling.has(an.id)) continue
      const bn = L.t === 'sub' ? anchorOf(st, an) : st.nodes.get(pred ?? L.b)
      if (!bn || !bn.vis || bn === an) continue
      const k = pairKey(an.id, bn.id)
      if (seen.has(k)) continue
      seen.add(k)
      out.push({ a: an.id, b: bn.id, t: L.t })
    }
  return out
}

/** how a line runs: a quadratic bent by `k` (of its length, sideways), or a cubic detour leaving each card on
 *  `side` of the line, `d` px out */
export type Route = { k: number } | { side: 1 | -1; d: number }

const BENDS = [-0.08, 0.18, -0.18, 0.3, -0.3, 0.45, -0.45]
const DETOURS = [36, 60, 90]
const MAX_BULGE = 110
const FAN = 0.14
const FAN_STEP = 0.12
const PAD = 8

/** the cards a sampled curve passes through (each counted once), testing only cards near its hull */
function hits(pts: number[], at: (t: number, o: number[]) => void, t0: number, t1: number, dt: number,
  cards: readonly Placed[], skipA: Placed, skipB: Placed): number {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i])
    y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1])
  }
  const o = [0, 0]
  let h = 0
  for (const n of cards) {
    if (n === skipA || n === skipB) continue
    const hw = n.w / 2 + PAD, hh = n.h / 2 + PAD
    if (n.x + hw < x0 || n.x - hw > x1 || n.y + hh < y0 || n.y - hh > y1) continue
    for (let t = t0; t < t1; t += dt) {
      at(t, o)
      if (Math.abs(o[0] - n.x) < hw && Math.abs(o[1] - n.y) < hh) { h++; break }
    }
  }
  return h
}

/** the quadratic between a and b (edge points p→r) bent by k */
function quad(a: Placed, b: Placed, k: number): number[] {
  const [p, q] = edge(a, b.x, b.y)
  const [r, s] = edge(b, a.x, a.y)
  return [p, q, (p + r) / 2 + (s - q) * k, (q + s) / 2 - (r - p) * k, r, s]
}

/** the cubic detour from a to b: leaving each card on the side `sg` of the line, `d` px out */
function detour(a: Placed, b: Placed, sg: 1 | -1, d: number): number[] {
  const [p, q] = edge(a, b.x, b.y)
  const [r, s] = edge(b, a.x, a.y)
  const L = Math.hypot(r - p, s - q) || 1
  const nx = (-(s - q) / L) * sg, ny = ((r - p) / L) * sg
  const side = (n: Placed): [number, number] => {
    const k = Math.min((n.w / 2 + 6) / Math.abs(nx || 1e-9), (n.h / 2 + 6) / Math.abs(ny || 1e-9))
    return [n.x + nx * k, n.y + ny * k]
  }
  const [A0, A1] = side(a)
  const [C0, C1] = side(b)
  return [A0, A1, A0 + nx * d, A1 + ny * d, C0 + nx * d, C1 + ny * d, C0, C1]
}

/** a curve as a polyline of 16 pieces */
function quadPts(c: number[]): number[] {
  const [p, q, mx, my, r, s] = c
  const o: number[] = []
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, u = 1 - t
    o.push(u * u * p + 2 * u * t * mx + t * t * r, u * u * q + 2 * u * t * my + t * t * s)
  }
  return o
}
function cubicPts(c: number[]): number[] {
  const [A0, A1, P0, P1, Q0, Q1, C0, C1] = c
  const o: number[] = []
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, u = 1 - t
    o.push(u * u * u * A0 + 3 * u * u * t * P0 + 3 * u * t * t * Q0 + t * t * t * C0,
      u * u * u * A1 + 3 * u * u * t * P1 + 3 * u * t * t * Q1 + t * t * t * C1)
  }
  return o
}
/** how many of the straight lines `segs` the polyline `pts` crosses (each line once) */
function crossings(pts: number[], segs: readonly { s: number[] }[]): number {
  const o = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax))
  let n = 0
  for (const { s: [x1, y1, x2, y2] } of segs)
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], ay = pts[i + 1], bx = pts[i + 2], by = pts[i + 3]
      if (o(ax, ay, bx, by, x1, y1) * o(ax, ay, bx, by, x2, y2) < 0 && o(x1, y1, x2, y2, ax, ay) * o(x1, y1, x2, y2, bx, by) < 0) { n++; break }
    }
  return n
}

function quadHits(c: number[], cards: readonly Placed[], a: Placed, b: Placed): number {
  const [p, q, mx, my, r, s] = c
  return hits(c, (t, o) => {
    const u = 1 - t
    o[0] = u * u * p + 2 * u * t * mx + t * t * r
    o[1] = u * u * q + 2 * u * t * my + t * t * s
  }, 0.08, 0.93, 0.035, cards, a, b)
}

function cubicHits(c: number[], cards: readonly Placed[], a: Placed, b: Placed): number {
  const [A0, A1, P0, P1, Q0, Q1, C0, C1] = c
  return hits(c, (t, o) => {
    const u = 1 - t
    o[0] = u * u * u * A0 + 3 * u * u * t * P0 + 3 * u * t * t * Q0 + t * t * t * C0
    o[1] = u * u * u * A1 + 3 * u * u * t * P1 + 3 * u * t * t * Q1 + t * t * t * C1
  }, 0.04, 0.97, 0.03, cards, a, b)
}

/**
 * Each line's route, chosen from where the cards are heading (the review's rule): the plain bend .08 if it crosses
 * no card, else the bend that crosses fewest, fanned apart from the earlier lines leaving the same card, its bulge
 * capped at 110 px; if that still crosses cards, the sideways cubic (either side, 36/60/90 px out) that crosses fewer.
 */
export function planRoutes(lines: readonly Line[], at: ReadonlyMap<string, Placed>): Map<string, Route> {
  const out = new Map<string, Route>()
  const cards = [...at.values()]
  const fan = new Map<string, number[]>()
  // every line as drawn straight, edge to edge: what a bent line may cross
  const segs: { a: string; b: string; s: number[] }[] = []
  for (const l of lines) {
    const a = at.get(l.a), b = at.get(l.b)
    if (a && b) segs.push({ a: l.a, b: l.b, s: [...edge(a, b.x, b.y), ...edge(b, a.x, a.y)] })
  }
  for (const l of lines) {
    const a = at.get(l.a), b = at.get(l.b)
    if (!a || !b) continue
    const others = segs.filter((g) => g.a !== l.a && g.a !== l.b && g.b !== l.a && g.b !== l.b)
    let best = 0.08
    let bh = quadHits(quad(a, b, best), cards, a, b)
    // a line that must bend takes the bend through fewest cards, then across fewest other lines (either side may
    // clear the cards; the wrong one ties a knot with the lines beside it)
    if (bh > 0) {
      let bx = crossings(quadPts(quad(a, b, best)), others)
      for (const k of BENDS) {
        const c = quad(a, b, k)
        const h = quadHits(c, cards, a, b)
        if (h > bh) continue
        const x = crossings(quadPts(c), others)
        if (h < bh || x < bx) { bh = h; bx = x; best = k }
      }
    }
    const [p, q] = edge(a, b.x, b.y)
    const [r, s] = edge(b, a.x, a.y)
    const ang = Math.atan2(s - q, r - p)
    let used = fan.get(l.a)
    if (!used) fan.set(l.a, (used = []))
    for (const u of used) if (Math.abs(u - ang) < FAN) best += best >= 0 ? FAN_STEP : -FAN_STEP
    used.push(ang)
    const L = Math.hypot(r - p, s - q) || 1
    if (Math.abs(best) * L > MAX_BULGE) { best = (Math.sign(best) * MAX_BULGE) / L; bh = quadHits(quad(a, b, best), cards, a, b) }
    let route: Route = { k: best }
    if (bh > 0) {
      let dh = bh, dx = Infinity
      for (const sg of [1, -1] as const)
        for (const d of DETOURS) {
          const c = detour(a, b, sg, d)
          const h = cubicHits(c, cards, a, b)
          if (h >= bh || h > dh) continue
          const x = crossings(cubicPts(c), others)
          if (h < dh || x < dx) { dh = h; dx = x; route = { side: sg, d } }
        }
    }
    out.set(l.a + '>' + l.b, route)
  }
  return out
}

/**
 * The routes of the board's lines, chosen once per layout: `plan` recomputes only when the state or the layout
 * version changed (a new layout result, a new op), never while the cards only glide toward their places.
 */
export class LinkRouter {
  /** how often the routes were chosen (a test hook) */
  computes = 0
  private st: BoardState | null = null
  private ver = NaN
  private cur: { lines: Line[]; routes: Map<string, Route> } = { lines: [], routes: new Map() }

  plan(st: BoardState, version: number, targets: () => ReadonlyMap<string, Placed>): { lines: Line[]; routes: ReadonlyMap<string, Route> } {
    if (st !== this.st || version !== this.ver) {
      this.st = st
      this.ver = version
      const lines = boardLines(st)
      this.cur = { lines, routes: planRoutes(lines, targets()) }
      this.computes++
    }
    return this.cur
  }
}

/** `hover`: the card under the pointer (its side links show at full weight); `dev`: where the world lands in device
 *  pixels (hairlines are kept at least a device pixel wide, the split line on the pixel grid) */
export function drawLinks(ctx: LinkCtx, st: BoardState, pos: ReadonlyMap<string, Placed>, col: LinkColors = LIGHT,
  plan?: { lines: readonly Line[]; routes: ReadonlyMap<string, Route> }, hover: string | null = null, dev?: DevicePx): void {
  const ideas = ideasByQuestion(st)
  const lines = plan ? plan.lines : boardLines(st)
  // without a cached plan (a test, a one-off draw), routes come from the drawn places themselves
  const routes = plan ? plan.routes : planRoutes(lines, pos)
  for (const l of lines) {
    const a = pos.get(l.a)
    const b = pos.get(l.b)
    if (!a || !b) continue
    const r = routes.get(l.a + '>' + l.b) ?? { k: 0.08 }
    const lit = hover !== null && (l.a === hover || l.b === hover)
    style(ctx, col, (lit ? undefined : faint.get(l.t)) ?? LST[l.t] ?? LST.serves, dev)
    ctx.beginPath()
    if ('k' in r) {
      const [x1, y1, mx, my, x2, y2] = quad(a, b, r.k)
      ctx.moveTo(x1, y1)
      ctx.quadraticCurveTo(mx, my, x2, y2)
    } else {
      const [x1, y1, c1x, c1y, c2x, c2y, x2, y2] = detour(a, b, r.side, r.d)
      ctx.moveTo(x1, y1)
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x2, y2)
    }
    ctx.stroke()
  }

  for (const id of st.order) {
    const qn = st.nodes.get(id)
    if (!qn || qn.type !== 'q' || !qn.open || !qn.vis) continue
    const q = pos.get(id)
    const pn = anchorOf(st, qn)
    const p = pn && pos.get(pn.id)
    if (!q || !p) continue
    // the frontier: a dashed trail leading on, away from where the question came from
    const a = Math.atan2(q.y - p.y, q.x - p.x)
    const [x, y] = edge(q, q.x + Math.cos(a) * 999, q.y + Math.sin(a) * 999)
    style(ctx, col, { c: 'ink3', w: 0.8, dash: [2, 6] }, dev)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + Math.cos(a + 0.3) * 60, y + Math.sin(a + 0.3) * 60, x + Math.cos(a) * 130, y + Math.sin(a) * 130)
    ctx.stroke()
  }

  for (const [qid, ks] of ideas) {
    const qn = st.nodes.get(qid)
    if (!qn || qn.type !== 'q' || !qn.open || !qn.vis || shapeOf(st, qn, ks) !== 'split') continue
    const q = pos.get(qid)
    if (!q) continue
    const placed = ks.map((k) => pos.get(k.id)).filter((k): k is Placed => !!k)
    if (!placed.length) continue
    // the side the ideas grew toward, and how far the two packs reach along it
    const side = placed.reduce((s, k) => s + (k.x - q.x), 0) >= 0 ? 1 : -1
    const e0 = q.w / 2 + 36
    let far = e0
    for (const k of placed) far = Math.max(far, side * (k.x - q.x) + k.w / 2 + GAP)
    const g = dev ? onGrid(q.y, 1, dev) : { y: q.y, w: 1 }
    style(ctx, col, { c: 'rule', w: g.w, dash: [1, 5] }, dev)
    ctx.beginPath()
    ctx.moveTo(q.x + side * e0, g.y)
    ctx.lineTo(q.x + side * far, g.y)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}
