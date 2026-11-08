/**
 * Text with maths (port of the prototype's esc / tex / rich). `$…$` is inline maths and `$$…$$` display maths,
 * rendered by KaTeX as MathML. A KaTeX failure falls back to the raw TeX, escaped, in italics. A number or list of
 * numbers in `$…$` (`$5$`, `$1, 2, 3$`) is just the numbers, plain; money (`$5, $10`) is left as written.
 * Also the prototype's ink diagrams (figSVG / figHTML): a figure spec drawn as an SVG whose strokes draw themselves.
 */
import katex from 'katex'
import type { Fig, FigEl } from '../../shared/types'
import { graphemes } from '../../shared/text'

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
/** HTML-escape (text and attribute values); a missing value is empty */
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c])

export function tex(t: string, display: boolean): string {
  try {
    const h = katex.renderToString(t, { output: 'mathml', displayMode: display, throwOnError: false, strict: false })
    if (!h.includes('katex-error')) return h
  } catch {
    // fall through to the plain fallback
  }
  return '<i>' + esc(t) + '</i>'
}

/** numbers in maths: `$10$`, `$1, 2, 3$`, `$-1.5$` */
const NUMS = /^\$-?\d[\d.]*(?:,\s?-?\d[\d.]*)*\$$/
/** money and other digit runs that are not maths: `$5, $` from "$5, $10" */
const DIGITS = /^\$[\d.,\s]+\$$/

export function rich(s: string): string {
  return String(s ?? '')
    .split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/g)
    .map((p) => {
      if (p.startsWith('$$') && p.length > 4) return tex(p.slice(2, -2), true)
      if (p.startsWith('$') && p.length > 2 && p.endsWith('$')) {
        if (NUMS.test(p)) return esc(p.slice(1, -1))
        if (!DIGITS.test(p)) return tex(p.slice(1, -1), false)
      }
      return esc(p)
    })
    .join('')
}

// ---------- ink diagrams (port of the prototype's tidyLabels / figSVG / figHTML) ----------

type AnyEl = FigEl & Record<string, unknown>
const cl = (v: unknown, a: number, b: number): number => Math.max(a, Math.min(b, +(v as number) || 0))
const num = (v: unknown): number => +(v as number) || 0

/** labels never sit on each other, or across a line, arrow or circle: they step into clear space */
function tidyLabels(els: FigEl[]): FigEl[] {
  const segs: number[][] = []
  for (const e0 of els) {
    const e = e0 as AnyEl
    if (e.t === 'line' || e.t === 'arrow') segs.push([num(e.x1), num(e.y1), num(e.x2), num(e.y2)])
    if (e.t === 'circle' || e.t === 'ellipse') {
      const rx = num(e.r || e.rx), ry = num(e.r || e.ry), cx = num(e.cx), cy = num(e.cy)
      for (let k = 0; k < 12; k++) {
        const a1 = (k / 12) * 6.283, a2 = ((k + 1) / 12) * 6.283
        segs.push([cx + rx * Math.cos(a1), cy + ry * Math.sin(a1), cx + rx * Math.cos(a2), cy + ry * Math.sin(a2)])
      }
    }
  }
  const crosses = (x: number, y: number, w: number) =>
    segs.some(([x1, y1, x2, y2]) => {
      for (let k = 0; k <= 16; k++) {
        const px = x1 + ((x2 - x1) * k) / 16, py = y1 + ((y2 - y1) * k) / 16
        if (px > x - 2 && px < x + w + 2 && py > y - 12 && py < y + 3) return true
      }
      return false
    })
  const placed: { x: number; y: number; w: number }[] = []
  const out: FigEl[] = []
  for (const e0 of els) {
    if (e0.t !== 'text') { out.push(e0); continue }
    const e = { ...e0 }
    const w = String(e.s ?? '').length * (e.mono ? 7.2 : 6.4)
    const dx = e.anchor === 'middle' ? -w / 2 : e.anchor === 'end' ? -w : 0
    const ok = (x: number, y: number) =>
      !placed.some((b) => x < b.x + b.w + 4 && x + w + 4 > b.x && y - 11 < b.y + 3 && y + 3 > b.y - 11) && !crosses(x, y, w)
    const x0 = num(e.x) + dx, y0 = num(e.y)
    const tries = [[0, 0], [0, 14], [0, -14], [12, 0], [-12, 0], [w / 2 + 10, 0], [-(w / 2 + 10), 0], [0, 28], [0, -28], [w + 14, 0], [-(w + 14), 0]]
    const best = tries.find(([mx, my]) => ok(x0 + mx, y0 + my))
    if (best) { e.x = num(e.x) + best[0]; e.y = y0 + best[1] }
    if (num(e.x) + dx < 2) e.x = 2 - dx
    if (num(e.y) < 12) e.y = 12
    placed.push({ x: num(e.x) + dx, y: num(e.y), w })
    out.push(e)
  }
  return out
}

