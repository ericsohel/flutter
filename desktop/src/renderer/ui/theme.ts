/**
 * The theme showing (Plan 3 Task 6). A board has its own ('light' or 'dark') or none (null: it follows the system).
 * Showing one sets `data-theme` on the document (the CSS tokens' switch; the stage and the editor read their colours
 * from the tokens, and the stage re-reads them when the attribute changes) and tells main, which sets the OS theme and
 * the window's background to the same paper.
 */
import type { Theme } from '../../shared/api'

export function applyTheme(theme: Theme | null): void {
  const el = document.documentElement
  if (theme) el.setAttribute('data-theme', theme)
  else el.removeAttribute('data-theme')
  try { window.flutter.setWindowTheme(theme) } catch (e) { console.error('Flutter could not set the window theme:', e) }
}
