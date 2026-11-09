import { describe, it, expect } from 'vitest'
import { checkAskOpts, checkCallId, checkCardId, checkLang, checkSrc, checkCancel, checkFlags, checkId, checkOps, checkPrompt, checkSeqs, checkTitle } from '../../src/main/validate'
import { checkModel, checkRole } from '../../src/main/brain/brain'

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
  it('brain calls', () => {
    expect(checkCallId('c1')).toBe('c1')
    for (const x of ['', 'x'.repeat(201), 1, null]) expect(() => checkCallId(x)).toThrow(/call id/)
    expect(checkPrompt('hi')).toBe('hi')
    for (const x of ['', '   ', 3, 'x'.repeat(1024 * 1024 + 1)]) expect(() => checkPrompt(x)).toThrow(/prompt/)
    expect(checkAskOpts({ board: 'b', step: 3, stream: true, extra: 1 })).toEqual({ board: 'b', step: 3, stream: true })
    expect(checkAskOpts({ board: 'b', step: 0 })).toEqual({ board: 'b', step: 0 })
    for (const x of [{ board: '', step: 1 }, { board: 'b', step: 1.5 }, { board: 'b' }, { board: 'b', step: 1, stream: 1 }, null]) expect(() => checkAskOpts(x)).toThrow(/ask opts/)
    expect(checkCancel({ board: 'b' })).toEqual({ board: 'b' })
    expect(checkCancel({ board: 'b', step: 2, id: 'x' })).toEqual({ board: 'b', step: 2, id: 'x' })
    for (const x of [{}, { board: 'b', step: 'x' }, { board: 'b', id: 3 }, 'b']) expect(() => checkCancel(x)).toThrow(/cancel/)
    expect(checkRole('coach')).toBe('coach')
    for (const x of ['Coach', '', 1, 'toString']) expect(() => checkRole(x)).toThrow(/role/)
    expect(checkModel('claude-sonnet-5-5')).toBe('claude-sonnet-5-5')
    expect(checkModel('claude-opus-5-5[1m]')).toBe('claude-opus-5-5[1m]')
    for (const x of ['-p', '--model', 'a b', '', 'x'.repeat(101), 5]) expect(() => checkModel(x)).toThrow(/model/)
  })
  it('runs', () => {
    expect(checkCardId('a1')).toBe('a1')
    for (const x of ['', 'x'.repeat(201), 1, null]) expect(() => checkCardId(x)).toThrow(/card id/)
    expect(checkLang('py')).toBe('py')
    expect(checkLang('js')).toBe('js')
    for (const x of ['python', '', null, 1]) expect(() => checkLang(x)).toThrow(/lang/)
    expect(checkSrc('')).toBe('')
    expect(checkSrc('print(1)')).toBe('print(1)')
    for (const x of [null, 3, 'x'.repeat(256 * 1024 + 1)]) expect(() => checkSrc(x)).toThrow(/source/)
  })
})
