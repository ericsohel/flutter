import { describe, it, expect } from 'vitest'
import { checkFlags, checkId, checkOps, checkSeqs, checkTitle } from '../../src/main/validate'

const good = { seq: 1, step: 1, undone: false, dead: false, op: { op: 'phase', p: 'x', t: 0 } }

describe('validate', () => {
  it('ids', () => { expect(checkId('a')).toBe('a'); for (const x of ['', 3, null, undefined]) expect(() => checkId(x)).toThrow(/board id/) })
  it('titles', () => { expect(checkTitle('x'.repeat(500))).toHaveLength(500); expect(() => checkTitle('x'.repeat(501))).toThrow(/500/); expect(() => checkTitle(5)).toThrow() })
  it('seqs', () => { expect(checkSeqs([1, 2])).toEqual([1, 2]); for (const x of [['a'], [1.5], [NaN], 'x', [null]]) expect(() => checkSeqs(x)).toThrow(/integers/) })
  it('flags', () => { expect(checkFlags({ undone: true, dead: false })).toBeTruthy(); for (const x of [{ undone: 1, dead: false }, {}, null, 'x']) expect(() => checkFlags(x)).toThrow(/flags/) })
  it('ops', () => {
    expect(checkOps([good])).toHaveLength(1)
    const bads = [{ ...good, seq: 'a' }, { ...good, step: undefined }, { ...good, undone: 0 }, { ...good, dead: undefined }, { ...good, op: null }, { ...good, op: { p: 1 } }, null]
    for (const b of bads) expect(() => checkOps([b])).toThrow(/malformed/)
    expect(() => checkOps('x')).toThrow()
  })
})
