import { describe, it, expect, beforeEach } from 'vitest'
import { draftsEmpty, keepDrafts, keepLiveDrafts, keptDrafts, liveDrafts, loadDrafts, resetDrafts, sanitizeDrafts } from '../../src/renderer/ui/drafts'

/** a fake of the store's drafts table: boards it knows keep their JSON */
function fakeStore(rows: Record<string, string> = {}, known = new Set(['a', 'b'])) {
  const calls: Array<[string, string | null]> = []
  return {
    rows, calls,
    listDrafts: async () => ({ ...rows }),
    setDrafts: async (id: string, json: string | null) => {
      calls.push([id, json])
      if (json === null) { delete rows[id]; return true }
      if (!known.has(id)) return false
      rows[id] = json
      return true
    }
  }
}
const run = { src: 'def f(): pass', r: { out: '', checks: [] } }
const tick = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => resetDrafts())

describe('kept drafts (per board: the Pen\'s words, its tucked code, the column\'s)', () => {
  it('a board keeps its parts apart and gives them back; another board has its own', async () => {
    const st = fakeStore()
    await loadDrafts(st)
    keepDrafts('a', { words: 'why does it', pen: [{ src: 'def f(): pass', editing: null, run }] })
    keepDrafts('a', { column: [{ src: 'def g():\n  return 1', editing: 'c3', run: null }] })
    keepDrafts('b', { words: 'other' })
    const a = keptDrafts('a')
    expect(a.words).toBe('why does it')
    expect(a.pen).toEqual([{ src: 'def f(): pass', editing: null, run }])
    expect(a.column).toEqual([{ src: 'def g():\n  return 1', editing: 'c3', run: null }])
    expect(keptDrafts('b')).toEqual({ words: 'other', pen: [], column: [] })
    expect(keptDrafts(null)).toEqual({ words: '', pen: [], column: [] })
    await tick()
    expect(JSON.parse(st.rows.a).column[0].editing).toBe('c3')
  })
  it('emptied, a board keeps nothing and the store forgets it', async () => {
    const st = fakeStore()
    await loadDrafts(st)
    keepDrafts('a', { words: 'x' })
    keepDrafts('a', { words: '  ' })
    expect(draftsEmpty(keptDrafts('a'))).toBe(true)
    await tick()
    expect(st.rows.a).toBeUndefined()
    expect(st.calls.at(-1)).toEqual(['a', null])
  })
  it('the same drafts are not written twice; empty code is not kept', async () => {
    const st = fakeStore()
    await loadDrafts(st)
    keepDrafts('a', { words: 'x', pen: [{ src: '   ', editing: null, run: null }] })
    keepDrafts('a', { words: 'x' })
    await tick()
    expect(st.calls).toHaveLength(1)
    expect(keptDrafts('a').pen).toEqual([])
  })
  it('stored drafts come back after a quit (read once); malformed rows and parts are left out', async () => {
    const st = fakeStore({
      a: JSON.stringify({ words: 'kept', pen: [{ src: 'x = 1', editing: 7, run: { src: 1 } }, { nope: true }], column: 'bad' }),
      b: '{not json'
    })
    await loadDrafts(st)
    expect(keptDrafts('a')).toEqual({ words: 'kept', pen: [{ src: 'x = 1', editing: null, run: null }], column: [] })
    expect(keptDrafts('b')).toEqual({ words: '', pen: [], column: [] })
    expect(sanitizeDrafts(null)).toEqual({ words: '', pen: [], column: [] })
  })
  it('a quit keeps what the open board\'s Pen and column hold now, and waits for the store', async () => {
    const st = fakeStore()
    await loadDrafts(st)
    const offPen = liveDrafts('pen', () => ({ board: 'a', drafts: { words: 'typing', pen: [] } }))
    liveDrafts('column', () => ({ board: 'a', drafts: { column: [{ src: 'y = 2', editing: null, run: null }] } }))
    await keepLiveDrafts()
    expect(JSON.parse(st.rows.a)).toEqual({ words: 'typing', pen: [], column: [{ src: 'y = 2', editing: null, run: null }] })
    offPen()
    liveDrafts('column', () => null)
    await keepLiveDrafts()
    expect(JSON.parse(st.rows.a).words).toBe('typing')
  })
  it('a board the store does not know (new, not written yet) keeps its drafts in memory only', async () => {
    const st = fakeStore()
    await loadDrafts(st)
    keepDrafts('new-1', { words: 'first line' })
    await tick()
    expect(st.rows['new-1']).toBeUndefined()
    expect(keptDrafts('new-1').words).toBe('first line')
  })
})
