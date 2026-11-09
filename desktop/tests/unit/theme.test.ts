import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PAPER, themeSource, windowBackground } from '../../src/main/theme'
import { checkTheme } from '../../src/main/validate'

const css = readFileSync(join(__dirname, '../../src/renderer/styles.css'), 'utf8')
const paperIn = (selector: string): string => {
  const i = css.indexOf(selector)
  expect(i).toBeGreaterThan(-1)
  return /--paper:\s*(#[0-9a-f]{6})/i.exec(css.slice(i))![1].toLowerCase()
}

describe('window background', () => {
  it('is the tokens\' --paper in both themes (no white flash, no dark flash)', () => {
    expect(PAPER.dark).toBe(paperIn(":root[data-theme='dark']"))
    expect(PAPER.light).toBe(paperIn(":root[data-theme='light']"))
    expect(PAPER.dark).toBe(paperIn('@media (prefers-color-scheme: dark)'))
  })
  it('a board\'s theme wins over the system\'s; none follows the system', () => {
    expect(windowBackground('dark', false)).toBe(PAPER.dark)
    expect(windowBackground('light', true)).toBe(PAPER.light)
    expect(windowBackground(null, true)).toBe(PAPER.dark)
    expect(windowBackground(null, false)).toBe(PAPER.light)
  })
  it('the OS theme source: the board\'s, else the system (test mode: always a fixed system)', () => {
    expect(themeSource('dark', false, undefined)).toBe('dark')
    expect(themeSource(null, false, undefined)).toBe('system')
    expect(themeSource(null, true, undefined)).toBe('light')
    expect(themeSource(null, true, 'dark')).toBe('dark')
  })
  it('only light, dark or null cross the bridge', () => {
    expect(checkTheme(null)).toBeNull()
    expect(checkTheme('dark')).toBe('dark')
    for (const x of ['sepia', undefined, 1, {}]) expect(() => checkTheme(x)).toThrow(/theme/)
  })
})
