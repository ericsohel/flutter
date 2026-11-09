import { describe, it, expect } from 'vitest'
import { rich } from '../../src/renderer/render/rich'

describe('rich', () => {
  it('renders $…$ maths with KaTeX (MathML)', () => {
    expect(rich('$O(n)$')).toContain('<math')
  })
  it('one-letter identifiers stay the letter, marked for the serif italic (never a Mathematical Italic code point)', () => {
    const h = rich('$n^2 + k$ and $\\alpha + \\sin x$')
    expect(h).toContain('<mi class="it">n</mi>')
    expect(h).toContain('<mi class="it">k</mi>')
    expect(h).toContain('<mi class="it">x</mi>')
    expect(h).not.toMatch(/<mi class="it">(α|sin)<\/mi>/)
  })
  it('renders $$…$$ as display maths', () => {
    expect(rich('$$x^2$$')).toContain('display="block"')
  })
  it('falls back to escaped italic raw text when KaTeX cannot parse', () => {
    const h = rich('$\\frac{1}{$')
    expect(h).not.toContain('<math')
    expect(h).not.toContain('katex-error')
    expect(h).toContain('\\frac{1}{')
    expect(h).toContain('<i>')
  })
  it('escapes HTML', () => {
    expect(rich('<b>')).toBe('&lt;b&gt;')
    expect(rich('a & "b"')).toBe('a &amp; &quot;b&quot;')
  })
  it('keeps a digits-only $…$ plain', () => {
    expect(rich('$5$')).toBe('5')
    expect(rich('$1, 2, 3$')).toBe('1, 2, 3')
  })
  it('leaves money alone', () => {
    expect(rich('costs $5, $10 total')).toBe('costs $5, $10 total')
  })
  it('mixes text and maths', () => {
    const h = rich('time $O(n^2)$ <ok>')
    expect(h.startsWith('time ')).toBe(true)
    expect(h).toContain('<math')
    expect(h.endsWith(' &lt;ok&gt;')).toBe(true)
  })
  it('inline `code` is code: escaped, in the mono face, never maths', () => {
    expect(rich('call `two_sum(nums, t)` once')).toBe('call <code>two_sum(nums, t)</code> once')
    expect(rich('`a < b && $x$`')).toBe('<code>a &lt; b &amp;&amp; $x$</code>')
    // a lone backtick stays as written
    expect(rich('it`s')).toBe('it`s')
    // maths around code still renders
    const h = rich('$x^2$ and `x**2`')
    expect(h).toContain('<math')
    expect(h.endsWith(' and <code>x**2</code>')).toBe(true)
  })
  it('\\$ is a dollar sign, never the start of maths', () => {
    expect(rich('costs \\$5 and \\$x$ here')).toBe('costs $5 and $x$ here')
    expect(rich('pay \\$3, then $n^2$')).toMatch(/^pay \$3, then <span class="katex"><math/)
    // inside maths a \\$ is KaTeX's own (a dollar in the formula)
    expect(rich('$\\$5 + x$')).toContain('<math')
  })
})

import { figSVG, figHTML } from '../../src/renderer/render/rich'
describe('figSVG', () => {
  it('draws ink elements and escapes labels', () => {
    const s = figSVG({ w: 100, h: 60, els: [{ t: 'line', x1: 0, y1: 0, x2: 50, y2: 50 }, { t: 'text', x: 10, y: 20, s: '<x>' }, { t: 'path', d: 'M0 0 L1 1"/><script>' }] })
    expect(s.startsWith('<svg class="ink"')).toBe(true)
    expect(s).toContain('<line')
    expect(s).toContain('&lt;x&gt;')
    expect(s).not.toContain('<script>')
  })
  it('wraps with a caption', () => {
    expect(figHTML({ w: 40, h: 20, els: [], caption: 'a $O(1)$' }, true)).toMatch(/^<div class="dg"><svg class="ink red".*<div class="cap" dir="auto">a .*<math/)
  })
})

import { figBounds, FIG_MAX_W, FIG_MAX_H } from '../../src/renderer/render/rich'
import { figIssues } from '../../src/renderer/agents/guards'
import { tidyLabelsLint } from '../../src/renderer/agents/figlint'
import type { Fig } from '../../src/shared/types'
describe('figures fit their content (Plan 3 Task 2)', () => {
  it('the box is the drawing\'s own bounds plus 2 px: no spare white space, whatever w and h the spec says', () => {
    const f: Fig = { w: 260, h: 170, els: [{ t: 'rect', x: 100, y: 80, w: 30, h: 30 }] }
    expect(figBounds(f)).toEqual({ x: 98, y: 78, w: 34, h: 34 })
    const s = figSVG(f)
    expect(s).toContain('viewBox="98 78 34 34"')
    expect(s).toContain('width="34" height="34"')
  })
  it('labels count with the lint\'s own measure, and a large figure is drawn smaller to fit 230 × 150 (its shape kept)', () => {
    const f: Fig = { w: 10, h: 10, els: [{ t: 'line', x1: 0, y1: 0, x2: 460, y2: 0 }, { t: 'text', x: 0, y: 40, s: 'abc' }] }
    const b = figBounds(f)
    expect(b.y + b.h).toBeGreaterThan(40)
    const s = figSVG(f)
    const [, w, h] = s.match(/width="([\d.]+)" height="([\d.]+)"/)!.map(Number)
    expect(w).toBeLessThanOrEqual(FIG_MAX_W)
    expect(h).toBeLessThanOrEqual(FIG_MAX_H)
    expect(w / h).toBeCloseTo(b.w / b.h, 1)
  })
  it('fitted, the figure\'s block is exactly as wide as the figure (the caption wraps under it)', () => {
    const f: Fig = { w: 260, h: 170, els: [{ t: 'rect', x: 100, y: 80, w: 150, h: 30 }], caption: 'a long caption that would otherwise widen the card' }
    expect(figHTML(f, false, true)).toMatch(/^<div class="dg fit" style="width:154px">/)
    // never narrower than a readable caption
    expect(figHTML({ ...f, els: [{ t: 'rect', x: 0, y: 0, w: 20, h: 20 }] }, false, true)).toMatch(/style="width:120px"/)
  })
  it('one tidyLabels: what is drawn is what the lint checked, and a label with nowhere clear goes to the caption', () => {
    // a label boxed in on every side by lines
    const els: Fig['els'] = [{ t: 'text', x: 50, y: 50, s: 'trapped' }]
    for (let y = 0; y <= 200; y += 6) els.push({ t: 'line', x1: 0, y1: y, x2: 200, y2: y })
    const f: Fig = { w: 200, h: 200, els, caption: 'Lines' }
    expect(tidyLabelsLint(els).find((e) => e.t === 'text')?._drop).toBe(true)
    const h = figHTML(f)
    expect(h).not.toContain('>trapped</text>')
    expect(h).toContain('Lines. trapped')
    // a label that can move is drawn where the lint placed it
    const g: Fig = { w: 100, h: 60, els: [{ t: 'line', x1: 0, y1: 20, x2: 100, y2: 20 }, { t: 'text', x: 10, y: 22, s: 'on the line' }] }
    const placed = tidyLabelsLint(g.els).find((e) => e.t === 'text')!
    expect(figSVG(g)).toContain('<text x="' + placed.x + '" y="' + placed.y + '"')
    expect(figIssues(g)).toBe(0)
  })
})
