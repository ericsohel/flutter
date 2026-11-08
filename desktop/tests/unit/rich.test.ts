import { describe, it, expect } from 'vitest'
import { rich } from '../../src/renderer/render/rich'

describe('rich', () => {
  it('renders $…$ maths with KaTeX (MathML)', () => {
    expect(rich('$O(n)$')).toContain('<math')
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
