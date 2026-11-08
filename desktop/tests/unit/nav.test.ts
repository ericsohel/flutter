import { describe, it, expect } from 'vitest'
import { isAppUrl } from '../../src/main/nav'

describe('isAppUrl (the window and the store bridge accept only the app itself)', () => {
  const built = 'file:///Applications/Flutter.app/out/renderer/index.html'
  it('the built page, with any hash or query, is the app; any other file or site is not', () => {
    expect(isAppUrl(built, built)).toBe(true)
    expect(isAppUrl(built + '#x?y=1', built)).toBe(true)
    expect(isAppUrl('file:///Users/me/Downloads/problem.html', built)).toBe(false)
    expect(isAppUrl('file:///Users/me/Downloads/screenshot.png', built)).toBe(false)
    expect(isAppUrl('https://example.com/', built)).toBe(false)
    expect(isAppUrl('data:text/html,<h1>x</h1>', built)).toBe(false)
    expect(isAppUrl('', built)).toBe(false)
    expect(isAppUrl(null, built)).toBe(false)
    expect(isAppUrl('not a url', built)).toBe(false)
  })
  it('in dev, the dev server origin is the app', () => {
    const dev = 'http://localhost:5173'
    expect(isAppUrl('http://localhost:5173/', dev)).toBe(true)
    expect(isAppUrl('http://localhost:5173/src/main.tsx', dev)).toBe(true)
    expect(isAppUrl('http://localhost:5174/', dev)).toBe(false)
    expect(isAppUrl('https://localhost:5173/', dev)).toBe(false)
  })
})
