import { pathToFileURL } from 'node:url'
import { join } from 'node:path'

/** the app's own page: the dev server in `npm run dev`, else the built index.html */
export function appUrl(): string {
  return process.env['ELECTRON_RENDERER_URL'] ?? pathToFileURL(join(__dirname, '../renderer/index.html')).href
}

/** `url` is the app's own page: the same file (any query or hash), or the dev server's origin */
export function isAppUrl(url: string | undefined | null, app: string = appUrl()): boolean {
  if (!url) return false
  try {
    const u = new URL(url)
    const a = new URL(app)
    if (a.protocol === 'file:') return u.protocol === 'file:' && u.host === a.host && u.pathname === a.pathname
    return u.origin === a.origin
  } catch {
    return false
  }
}
