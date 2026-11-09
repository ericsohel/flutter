/**
 * The program column (Plan 3 Task 4b): when the pieces make a program (`makesProgram`, Eric's open question (a)), the
 * column derived from the board's code cards and versions (`programOf`), a board code card folded to one line, and
 * "a small fix or a new version?" (`placeFix` updates the card in place, `placeVersion` folds it behind a new one).
 */
import { describe, it, expect } from 'vitest'
import { derive } from '../../src/shared/derive'
import type { Op } from '../../src/shared/types'
import { cardLine, makesProgram, programOf, withPieces } from '../../src/renderer/model/program'
import { placeCode, placeFix, placeVersion, type PlaceSession } from '../../src/renderer/pen/place'
import { markup } from '../../src/renderer/render/cards'

function fake(ops: Op[] = []) {
  const s = {
    ops: [...ops] as Op[],
    steps: [] as number[],
    get state() { return derive(this.ops) },
    beginStep() { this.steps.push(this.ops.length) },
    apply(o: Op) { this.ops.push(o) }
  }
  return s satisfies PlaceSession
}

const SCORE = "def score(guess, secret):\n    return ''.join('G' if g == s else '.' for g, s in zip(guess, secret))"
const VALID = 'def valid(word):\n    return len(word) == 5'
const PLAY = "def play(secret, guesses):\n    for g in guesses:\n        if score(g, secret) == 'GGGGG':\n            return True"
const PLAY_ALONE = 'def play(secret, guesses):\n    return len(guesses)'
const base: Op[] = [
  { t: 0, op: 'problem', text: 'Build Wordle' },
  { t: 1, op: 'question', id: 'u1', parent: 'P', text: 'How do I score a guess?' }
]
const idea = (id: string, text: string, t = 2): Op => ({ t, op: 'idea', id, on: 'u1', kind: 'attempt', text, fig: null })

describe('makesProgram (open question (a): a third piece, or one piece calling another)', () => {
  it('a third piece makes a program', () => {
    const st = derive([...base, idea('u2', SCORE), idea('u3', VALID)])
    expect(programOf(st)).toBeNull()
    expect(makesProgram(st, { src: PLAY_ALONE, editing: null })).toBe(true)
  })

  it('one piece calling another makes a program', () => {
    const st = derive([...base, idea('u2', SCORE)])
    expect(makesProgram(st, { src: PLAY, editing: null })).toBe(true)
  })

  it('two independent pieces do not', () => {
    const st = derive([...base, idea('u2', SCORE)])
    expect(makesProgram(st, { src: VALID, editing: null })).toBe(false)
  })

  it('another try at the same piece is not a new piece, and code with no name is not a piece', () => {
    const st = derive([...base, idea('u2', SCORE), idea('u3', VALID)])
    expect(makesProgram(st, { src: SCORE.replace('return', 'return  '), editing: null })).toBe(false)
    expect(makesProgram(st, { src: 'for k in range(3):\n    print(k)', editing: null })).toBe(false)
    // three tries at one function (the recordings: run-5's ways, Two Sum's two_sum) are one piece
    expect(programOf(derive([...base, idea('u2', SCORE), idea('u3', SCORE), idea('u4', SCORE)]))).toBeNull()
  })

  it('an edit that makes a piece call another makes a program; once there is one, nothing more is flagged', () => {
    const st = derive([...base, idea('u2', SCORE), idea('u3', PLAY_ALONE)])
    expect(makesProgram(st, { src: PLAY, editing: 'u3' })).toBe(true)
    const prog = derive([...base, idea('u2', SCORE), idea('u3', PLAY)])
    expect(programOf(prog)).not.toBeNull()
    expect(makesProgram(prog, { src: VALID, editing: null })).toBe(false)
  })

  it('a call in a comment or a string is not a call; a definition is not a call', () => {
    const st = derive([...base, idea('u2', SCORE)])
    expect(makesProgram(st, { src: "def play(s):\n    # score(g, s) later\n    return 'score(x)'", editing: null })).toBe(false)
    expect(makesProgram(st, { src: 'def play(s):\n    def score(a, b):\n        return a\n    return 1', editing: null })).toBe(false)
  })
})

describe('the column is derived from the board\'s code cards and versions', () => {
  it('every piece, its versions oldest first, the newest open; the program\'s name; the last run', () => {
    const s = fake([...base, idea('u2', SCORE), idea('u3', VALID)])
    placeCode(s, PLAY, 'u1', { out: 'True', err: false }, 10)
    // a new version of score: v1 folds behind v2
    placeVersion(s, SCORE + '  # v2', 'u2', { out: '.GGYG', err: false }, 20)
    const p = programOf(s.state)!
    expect(p).not.toBeNull()
    expect(p.pieces.map((x) => [x.name, x.id, x.v, x.versions.map((v) => v.id)])).toEqual([
      ['score', 'u5', 2, ['u2', 'u5']],
      ['valid', 'u3', 1, ['u3']],
      ['play', 'u4', 1, ['u4']]
    ])
    expect(p.pieces[2].calls).toEqual(['score'])
    // the piece that calls the others and is called by none names the program
    expect(p.name).toBe('play')
    // the latest run on the board, whichever piece it was
    expect(p.last).toMatchObject({ id: 'u5', name: 'score', v: 2, out: '.GGYG', err: false })
    // a red pen's struck attempt stays a version of its piece, as it was
    const r = fake([...base, idea('u2', SCORE), idea('u3', VALID), idea('u4', PLAY), { t: 5, op: 'strike', id: 'u2' }, idea('u5', SCORE, 6)])
    expect(programOf(r.state)!.pieces[0]).toMatchObject({ name: 'score', id: 'u5', v: 2 })
  })

  it('undo of the piece that made the program takes the column away', () => {
    const ops = [...base, idea('u2', SCORE), idea('u3', VALID), idea('u4', PLAY_ALONE)]
    expect(programOf(derive(ops))).not.toBeNull()
    expect(programOf(derive(ops.slice(0, -1)))).toBeNull()
  })
})

