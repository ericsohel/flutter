import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { derive } from '../../src/shared/derive'
import { focusGroup } from '../../src/renderer/model/session'

const run8 = derive(JSON.parse(readFileSync(join(__dirname, '../fixtures/run-8.json'), 'utf8')).ops)
const vis = run8.order.filter((id) => run8.nodes.get(id)!.vis)

describe('focusGroup', () => {
  it('a card on P: P, P\'s own ideas and the card, never the top-level questions', () => {
    const g = focusGroup(run8, 'u17', vis)
    expect(g).toContain('P')
    expect(g).toContain('u17')
    for (const id of g) {
      const n = run8.nodes.get(id)!
      expect(id === 'P' || (n.type === 'i' && n.parent === 'P'), id).toBe(true)
    }
  })
  it('a card on a question: the question, its cards and sub-questions, and its parent', () => {
    const q = vis.find((id) => run8.nodes.get(id)!.type === 'q' && vis.some((k) => run8.nodes.get(k)!.parent === id))!
    const k = vis.find((id) => run8.nodes.get(id)!.parent === q)!
    const g = focusGroup(run8, k, vis)
    expect(g).toContain(q)
    expect(g).toContain(run8.nodes.get(q)!.parent!)
    for (const id of vis) if (run8.nodes.get(id)!.parent === q) expect(g).toContain(id)
  })
})
