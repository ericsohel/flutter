/** The top bar: back to the board list, the demo's controls, Flutter's offline status and the hint (`?`), and a new problem. "Replay demo" plays the bundled
 *  Two Sum session on a fresh, unsaved board; "Your own problem" opens a new board. */
import type { Theme } from '../../shared/api'
import { topTitle } from './boards'

export type DemoState = 'off' | 'playing' | 'paused' | 'done'

interface Props {
  demo: DemoState
  /** what the demo plays: "Two Sum demo", or a played recording's title */
  demoTitle: string
  /** the open board's problem (its title), null before it has one */
  boardTitle?: string | null
  onReplay(): void
  onToggle(): void
  /** leave the demo board for the person's own */
  onBack(): void
  /** a new board */
  onNew(): void
  /** the board list */
  onBoards(): void
  /** Claude is usable; false: `Flutter is offline · local rules` */
  online?: boolean
  /** ask Flutter for a hint (on the Pen's target); none in the demo */
  onHint?(): void
  /** the theme showing, and the switch to the other one (this board's own, kept with it) */
  theme?: Theme
  onTheme?(): void
}

export function TopBar({ demo, demoTitle, boardTitle = null, onReplay, onToggle, onBack, onNew, onBoards, online = true, onHint, theme = 'light', onTheme }: Props) {
  return (
    <header className="topbar">
      <button id="bBoards" type="button" onClick={onBoards}>Boards</button>
      <span id="title" dir="auto">{topTitle(demo, demoTitle, boardTitle)}</span>
      <span className="grow" />
      {!online && demo === 'off' && <span id="offline" className="offline" role="status">Flutter is offline · local rules</span>}
      {onHint && demo === 'off' && <button id="bHint" type="button" title="Ask Flutter for a hint" aria-label="Ask Flutter for a hint" onClick={onHint}>?</button>}
      {(demo === 'playing' || demo === 'paused') && (
        <button id="bPlay" type="button" onClick={onToggle}>{demo === 'playing' ? 'Pause' : 'Play'}</button>
      )}
      {onTheme && (
        <button id="bTheme" type="button" title={theme === 'dark' ? 'Light theme for this board' : 'Dark theme for this board'} onClick={onTheme}>
          {theme === 'dark' ? 'Light' : 'Dark'}
        </button>
      )}
      <button id="bRe" type="button" onClick={onReplay}>Replay demo</button>
      <button id="bNew" type="button" onClick={onNew}>Your own problem</button>
      {demo !== 'off' && <button id="bBack" type="button" onClick={onBack}>My board</button>}
    </header>
  )
}