describe('a board code card folds to one line once there is a program', () => {
  const s = fake([...base, idea('u2', SCORE), idea('u3', VALID)])
  placeCode(s, PLAY, 'u1', null, 10)
  s.apply({ t: 11, op: 'out', id: 'u2', out: '.GGYG\n..Y..', err: false })
  s.apply({ t: 12, op: 'out', id: 'u3', out: "line 2 · NameError: name 'x' is not defined", err: true })
  const st = s.state
  const p = programOf(st)!

  it('the piece name, its version and its run status', () => {
    expect(cardLine(p, st.nodes.get('u2')!)).toEqual({ name: 'score', v: 1, status: 'runs → .GGYG', err: false })
    expect(cardLine(p, st.nodes.get('u3')!)).toEqual({ name: 'valid', v: 1, status: 'an error', err: true })
    expect(cardLine(p, st.nodes.get('u4')!)).toEqual({ name: 'play', v: 1, status: 'not run', err: false })
    expect(cardLine(p, { ...st.nodes.get('u4')!, out: '(no output)', err: false })!.status).toBe('runs clean')
  })

  it('one line, a click opens its piece in the column: no code, no run or edit buttons', () => {
    const m = markup(st.nodes.get('u2')!, st, [], false, false, cardLine(p, st.nodes.get('u2')!))
    expect(m.cls).toContain('line')
    expect(m.html).toContain('<button type="button" class="piece">')
    expect(m.html).toContain('<code>score</code>')
    expect(m.html).toContain('v1')
    expect(m.html).toContain('runs → .GGYG')
    expect(m.html).not.toContain('<pre>')
    expect(m.html).not.toContain('class="run"')
    expect(m.html).not.toContain('class="edit"')
    // an error is said in red (red means wrong); a clean run is plain ink
    expect(markup(st.nodes.get('u3')!, st, [], false, false, cardLine(p, st.nodes.get('u3')!)).html).toContain('class="st err"')
    // without a program the card is the full code card
    expect(markup(st.nodes.get('u2')!, st, []).html).toContain('<pre>')
  })
})

describe('a small fix or a new version?', () => {
  const start = () => {
    const s = fake([...base, idea('u2', SCORE)])
    s.apply({ t: 3, op: 'out', id: 'u2', out: 'x', err: true })
    return s
  }

  it('a small fix updates that version in place, with its run, as one step: no new card, nothing folds', () => {
    const s = start()
    const n0 = s.ops.length
    const r = placeFix(s, SCORE + '  # fixed', 'u2', { out: '.GGYG', err: false }, 30)
    expect(r).toMatchObject({ id: 'u2', target: 'u1' })
    expect(s.steps).toEqual([n0])
    expect(s.ops.slice(n0).map((o) => o.op)).toEqual(['text', 'run', 'out'])
    const st = s.state
    expect(st.nodes.get('u2')).toMatchObject({ src: SCORE + '  # fixed', text: SCORE + '  # fixed', out: '.GGYG', err: false, vis: true })
    expect(st.nodes.get('u2')!.versions).toBeUndefined()
    expect([...st.nodes.values()].filter((n) => n.src != null)).toHaveLength(1)
  })

  it('a new idea makes a new version and the older one folds', () => {
    const s = start()
    placeVersion(s, SCORE + '  # new idea', 'u2', { out: '.GGYG', err: false }, 30)
    const st = s.state
    expect(st.nodes.get('u2')!.vis).toBe(false)
    expect(st.nodes.get('u3')).toMatchObject({ vis: true, versions: ['u2'] })
  })

  it('a text op on a code card that is not code (the Scribe) never changes the code', () => {
    const s = start()
    s.apply({ t: 40, op: 'text', id: 'u2', text: 'Score each letter.' })
    expect(s.state.nodes.get('u2')!.src).toBe(SCORE)
  })
})

describe('pieces run together', () => {
  it('code that calls other pieces runs with their newest definitions first (their own demo calls left out), its error line in its own numbering', () => {
    const st = derive([...base, idea('u2', SCORE + "\nprint(score('A', 'A'))"), idea('u3', VALID)])
    const r = withPieces(st, PLAY, null)
    expect(r.src.endsWith(PLAY)).toBe(true)
    expect(r.src).toContain('def score(')
    expect(r.src).not.toContain("print(score('A', 'A'))")
    expect(r.src).not.toContain('def valid(')
    expect(r.src.split('\n')[r.offset]).toBe(PLAY.split('\n')[0])
    // nothing called: the code alone
    expect(withPieces(st, VALID, null)).toEqual({ src: VALID, offset: 0 })
    // the piece being edited is never prepended to itself
    expect(withPieces(st, SCORE + '\n# v2', 'u2').offset).toBe(0)
  })
})
