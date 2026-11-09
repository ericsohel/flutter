import { describe, it, expect, beforeEach } from 'vitest'
import { draftsEmpty, keepDrafts, keepLiveDrafts, keepProgramMode, keptDrafts, liveDrafts, loadDrafts, programModeOf, resetDrafts, sanitizeDrafts } from '../../src/renderer/ui/drafts'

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
    // once the store knows the board (stored on its first words), the same drafts are written again (not cached)
    const kn = new Set(['new-1'])
    const later = fakeStore({}, kn)
    resetDrafts()
    await loadDrafts(later)
    kn.delete('new-1')
    keepDrafts('new-1', { words: 'again' })
    await tick()
    expect(later.rows['new-1']).toBeUndefined()
    kn.add('new-1')
    keepDrafts('new-1', { words: 'again' })
    await tick()
    expect(JSON.parse(later.rows['new-1']).words).toBe('again')
  })
})

describe('where a board\'s code lives, when the person chose (the call rule\'s overrides), kept with its drafts', () => {
  it('a choice is kept with the board and comes back after a quit; another board follows the rule', async () => {
    const st = fakeStore()
    await loadDrafts(st)
    expect(programModeOf('a')).toBe('auto')
    keepProgramMode('a', 'board')
    keepDrafts('a', { words: 'still here' })
    expect(programModeOf('a')).toBe('board')
    expect(programModeOf('b')).toBe('auto')
    await tick()
    expect(JSON.parse(st.rows.a)).toMatchObject({ program: 'board', words: 'still here' })
    // a quit: memory is gone, the store's row brings the choice back
    resetDrafts()
    await loadDrafts(st)
    expect(programModeOf('a')).toBe('board')
    expect(keptDrafts('a').words).toBe('still here')
    keepProgramMode('a', 'left')
    resetDrafts()
    await loadDrafts(st)
    expect(programModeOf('a')).toBe('left')
  })
  it('the Pen and the column keeping their parts never drop the choice; a choice alone keeps the row', async () => {
    const st = fakeStore()
    await loadDrafts(st)
    keepProgramMode('a', 'left')
    keepDrafts('a', { words: 'x' })
    keepDrafts('a', { words: '', pen: [], column: [] })
    expect(programModeOf('a')).toBe('left')
    expect(draftsEmpty(sanitizeDrafts({ program: 'left' }))).toBe(false)
    await tick()
    expect(JSON.parse(st.rows.a)).toEqual({ words: '', pen: [], column: [], program: 'left' })
    // back to the rule: nothing is kept for it, and an empty row is forgotten
    keepProgramMode('a', 'auto')
    await tick()
    expect(st.rows.a).toBeUndefined()
    expect(programModeOf('a')).toBe('auto')
  })
  it('migration-safe: a row from before has no choice (the rule); a value it does not know is the rule', async () => {
    const st = fakeStore({ a: JSON.stringify({ words: 'old', pen: [], column: [] }), b: JSON.stringify({ words: 'w', program: 'sideways' }) })
    await loadDrafts(st)
    expect(programModeOf('a')).toBe('auto')
    expect(programModeOf('b')).toBe('auto')
    expect(programModeOf(null)).toBe('auto')
    expect(sanitizeDrafts({ program: 'board' }).program).toBe('board')
  })
})
