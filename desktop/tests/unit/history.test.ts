import { describe, it, expect, vi } from 'vitest'
import { History } from '../../src/renderer/model/history'
import type { Op } from '../../src/shared/types'

const q = (id: string): Op => ({ op: 'question', id, parent: 'p', text: id, t: 0 })

function twoSteps() {
  const h = new History()
  h.beginStep(); h.append(q('a')); h.append(q('b'))
  h.beginStep(); h.append(q('c'))
  return h
}

describe('History', () => {
  it('undo shows step 1 only, redo restores both', () => {
    const h = twoSteps()
    expect(h.undo()).toBe(true)
    expect(h.live().map((o) => (o as any).id)).toEqual(['a', 'b'])
    expect(h.canRedo).toBe(true)
    expect(h.redo()).toBe(true)
    expect(h.live().map((o) => (o as any).id)).toEqual(['a', 'b', 'c'])
  })
  it('undo x3 on 2 steps returns false the third time', () => {
    const h = twoSteps()
    expect(h.undo()).toBe(true)
    expect(h.undo()).toBe(true)
    expect(h.undo()).toBe(false)
    expect(h.live()).toEqual([])
    expect(h.canUndo).toBe(false)
  })
  it('new step after undo kills redo but keeps undone ops', () => {
    const h = twoSteps()
    h.undo()
    h.beginStep(); h.append(q('d'))
    expect(h.canRedo).toBe(false)
    expect(h.redo()).toBe(false)
    expect(h.all().filter((o) => o.undone).length).toBe(1)
    expect(h.all().length).toBe(4)
    expect(h.live().map((o) => (o as any).id)).toEqual(['a', 'b', 'd'])
  })
  it('append for an undone step is stored undone', () => {
    const h = twoSteps()
    h.undo()
    const s = h.append(q('late'), 2)
    expect(s.undone).toBe(true)
    expect(h.live().map((o) => (o as any).id)).toEqual(['a', 'b'])
    h.redo()
    expect(h.live().map((o) => (o as any).id)).toEqual(['a', 'b', 'c', 'late'])
  })
  it('seq strictly increases', () => {
    const h = twoSteps()
    h.undo()
    h.append(q('x'), 1)
    const seqs = h.all().map((o) => o.seq)
    expect(seqs.every((s, i) => i === 0 || s > seqs[i - 1])).toBe(true)
  })
  it('restores from stored ops', () => {
    const h = twoSteps()
    h.undo()
    const h2 = new History(JSON.parse(JSON.stringify(h.all())))
    expect(h2.canRedo).toBe(true)
    expect(h2.live().length).toBe(2)
    expect(h2.beginStep()).toBe(3)
    expect(h2.append(q('n')).seq).toBe(4)
  })
  it('restore: orphaned undone step is not redoable', () => {
    const h = twoSteps()
    h.undo(); h.beginStep(); h.append(q('d'))
    const h2 = new History(h.all())
    expect(h2.canRedo).toBe(false)
  })
  it('onChange fires and unsubscribes', () => {
    const h = new History()
    const fn = vi.fn()
    const off = h.onChange(fn)
    h.beginStep(); h.append(q('a')); h.undo()
    expect(fn).toHaveBeenCalledTimes(2)
    off(); h.redo()
    expect(fn).toHaveBeenCalledTimes(2)
  })
})
