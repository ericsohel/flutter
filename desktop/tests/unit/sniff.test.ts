import { describe, it, expect } from 'vitest'
import { sniff, isCode, tidy, keepsMeaning, localPlace, words, KINDS } from '../../src/renderer/pen/sniff'
import { derive } from '../../src/shared/derive'
import type { Op } from '../../src/shared/types'

describe('sniff', () => {
  it('reads the kind from the line', () => {
    expect(sniff('anything', false)).toBe('problem')
    expect(sniff('why?', true)).toBe('question')
    expect(sniff('claim: x', true)).toBe('claim')
    expect(sniff('Answer: 4', true)).toBe('claim')
    expect(sniff('draw [3,2,4]', true)).toBe('diagram')
    expect(sniff('def f(x): return x', true)).toBe('attempt')
    expect(sniff('but that fails for [3,3]', true)).toBe('counter')
    expect(sniff('✓ works on the example', true)).toBe('check')
    expect(sniff('maybe sort first', true)).toBe('conjecture')
    expect(sniff('in other words, find a complement', true)).toBe('reframing')
    expect(sniff('nums = [2,7,11,15]', true)).toBe('example')
    expect(sniff('the sum grows', true)).toBe('observation')
  })
  it('cycles through the kinds the chip offers', () => {
    expect(KINDS[0]).toBe('question')
    expect(KINDS).toContain('claim')
    expect(KINDS).toContain('restate')
  })
})

describe('isCode (trial 8: code by its shape)', () => {
  it('knows code', () => {
    expect(isCode('from math import gcd')).toBe(true)
    expect(isCode('def f():\n  return 1')).toBe(true)
    expect(isCode('class Node:')).toBe(true)
    expect(isCode('class Node(object):')).toBe(true)
    expect(isCode('@dataclass')).toBe(true)
    expect(isCode('import math')).toBe(true)
  })
  it('knows prose', () => {
    expect(isCode('from the start, the sum grows')).toBe(false)
    expect(isCode('classes of numbers')).toBe(false)
  })
})

describe('tidy', () => {
  it('capitalises and fixes a lone i', () => {
    expect(tidy('can i keep the original indices while sorting?')).toBe('Can I keep the original indices while sorting?')
    expect(tidy('what am i asked?')).toBe('What am I asked?')
  })
  it('leaves maths and code-like words alone', () => {
    expect(tidy('for each i in range, check j > i')).toBe('for each i in range, check j > i')
    expect(tidy('nums sums to 9')).toBe('nums sums to 9')
  })
  it('writes arrows and relations', () => {
    expect(tidy('a -> b  and x != y , ok')).toBe('a → b and x ≠ y, ok')
    expect(tidy('x<=y')).toBe('x ≤ y')
  })
})

describe('keepsMeaning', () => {
  it('keeps every number and a similar length', () => {
    expect(keepsMeaning('a 3 b', 'A 3 b.')).toBe(true)
    expect(keepsMeaning('a 3 b', 'a 4 b')).toBe(false)
    expect(keepsMeaning('a 3 b', '')).toBe(false)
    expect(keepsMeaning('a 3 b', 'a 3 b ' + 'x'.repeat(60))).toBe(false)
  })
})

describe('localPlace', () => {
  const ops: Op[] = [
    { t: 0, op: 'problem', text: 'two sum' },
    { t: 1, op: 'question', id: 'q1', parent: 'P', text: 'How do I keep the original indices while sorting?' },
    { t: 2, op: 'question', id: 'q2', parent: 'P', text: 'What is the fastest lookup?' },
    { t: 3, op: 'question', id: 'q3', parent: 'P', text: 'Sorting original indices closed?' },
    { t: 4, op: 'close', id: 'q3', claim: 'done' }
  ]
  const st = derive(ops)
  it('moves a line written on P to the open question sharing at least 2 content words', () => {
    expect(localPlace('store original indices before sorting', 'P', st)).toBe('q1')
  })
  it('one shared word is not enough; a closed question never takes it', () => {
    expect(localPlace('the lookup table', 'P', st)).toBe('P')
    expect(words('the lookup table')).toEqual(new Set(['lookup', 'table']))
  })
  it('a line written on a question stays there', () => {
    expect(localPlace('store original indices before sorting', 'q2', st)).toBe('q2')
  })
})

describe('the editor trigger (Plan 3 Task 4a)', () => {
  it('a line that starts as code opens the editor; words that only look like it do not', async () => {
    const { looksLikeCode, wordsKind } = await import('../../src/renderer/pen/sniff')
    for (const s of ['def f(a):', 'def score(', 'import math', 'for k in range(3):', 'const x = 1', 'function f() {}', 'print(1)', 'class A:',
      '# a comment\nfor x in a:\n    print(x)', 'x = 1\nreturn x'])
      expect(looksLikeCode(s), s).toBe(true)
    for (const s of ['for example the sum grows', 'while I think about it', 'return to the first case', 'if it grows, then what',
      'line 1\nline 2', '', 'definitely'])
      expect(looksLikeCode(s), s).toBe(false)
    // words with line breaks read as words; "for each …" is an observation, never code
    expect(wordsKind('greens first\nthen yellows', true)).toBe('observation')
    expect(wordsKind('for each guess, look at greens', true)).toBe('observation')
    expect(wordsKind('what then?\n', true)).toBe('question')
    expect(wordsKind('x', false)).toBe('problem')
  })
  it('if / while / import / @ in a sentence stay words unless the line reads as code (final review)', async () => {
    const { looksLikeCode } = await import('../../src/renderer/pen/sniff')
    // sentences a maths learner writes
    for (const s of ['if n is odd:', 'while it keeps growing:', 'if the guess has a repeated letter:', "if it's in the list:",
      'import the data from the csv', 'import numpy and see', '@bob what do you think', '@ the end', 'elif nothing else works:',
      'if n is odd:\nit triples and adds one'])
      expect(looksLikeCode(s), s).toBe(false)
    // code: a code-shaped condition, an indented body, a whole import line, a decorator
    for (const s of ['if n % 2 == 1:', 'if x:', 'while True:', 'if not seen:', 'while i < n:', 'if guess[i] == word[i]:',
      'if x is None:', 'if n is odd:\n    n = 3 * n + 1', 'while it keeps growing:\n\tstep()', 'import math', 'import numpy as np',
      'import os, sys', 'import os.path', '@cache', '@functools.lru_cache(maxsize=None)', '@app.route("/")'])
      expect(looksLikeCode(s), s).toBe(true)
  })
})
