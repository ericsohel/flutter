/** The top bar: back to the board list, the demo's controls, and a new problem. "Replay demo" plays the bundled
 *  Two Sum session on a fresh, unsaved board; "Your own problem" opens a new board. */
export type DemoState = 'off' | 'playing' | 'paused' | 'done'

interface Props {
  demo: DemoState
  onReplay(): void
  onToggle(): void
  /** leave the demo board for the person's own */
  onBack(): void
  /** a new board */
  onNew(): void
  /** the board list */
  onBoards(): void
}

export function TopBar({ demo, onReplay, onToggle, onBack, onNew, onBoards }: Props) {
  return (
    <header className="topbar">
      <button id="bBoards" type="button" onClick={onBoards}>Boards</button>
      <span id="title">{demo === 'off' ? 'Flutter' : 'Flutter · Two Sum demo'}</span>
      <span className="grow" />
      {(demo === 'playing' || demo === 'paused') && (
        <button id="bPlay" type="button" onClick={onToggle}>{demo === 'playing' ? 'Pause' : 'Play'}</button>
      )}
      <button id="bRe" type="button" onClick={onReplay}>Replay demo</button>
      <button id="bNew" type="button" onClick={onNew}>Your own problem</button>
      {demo !== 'off' && <button id="bBack" type="button" onClick={onBack}>My board</button>}
    </header>
  )
}
