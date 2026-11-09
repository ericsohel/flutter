/**
 * Text with maths (port of the prototype's esc / tex / rich). `$…$` is inline maths and `$$…$$` display maths,
 * rendered by KaTeX as MathML. A KaTeX failure falls back to the raw TeX, escaped, in italics. A number or list of
 * numbers in `$…$` (`$5$`, `$1, 2, 3$`) is just the numbers, plain; money (`$5, $10`) is left as written.
 * Also the prototype's ink diagrams (figSVG / figHTML): a figure spec drawn as an SVG whose strokes draw themselves.
 */
import katex from 'katex'
import type { Fig, FigEl } from '../../shared/types'
import { graphemes } from '../../shared/text'
import { figObstacles, labelBox, tidyLabelsLint } from '../agents/figlint'
import { normFig } from '../agents/guards'

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
/** HTML-escape (text and attribute values); a missing value is empty */
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c])

/** a one-letter Latin identifier, which MathML would turn into a Mathematical Italic code point (𝑛, from a math font):
 *  marked to stay the letter itself, set in the board's serif italic (styles.css `.katex mi.it`) */
const LETTER = /<mi>([A-Za-z])<\/mi>/g

export function tex(t: string, display: boolean): string {
  try {
    const h = katex.renderToString(t, { output: 'mathml', displayMode: display, throwOnError: false, strict: false })
    if (!h.includes('katex-error')) return h.replace(LETTER, '<mi class="it">$1</mi>')
  } catch {
    // fall through to the plain fallback
  }
  return '<i>' + esc(t) + '</i>'
}

/** numbers in maths: `$10$`, `$1, 2, 3$`, `$-1.5$` */
const NUMS = /^\$-?\d[\d.]*(?:,\s?-?\d[\d.]*)*\$$/
/** money and other digit runs that are not maths: `$5, $` from "$5, $10" */
const DIGITS = /^\$[\d.,\s]+\$$/

/** a `\$` while the text is split: a dollar sign that opens no maths (restored as `$` in text, `\$` in maths and code) */
const DOLLAR = '\u0000'
const restore = (s: string, as: string): string => s.split(DOLLAR).join(as)

/** text and maths (no code) */
function maths(s: string): string {
  return s
    .split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/g)
    .map((p) => {
      if (p.startsWith('$$') && p.length > 4) return tex(restore(p.slice(2, -2), '\\$'), true)
      if (p.startsWith('$') && p.length > 2 && p.endsWith('$')) {
        if (NUMS.test(p)) return esc(p.slice(1, -1))
        if (!DIGITS.test(p)) return tex(restore(p.slice(1, -1), '\\$'), false)
      }
      return restore(esc(p), '$')
    })
    .join('')
}

/**
 * Text with maths and inline code: `` `code` `` (on one line) is shown as written in the mono face, never as maths;
 * `\$` is a dollar sign that opens no maths (inside maths it stays KaTeX's own `\$`).
 */
