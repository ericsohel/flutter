/**
 * The window's own colour (Plan 3 Task 6). The page is painted by CSS tokens, but the window under it is drawn by the
 * OS before the page's first frame: its background is the tokens' `--paper`, so a dark board never flashes white (and a
 * light one never dark). The values are the tokens' in styles.css (a unit test holds them equal).
 */
import type { Theme } from '../shared/api'

export const PAPER: Record<Theme, string> = { light: '#f5f1e8', dark: '#171511' }

/** the window background for a board's theme (null: the system's) */
export const windowBackground = (theme: Theme | null, systemDark: boolean): string =>
  PAPER[theme ?? (systemDark ? 'dark' : 'light')]

/** what `nativeTheme.themeSource` is set to: the board's theme, else the system's. Test mode has no system: the e2e
 *  suite always runs as a light system (FLUTTER_TEST_SYSTEM_THEME=dark: a dark one), whatever the person's Mac is */
export function themeSource(theme: Theme | null, test: boolean, env: string | undefined): Theme | 'system' {
  if (theme) return theme
  return test ? (env === 'dark' ? 'dark' : 'light') : 'system'
}
