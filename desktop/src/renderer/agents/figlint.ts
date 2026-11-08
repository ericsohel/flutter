/**
 * The prototype's figure lint helpers (app/lantern/lantern.html L243-276), used by figIssues.
 * Note: render/rich.ts has an older, simpler tidyLabels for drawing; this is the prototype's current one, kept apart so
 * the lint counts exactly what the prototype counted.
 */
import type { FigEl } from '../../shared/types'

type El = FigEl & Record<string, unknown> & { _drop?: boolean }
type Seg = [number, number, number, number]
interface Box { x: number; y: number; w: number; h: number }

const nv = (e: El, k: string): number => +(e[k] as number) || 0

/** L243-260: every line a label must keep clear of */
export function figObstacles(els: FigEl[]): Seg[] {
  const segs: Seg[] = []
  const add = (x1: number, y1: number, x2: number, y2: number) => {
    if ([x1, y1, x2, y2].every(Number.isFinite)) segs.push([x1, y1, x2, y2])
  }
  const ring = (cx: number, cy: number, rx: number, ry: number, n = 16) => {
    for (let k = 0; k < n; k++) {
      const a1 = (k / n) * 6.283, a2 = ((k + 1) / n) * 6.283
      add(cx + rx * Math.cos(a1), cy + ry * Math.sin(a1), cx + rx * Math.cos(a2), cy + ry * Math.sin(a2))
    }
  }
  for (const e0 of els) {
    const e = e0 as El
    const n = (k: string) => nv(e, k)
    if (e.t === 'line' || e.t === 'arrow') add(n('x1'), n('y1'), n('x2'), n('y2'))
    else if (e.t === 'rect') {
      const x = n('x'), y = n('y'), w = n('w'), h = n('h')
      add(x, y, x + w, y); add(x + w, y, x + w, y + h); add(x + w, y + h, x, y + h); add(x, y + h, x, y)
    } else if (e.t === 'circle' || e.t === 'ellipse') ring(n('cx'), n('cy'), +((e.r || e.rx) as number) || 0, +((e.r || e.ry) as number) || 0)
    else if (e.t === 'dot') ring(n('cx'), n('cy'), 3, 3, 8)
    else if (e.t === 'path') {
      const tk = String(e.d || '').match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) || []
      let i = 0, cmd = 'M', cx = 0, cy = 0, sx = 0, sy = 0
      const num = () => +tk[i++]
      while (i < tk.length) {
        if (/[A-Za-z]/.test(tk[i])) cmd = tk[i++]
        const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? cx : 0, oy = rel ? cy : 0
        if (C === 'Z') { add(cx, cy, sx, sy); cx = sx; cy = sy; continue }
        if (C === 'M') { cx = ox + num(); cy = oy + num(); sx = cx; sy = cy; cmd = rel ? 'l' : 'L'; continue }
        if (C === 'L') { const x = ox + num(), y = oy + num(); add(cx, cy, x, y); cx = x; cy = y; continue }
        if (C === 'H') { const x = (rel ? cx : 0) + num(); add(cx, cy, x, cy); cx = x; continue }
        if (C === 'V') { const y = (rel ? cy : 0) + num(); add(cx, cy, cx, y); cy = y; continue }
        if (C === 'C' || C === 'Q') {
          const pts = C === 'C'
            ? [[ox + num(), oy + num()], [ox + num(), oy + num()], [ox + num(), oy + num()]]
            : [[ox + num(), oy + num()], [ox + num(), oy + num()]]
          const P = [[cx, cy], ...pts]
          let px = cx, py = cy
          for (let k = 1; k <= 12; k++) {
            const t = k / 12
            let q = P.map((p) => p.slice())
            while (q.length > 1) q = q.slice(1).map((p, j) => [q[j][0] + (p[0] - q[j][0]) * t, q[j][1] + (p[1] - q[j][1]) * t])
            add(px, py, q[0][0], q[0][1]); px = q[0][0]; py = q[0][1]
          }
          cx = pts[pts.length - 1][0]; cy = pts[pts.length - 1][1]
          continue
        }
        i++
      }
    }
  }
  return segs
}

const labelSize = (e: El): number => (e.dim ? 10 : +(e.size as number) || (e.mono ? 12 : 12.5))
const labelW = (e: El): number => String(e.s ?? '').length * labelSize(e) * (e.mono ? 0.6 : 0.52)

/** L264 */
export function labelBox(e: El): Box {
  const z = labelSize(e), w = labelW(e)
  const x = (+(e.x as number) || 0) - (e.anchor === 'middle' ? w / 2 : e.anchor === 'end' ? w : 0)
  const y = +(e.y as number) || 0
  return { x, y: y - 0.72 * z, w, h: 0.92 * z }
}

/** L265 */
export function segHitsBox([x1, y1, x2, y2]: Seg, b: Box, m = 1): boolean {
  const L = Math.hypot(x2 - x1, y2 - y1), n = Math.max(8, Math.ceil(L / 2))
  for (let k = 0; k <= n; k++) {
    const px = x1 + ((x2 - x1) * k) / n, py = y1 + ((y2 - y1) * k) / n
    if (px > b.x - m && px < b.x + b.w + m && py > b.y - m && py < b.y + b.h + m) return true
  }
  return false
}

/** L267-276: each label steps into clear space; one with nowhere clear is marked `_drop` (it goes to the caption) */
export function tidyLabelsLint(els: FigEl[]): El[] {
  const segs = figObstacles(els)
  const placed: Box[] = []
  const out: El[] = []
  const clear = (b: Box) =>
    !placed.some((p) => b.x < p.x + p.w + 4 && b.x + b.w + 4 > p.x && b.y < p.y + p.h + 2 && b.y + b.h + 2 > p.y) && !segs.some((s) => segHitsBox(s, b))
  for (const e0 of els) {
    if (e0.t !== 'text') { out.push(e0 as El); continue }
    const e = { ...e0 } as El
    const b0 = labelBox(e), w = b0.w
    let best: [number, number] | null = null
    const moves: Array<[number, number]> = [[0, 0]]
    for (const r of [8, 14, 20, 28, 36, 48, 60, 76])
      moves.push([0, -r], [0, r], [-(r + w / 4), 0], [r + w / 4, 0], [-(r + w / 4), -r], [r + w / 4, -r], [-(r + w / 4), r], [r + w / 4, r])
    for (const [mx, my] of moves) {
      const b = { ...b0, x: b0.x + mx, y: b0.y + my }
      if (b.x >= -1 && b.y >= -1 && clear(b)) { best = [mx, my]; break }
    }
    if (best) { e.x = (+(e.x as number) || 0) + best[0]; e.y = (+(e.y as number) || 0) + best[1] }
    else { e._drop = true; out.push(e); continue }
    const bb = labelBox(e)
    if (bb.x < 2) e.x = (+(e.x as number) || 0) + (2 - bb.x)
    if ((+(e.y as number) || 0) < 12) e.y = 12
    placed.push(labelBox(e))
    out.push(e)
  }
  return out
}
