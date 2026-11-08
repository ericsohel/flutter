import { describe, it, expect } from 'vitest'
import { titleOf } from '../../src/renderer/model/session'
import { onLabel } from '../../src/renderer/pen/label'
import { derive } from '../../src/shared/derive'
import { checkTitle } from '../../src/main/validate'

const graphemes = (s: string) => [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((g) => g.segment)
/** no lone surrogate, and every grapheme of `cut` (but the ellipsis) is a whole grapheme of `src` */
function whole(cut: string, src: string): void {
  expect(/\p{Cs}/u.test(cut), 'a lone surrogate').toBe(false)
  const of = new Set(graphemes(src))
  for (const g of graphemes(cut.replace(/…$/, ''))) expect(of.has(g), JSON.stringify(g)).toBe(true)
}

const FAMILY = '👨‍👩‍👧‍👦' // ZWJ sequence, 11 UTF-16 units
const FLAG = '🇯🇵' // regional indicators, 4 units
const THUMB = '👍🏽' // skin tone modifier
const E_ACUTE = 'é' // combining accent
const ARABIC = 'ما هو مجموع العددين اللذين يساويان الهدف المطلوب في المصفوفة؟'
const HEBREW = 'מצא שני מספרים במערך שסכומם שווה למטרה הנתונה'
/** Arabic with its vowel marks (combining) and Hebrew with niqqud: a mark must stay on its letter */
const ARABIC_MARKS = 'مَا هُوَ مَجْمُوعُ الْعَدَدَيْنِ اللَّذَيْنِ يُسَاوِيَانِ الْهَدَفَ؟'
const HEBREW_MARKS = 'מְצָא שְׁנֵי מִסְפָּרִים בַּמַּעֲרָךְ שֶׁסְּכוּמָם שָׁוֶה לַמַּטָּרָה'

describe('text cuts keep whole graphemes (emoji, flags, combining marks, RTL)', () => {
  const qOn = (text: string) => derive([{ t: 0, op: 'problem', text: 'p' }, { t: 1, op: 'question', id: 'u1', parent: 'P', text }])

  it("the Pen's “on …” label never splits an emoji, a flag or a ZWJ sequence", () => {
    for (const pad of ['', 'a', 'ab', 'abc']) {
      for (const e of [FAMILY, FLAG, THUMB, E_ACUTE]) {
        const text = 'x'.repeat(24) + pad + e.repeat(6) + '?'
        const label = onLabel(qOn(text), 'u1')
        const inner = label.slice('on “'.length, -1)
        expect(inner.endsWith('…')).toBe(true)
        whole(inner, text)
        // 28 graphemes at most, the ellipsis included
        expect(graphemes(inner).length).toBeLessThanOrEqual(28)
      }
    }
  })

  it('the label of Arabic or Hebrew text is cut at a letter, in its own order', () => {
    for (const base of [ARABIC, HEBREW, ARABIC_MARKS, HEBREW_MARKS]) for (const pad of ['', 'ا', 'אב']) {
      const t = pad + base
      const inner = onLabel(qOn(t), 'u1').slice('on “'.length, -1)
      whole(inner, t)
      expect(t.startsWith(inner.replace(/…$/, ''))).toBe(true)
    }
    const short = 'لماذا؟'
    expect(onLabel(qOn(short), 'u1')).toBe('on “' + short + '”')
  })

  it("a board's title is cut to what the store takes (500 UTF-16 units) without splitting a grapheme", () => {
    for (const e of [FAMILY, FLAG, THUMB, E_ACUTE, 'ש', 'ع', 'שׁ', 'مَ']) {
      for (const lead of [0, 1, 2, 3]) {
        const text = 'a'.repeat(lead) + e.repeat(400)
        const t = titleOf(derive([{ t: 0, op: 'problem', text }]))!
        expect(t.length).toBeLessThanOrEqual(500)
        expect(() => checkTitle(t)).not.toThrow()
        whole(t, text)
        expect(text.startsWith(t)).toBe(true)
        // as much as fits: one more grapheme would pass 500 (or the whole problem fits)
        if (text.length > 500) expect(t.length + e.length).toBeGreaterThan(500)
        else expect(t).toBe(text)
      }
    }
    expect(titleOf(derive([{ t: 0, op: 'problem', text: HEBREW }]))).toBe(HEBREW)
  })
})