export function rich(s: string): string {
  return String(s ?? '')
    .replace(/\u0000/g, '')
    .replace(/\\\$/g, DOLLAR)
    .split(/(`[^`\n]+`)/g)
    .map((p, i) => (i % 2 ? '<code>' + esc(restore(p.slice(1, -1), '\\$')) + '</code>' : maths(p)))
    .join('')
}

// ---------- ink diagrams (port of the prototype's figSVG / figHTML, L281-297) ----------

type AnyEl = FigEl & Record<string, unknown>
const cl = (v: unknown, a: number, b: number): number => Math.max(a, Math.min(b, +(v as number) || 0))
const num = (v: unknown): number => +(v as number) || 0
const r1 = (v: number): number => Math.round(v * 10) / 10

/** a figure is drawn at most this large (px); a larger one is drawn smaller, its shape kept */
export const FIG_MAX_W = 230
export const FIG_MAX_H = 150
/** ink past a shape's outline (half the thick stroke, a dot's radius) */
const INK = 2
/** a fitted figure's block is never narrower than this, so its caption stays readable */
const FIT_MIN_W = 120

/**
 * What a figure actually covers: every shape's outline (the lint's own segments: lines, arrows with their heads,
 * rects, circles, dots, paths) and every label's box as the lint measures it, plus 2 px of ink. The figure is drawn
 * in exactly this box: its spec's `w` and `h` are only a hint, so no spare white space is left around it (Plan 3
 * Task 2: boxes fit their content). An empty figure is a 40 × 20 box at the origin.
 */
export function figBounds(f: Fig): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  const see = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
  }
  for (const [ax, ay, bx, by] of figObstacles(f.els)) { see(ax, ay); see(bx, by) }
  for (const e0 of f.els) {
    const e = e0 as AnyEl
    if (e.t === 'arrow') { see(num(e.x2) - 6, num(e.y2) - 6); see(num(e.x2) + 6, num(e.y2) + 6) }
    else if (e.t === 'text') {
      const b = labelBox(e)
      see(b.x, b.y); see(b.x + b.w, b.y + b.h)
    }
  }
  if (x0 === Infinity) return { x: 0, y: 0, w: 40, h: 20 }
  return { x: r1(x0 - INK), y: r1(y0 - INK), w: r1(x1 - x0 + 2 * INK), h: r1(y1 - y0 + 2 * INK) }
}

/** the size a figure is drawn at: its bounds, made smaller (never larger) to fit FIG_MAX_W × FIG_MAX_H */
function drawnSize(b: { w: number; h: number }): { w: number; h: number } {
  const k = Math.min(1, FIG_MAX_W / b.w, FIG_MAX_H / b.h)
  return { w: r1(b.w * k), h: r1(b.h * k) }
}

/** the prototype's figHTML tidy (L296): long labels into the caption (normFig), then each label stepped into clear
 *  space by the lint's own tidyLabels (L267-276), and a label with nowhere clear moved to the caption (`a · b`), so
 *  what is drawn is exactly what figIssues checked. The one tidyLabels: the older, simpler copy is gone. */
function tidied(f0: Fig): Fig {
  const f = normFig(f0)
  const els = tidyLabelsLint(f.els)
  const dropped = els.filter((e) => e._drop).map((e) => String((e as { s?: unknown }).s ?? ''))
  const kept = els.filter((e) => !e._drop).map(({ _drop, ...e }) => e as FigEl)
  const out: Fig = { ...f, els: kept }
  if (dropped.length) out.caption = (f.caption ? String(f.caption).trim().replace(/[.;,]?$/, '.') + ' ' : '') + dropped.join(' · ')
  return out
}

function svgOf(f: Fig, extra: string): string {
  const b = figBounds(f)
  const d = drawnSize(b)
  let s = '<svg class="ink' + (extra ? ' ' + extra : '') + '" width="' + d.w + '" height="' + d.h + '" viewBox="' + b.x + ' ' + b.y + ' ' + b.w + ' ' + b.h + '" role="img" aria-label="' + esc(f.caption || 'diagram') + '">'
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

/** a figure spec as an ink SVG whose strokes draw themselves (labels tidied first; one with nowhere clear is left out) */
export function figSVG(f0: Fig | null | undefined, extra = ''): string {
  if (!f0 || !Array.isArray(f0.els)) return ''
  return svgOf(tidied(f0), extra)
}

/**
 * The figure with its caption (labels tidied, as figSVG; a dropped label joins the caption). `fit`: the block is
 * exactly as wide as the drawn figure (at least 120 px), so the caption wraps under it and the card around it is the
 * figure's width plus the card's own padding (a diagram card, Plan 3 Task 2).
 */
export function figHTML(f0: Fig, red = false, fit = false): string {
  const f = Array.isArray(f0?.els) ? tidied(f0) : f0
  const svg = Array.isArray(f?.els) ? svgOf(f, red ? 'red' : '') : ''
  const open = fit && svg ? '<div class="dg fit" style="width:' + Math.max(FIT_MIN_W, drawnSize(figBounds(f)).w) + 'px">' : '<div class="dg">'
  return open + svg + (f?.caption ? '<div class="cap" dir="auto">' + rich(f.caption) + '</div>' : '') + '</div>'
}
