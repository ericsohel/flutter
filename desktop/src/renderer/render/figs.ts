/**
 * Built-in figures the board draws without asking anyone (ported from the prototype's arrFig / autoFig): an array
 * as a row of cells with indices, and, for "→ [i, j]", an arc over the answer pair. The rest of the figures come in
 * Plan 3; anything these cannot draw returns null (no figure, never a crash).
 */
import type { Fig, FigEl } from '../../shared/types'

export interface ArrOpts { hl?: number[]; red?: number[]; arc?: string; ptr?: Array<[number, string]>; note?: string; caption?: string }

export function arrFig(v: Array<string | number>, o: ArrOpts = {}): Fig {
  const w = Math.min(32, Math.floor(214 / Math.max(1, v.length)))
  const h = 26, pad = 6, top = o.arc ? 34 : 6
  const els: FigEl[] = []
  v.forEach((x, i) => {
    const X = pad + i * w
    els.push({ t: 'rect', x: X, y: top, w, h, hl: !!o.hl?.includes(i), red: !!o.red?.includes(i) })
    els.push({ t: 'text', x: X + w / 2, y: top + h / 2 + 4, s: x, anchor: 'middle', mono: 1 })
    els.push({ t: 'text', x: X + w / 2, y: top + h + 12, s: i, anchor: 'middle', dim: 1 })
  })
  let H = top + h + 16
  let W = pad * 2 + v.length * w
  if (o.arc && o.hl) {
    const [a, b] = o.hl
    const xa = pad + a * w + w / 2, xb = pad + b * w + w / 2
    els.push({ t: 'path', d: 'M' + xa + ' ' + (top - 2) + ' C' + xa + ' ' + (top - 26) + ' ' + xb + ' ' + (top - 26) + ' ' + xb + ' ' + (top - 2) })
    els.push({ t: 'text', x: (xa + xb) / 2, y: 10, s: o.arc, anchor: 'middle', italic: 1 })
  }
  if (o.ptr) {
    for (const [i, l] of o.ptr) {
      const X = pad + i * w + w / 2
      els.push({ t: 'arrow', x1: X, y1: H + 20, x2: X, y2: H + 2 })
      els.push({ t: 'text', x: X, y: H + 33, s: l, anchor: 'middle', italic: 1 })
    }
    H += 38
  }
  if (o.note) {
    els.push({ t: 'text', x: pad, y: H + 12, s: o.note, italic: 1 })
    H += 18
    W = Math.max(W, pad + o.note.length * 6.4)
  }
  const f: Fig = { w: W, h: H, els }
  if (o.caption) f.caption = o.caption
  return f
}

/** the first array of 2–10 numbers in the text, drawn; "→ [i, j]" (and "target = t") marks the answer pair */
export function autoFig(text: string): Fig | null {
  const m = String(text).match(/\[([-\d\s,]+)\]/)
  if (!m) return null
  const v = m[1].split(',').map((s) => s.trim()).filter(Boolean)
  if (v.length < 2 || v.length > 10) return null
  const ans = String(text).match(/→\s*\[(\d+)\s*,\s*(\d+)\]/)
  const t = String(text).match(/target\s*=?\s*(-?\d+)/)
  if (!ans) return arrFig(v)
  const a = +ans[1], b = +ans[2]
  return arrFig(v, { hl: [a, b], arc: t && v[a] != null && v[b] != null ? v[a] + ' + ' + v[b] + ' = ' + t[1] : '' })
}