export function figSVG(f0: Fig | null | undefined, extra = ''): string {
  if (!f0 || !Array.isArray(f0.els)) return ''
  const f = { ...f0, els: tidyLabels(f0.els) }
  const texts = f.els.filter((e) => e.t === 'text') as Extract<FigEl, { t: 'text' }>[]
  const W = cl(Math.max(num(f.w), ...texts.map((e) => num(e.x) + (e.anchor === 'middle' ? String(e.s ?? '').length * 3.2 : e.anchor === 'end' ? 0 : String(e.s ?? '').length * 6.4) + 4)), 40, 340)
  const H = cl(Math.max(num(f.h), ...texts.map((e) => num(e.y) + 6)), 20, 260)
  let s = '<svg class="ink' + (extra ? ' ' + extra : '') + '" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(f.caption || 'diagram') + '">'
  for (const e0 of f.els.slice(0, 140)) {
    const e = e0 as AnyEl
    const c = (e.hl ? ' hl' : '') + (e.red ? ' red' : '') + (e.dim ? ' dimst' : '')
    const P = ' pathLength="1" class="' + c + '"' + (e.dash ? ' stroke-dasharray="3 4"' : '')
    const n = (k: string) => cl(e[k], -20, 400)
    if (e.t === 'line') s += '<line x1="' + n('x1') + '" y1="' + n('y1') + '" x2="' + n('x2') + '" y2="' + n('y2') + '"' + P + '/>'
    else if (e.t === 'arrow') {
      const x1 = n('x1'), y1 = n('y1'), x2 = n('x2'), y2 = n('y2'), a = Math.atan2(y2 - y1, x2 - x1), h = 6
      s += '<path d="M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2 + ' M' + (x2 - h * Math.cos(a - 0.45)) + ' ' + (y2 - h * Math.sin(a - 0.45)) + ' L' + x2 + ' ' + y2 + ' L' + (x2 - h * Math.cos(a + 0.45)) + ' ' + (y2 - h * Math.sin(a + 0.45)) + '"' + P + '/>'
    } else if (e.t === 'circle') s += '<circle cx="' + n('cx') + '" cy="' + n('cy') + '" r="' + cl(e.r, 1, 200) + '"' + P + '/>'
    else if (e.t === 'ellipse') s += '<ellipse cx="' + n('cx') + '" cy="' + n('cy') + '" rx="' + cl(e.rx, 1, 200) + '" ry="' + cl(e.ry, 1, 200) + '"' + P + '/>'
    else if (e.t === 'dot') s += '<circle class="dot" cx="' + n('cx') + '" cy="' + n('cy') + '" r="2.4"/>'
    else if (e.t === 'rect') s += '<rect x="' + n('x') + '" y="' + n('y') + '" width="' + cl(e.w, 1, 340) + '" height="' + cl(e.h, 1, 260) + '" rx="1.5"' + P + '/>'
    else if (e.t === 'path' && /^[MLCQSTHVAZmlcqsthvaz0-9\s.,-]+$/.test(String(e.d ?? ''))) s += '<path d="' + String(e.d).slice(0, 800) + '"' + P + '/>'
    else if (e.t === 'text') {
      const k = (e.mono ? 'mono ' : '') + (e.italic ? 'it ' : '') + (e.dim ? 'dim ' : '') + (e.red ? 'red' : '')
      const anchor = e.anchor === 'start' || e.anchor === 'middle' || e.anchor === 'end' ? e.anchor : 'start'
      s += '<text x="' + n('x') + '" y="' + n('y') + '" class="' + k + '" text-anchor="' + anchor + '"' + (e.size && !e.dim ? ' style="font-size:' + cl(e.size, 8, 20) + 'px"' : '') + '>' + esc(graphemes(String(e.s ?? '')).slice(0, 48).join('')) + '</text>'
    }
  }
  return s + '</svg>'
}

export function figHTML(f: Fig, red = false): string {
  return '<div class="dg">' + figSVG(f, red ? 'red' : '') + (f.caption ? '<div class="cap" dir="auto">' + rich(f.caption) + '</div>' : '') + '</div>'
}
