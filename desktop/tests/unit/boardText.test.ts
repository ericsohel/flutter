import { describe, it, expect } from 'vitest'
import { boardText, eventText, stillOpen } from '../../src/renderer/agents/board'
import { OWN_WORDS, FIGFMT, DRAW_ASKED, DRAW_RULES } from '../../src/renderer/agents/prompts'
import { derive } from '../../src/shared/derive'
import type { Op } from '../../src/shared/types'

const ops = (...o: Array<Omit<Op, 't'> & Record<string, unknown>>): Op[] => o.map((x, i) => ({ ...x, t: i }) as Op)
const st = derive(
  ops(
    { op: 'problem', text: 'find $x$ with $x^2=9$' },
    { op: 'question', id: 'u1', parent: 'P', text: 'what is x?' },
    { op: 'idea', id: 'u2', on: 'u1', kind: 'attempt', text: 'for x in range(5):\n    print(x)' },
    { op: 'idea', id: 'u3', on: 'u1', kind: 'attempt', text: 'print(3)' },
    { op: 'out', id: 'u3', out: '3' },
    { op: 'idea', id: 'u4', on: 'u1', kind: 'conjecture', text: 'maybe 3' },
    { op: 'strike', id: 'u4' },
    { op: 'question', id: 'u5', parent: 'P', text: 'is it unique?' },
    { op: 'close', id: 'u5', claim: 'no, -3 too' }
  )
)

describe('prompt constants', () => {
  it('are the prototype’s text', () => {
    expect(OWN_WORDS.startsWith("Use the learner's own words for their method. Never name a technique")).toBe(true)
    expect(OWN_WORDS.endsWith('describe only what they did, in their terms.')).toBe(true)
    expect(FIGFMT.startsWith('FIG = {"w":<=260,"h":<=170,"els":[...],"caption":"few words"};')).toBe(true)
    expect(FIGFMT.endsWith('keep a 10px margin inside w×h.')).toBe(true)
    expect(DRAW_ASKED.startsWith('Draw the structure they asked for')).toBe(true)
    expect(DRAW_RULES.startsWith(OWN_WORDS + ' Draw the MECHANISM')).toBe(true)
    expect(DRAW_RULES.endsWith('Numbers must come from the board.')).toBe(true)
  })
})

describe('boardText', () => {
  it('prints each card the way the prototype does, with the code-not-run wording', () => {
    expect(boardText(st).split('\n')).toEqual([
      '#P problem: find $x$ with $x^2=9$',
      '#u1 question on #P (open): what is x?',
      '#u2 attempt on #u1: for x in range(5):',
      '    print(x)',
      '   (code, not run yet: nobody has seen its output)',
      '#u3 attempt on #u1: print(3)',
      '   it ran and printed: 3',
      '#u4 conjecture on #u1 (struck out): maybe 3',
      '#u5 question on #P (closed, claim): no, -3 too'
    ])
  })
})

describe('eventText', () => {
  it('placed: names the card and its kind; unrun code may not be described', () => {
    expect(eventText({ type: 'placed', id: 'u4' }, st)).toBe('The learner just wrote #u4 (conjecture).')
    expect(eventText({ type: 'placed', id: 'u1' }, st)).toBe('The learner just wrote #u1 (question).')
    expect(eventText({ type: 'placed', id: 'u2' }, st)).toBe(
      'The learner just wrote #u2 (attempt). It is code they have not run yet: never say or hint what it prints, what its values do or approach, or whether it works; at most ask what they expect it to print.'
    )
    expect(eventText({ type: 'placed', id: 'u3' }, st)).toBe('The learner just wrote #u3 (attempt).')
  })
  it('ran: the output, and the error when there is one', () => {
    expect(eventText({ type: 'ran', id: 'u3' }, st)).toBe('The learner ran #u3. Output: 3')
    const bad = derive(ops({ op: 'problem', text: 'p' }, { op: 'idea', id: 'u1', on: 'P', kind: 'attempt', text: 'x', fig: null }, { op: 'out', id: 'u1', out: 'NameError: x', err: true }))
    expect(eventText({ type: 'ran', id: 'u1' }, bad)).toBe('The learner ran #u1. Output:  Error: NameError: x')
  })
  it('hint: one rung on the id, or the problem', () => {
    expect(eventText({ type: 'hint', id: 'u1' }, st)).toBe('The learner asked for ONE hint on #u1. Give exactly one rung: a question or a smaller case that points the way without giving it away.')
    expect(eventText({ type: 'hint' }, st)).toContain('on #P.')
  })
  it('closed, subclosed, allclosed, problem', () => {
    expect(eventText({ type: 'closed', id: 'u5' }, st)).toBe(
      'The learner just closed #u5 with the claim "no, -3 too". Still open: #u1. In a few words: if this claim already answers the problem, say so and suggest closing what is left; otherwise give one rung that connects it to what is still open.'
    )
    expect(eventText({ type: 'subclosed', id: 'u5' }, st)).toContain('Do not set phase "back" and do not look back yet')
    expect(eventText({ type: 'allclosed' }, st)).toBe('Every question is closed. Help them look back: what was the key idea, and where else does it work?')
    expect(eventText({ type: 'problem' }, st)).toBe('The learner just wrote the problem. Open the session with one short note.')
    expect(eventText({ type: 'answered', id: 'u1' }, st)).toContain('The learner wrote #u1 as their answer to the whole problem.')
  })
})

describe('stillOpen', () => {
  it('lists the problem (no answer yet) and open questions, plus Flutter’s last non-red note', () => {
    const s = derive(
      ops(
        { op: 'problem', text: 'find $x$' },
        { op: 'question', id: 'u1', parent: 'P', text: 'what is x?' },
        { op: 'think', at: 'u1', text: 'Which x?', tone: 'warmer' },
        { op: 'think', at: 'u1', text: 'a red one', red: true }
      )
    )
    const t = stillOpen(s)
    expect(t.startsWith('Still open for the learner (they have NOT answered these):\n- find x\n- what is x?\nFlutter just asked them: "Which x?"\nYour picture and caption must not answer')).toBe(true)
    expect(t.endsWith('Where an answer would go, put "?".')).toBe(true)
  })
  it('drops the problem once an answer card exists, and prints (none) when nothing is open', () => {
    const s = derive(ops({ op: 'problem', text: 'p' }, { op: 'idea', id: 'u1', on: 'P', kind: 'answer', text: 'ans' }))
    expect(stillOpen(s)).toContain('\n- (none)')
  })
})
