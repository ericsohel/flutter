import { describe, it, expect } from 'vitest'
import { derive } from '../../src/shared/derive'
import { markup } from '../../src/renderer/render/cards'
import { esc, rich } from '../../src/renderer/render/rich'
import type { BoardNode, Op } from '../../src/shared/types'

const EVIL = '<img src=x onerror=alert(1)>'
const ops = (o: Partial<Op>[]): Op[] => o.map((x, i) => ({ t: i, ...x }) as Op)

describe('enum-like op fields are validated in derive', () => {
  it('drops a shape op with an unknown shape', () => {
    const s = derive(ops([
      { op: 'problem', text: 'p' },
      { op: 'question', id: 'q', parent: 'P', text: 'q' },
      { op: 'shape', q: 'q', shape: 'chain' },
      { op: 'shape', q: 'q', shape: EVIL as never }
    ]))
    expect(s.nodes.get('q')!.shape).toBe('chain')
  })
  it('drops an unknown kind (idea keeps no kind; a kind op is ignored)', () => {
    const s = derive(ops([
      { op: 'problem', text: 'p' },
      { op: 'idea', id: 'a', on: 'P', kind: EVIL as never, text: 't' },
      { op: 'idea', id: 'b', on: 'P', kind: 'example', text: 't' },
      { op: 'kind', id: 'b', kind: EVIL as never }
    ]))
    expect(s.nodes.get('a')!.kind).toBeUndefined()
    expect(s.nodes.get('b')!.kind).toBe('example')
  })
  it('drops a rel with an unknown link type', () => {
    const s = derive(ops([
      { op: 'problem', text: 'p' },
      { op: 'idea', id: 'a', on: 'P', kind: 'example', text: 't' },
      { op: 'idea', id: 'b', on: 'P', kind: 'example', text: 't' },
      { op: 'rel', a: 'a', b: 'b', t2: EVIL as never }
    ]))
    expect(s.links.some((l) => l.a === 'a' && l.b === 'b')).toBe(false)
  })
})

describe('cards never emit op strings as markup', () => {
  const st = derive(ops([{ op: 'problem', text: 'p' }]))
  it('escapes or drops a malicious shape and kind even if they bypass derive', () => {
    const q: BoardNode = { id: 'q', type: 'q', parent: 'P', text: 'q', open: true, vis: true, shape: EVIL as never, sig: EVIL }
    const ks: BoardNode[] = [
      { id: 'a', type: 'i', parent: 'q', kind: 'example', text: 'a', vis: true },
      { id: 'b', type: 'i', parent: 'q', kind: 'example', text: 'b', vis: true }
    ]
    const i: BoardNode = { id: 'i', type: 'i', parent: 'P', kind: EVIL as never, text: EVIL, vis: true }
    for (const m of [markup(q, st, ks), markup(i, st, [])]) {
      expect(m.html).not.toContain('<img')
      expect(m.cls).not.toContain('<')
      expect(m.html).not.toContain('undefined')
    }
  })
  it('renders a missing text or claim as empty, never "undefined"', () => {
    const i = { id: 'i', type: 'i', parent: 'P', kind: 'example', vis: true } as unknown as BoardNode
    const q = { id: 'q', type: 'q', parent: 'P', open: false, vis: true } as unknown as BoardNode
    expect(markup(i, st, []).html).not.toContain('undefined')
    expect(markup(q, st, []).html).not.toContain('undefined')
    expect(rich(undefined as unknown as string)).toBe('')
  })
  it("esc escapes the single quote", () => {
    expect(esc("a'b")).toBe('a&#39;b')
  })
})
