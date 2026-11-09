/** The top bar. On the person's own board it is only the board's title, quiet (and Flutter's offline status when it
 *  applies): everything else lives in the app menu (File › New Problem, Open Two Sum Demo, Boards…; View › Theme;
 *  Help › Ask Flutter for a Hint) and Esc goes to the board list (ui/esc.ts). The demo (or a played recording), never
 *  the person's board, keeps its own few controls: Pause / Play while it plays, Replay, and "My board" back. */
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
  /** Claude is usable; false: `Flutter is offline · local rules` */
  online?: boolean
}

export function TopBar({ demo, demoTitle, boardTitle = null, onReplay, onToggle, onBack, online = true }: Props) {
  return (
    <header className="topbar">
      <span id="title" dir="auto">{topTitle(demo, demoTitle, boardTitle)}</span>
      <span className="grow" />
      {!online && demo === 'off' && <span id="offline" className="offline" role="status">Flutter is offline · local rules</span>}
      {(demo === 'playing' || demo === 'paused') && (
        <button id="bPlay" type="button" onClick={onToggle}>{demo === 'playing' ? 'Pause' : 'Play'}</button>
      )}
      {demo !== 'off' && <button id="bRe" type="button" onClick={onReplay}>Replay</button>}
      {demo !== 'off' && <button id="bBack" type="button" onClick={onBack}>My board</button>}
    </header>
  )
}
