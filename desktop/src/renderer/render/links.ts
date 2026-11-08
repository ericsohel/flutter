/**
 * The board's lines (port of the prototype's LST and drawLinks), drawn on a 2D canvas from the drawn (spring)
 * positions, behind the cards (whose paper background hides each line's end).
 * - every link is a gentle quadratic curve between the two cards' edges (6 px outside each box);
 * - `serves` goes from a chain card to its predecessor in the chain (the first card serves the question);
 * - `sub` goes from a question to its anchor (the idea it grew from, if shown, else its parent);
 * - an open question trails a dashed frontier line outward, away from its anchor;
 * - an open split question shows its divide: a dotted rule between what holds and what broke.
 * A link to a hidden (folded) or not-yet-placed card is not drawn. Struck cards keep their lines, as in the prototype.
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
  setLineDash(d: number[]): void
  stroke(): void
}

export interface LinkColors { ink: string; ink2: string; ink3: string; red: string; rule: string }
const LIGHT: LinkColors = { ink: '#1b1916', ink2: '#5c5750', ink3: '#9a948a', red: '#b3362c', rule: '#d9d2c4' }

type Style = { c: keyof LinkColors; w: number; a?: number; dash?: number[] }
export const LST: Record<LinkType, Style> = {
  serves: { c: 'ink3', w: 0.7, a: 0.7 },
  sub: { c: 'ink2', w: 1 },
  refutes: { c: 'red', w: 1.1 },
  opens: { c: 'red', w: 0.9, dash: [3, 4] },
  corrects: { c: 'red', w: 0.9, dash: [1, 4] },
  uses: { c: 'ink2', w: 0.8, dash: [5, 4] }
}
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

function style(ctx: LinkCtx, col: LinkColors, s: Style): void {
  ctx.strokeStyle = col[s.c]
  ctx.lineWidth = s.w
  ctx.globalAlpha = s.a ?? 1
  ctx.setLineDash(s.dash ?? NO_DASH)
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

export function drawLinks(ctx: LinkCtx, st: BoardState, pos: ReadonlyMap<string, Placed>, col: LinkColors = LIGHT): void {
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

  for (const L of st.links) {
    const an = st.nodes.get(L.a)
    if (!an) continue
    const bn = L.t === 'sub' ? anchorOf(st, an) : st.nodes.get(L.t === 'serves' ? prevOf.get(L.a) ?? L.b : L.b)
    if (!bn || !an.vis || !bn.vis) continue
    const a = pos.get(an.id)
    const b = pos.get(bn.id)
    if (!a || !b) continue
    const [x1, y1] = edge(a, b.x, b.y)
    const [x2, y2] = edge(b, a.x, a.y)
    const mx = (x1 + x2) / 2 + (y2 - y1) * 0.08
    const my = (y1 + y2) / 2 - (x2 - x1) * 0.08
    style(ctx, col, LST[L.t] ?? LST.serves)
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.quadraticCurveTo(mx, my, x2, y2)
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
    style(ctx, col, { c: 'ink3', w: 0.8, dash: [2, 6] })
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
    style(ctx, col, { c: 'rule', w: 1, dash: [1, 5] })
    ctx.beginPath()
    ctx.moveTo(q.x + side * e0, q.y)
    ctx.lineTo(q.x + side * far, q.y)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}
