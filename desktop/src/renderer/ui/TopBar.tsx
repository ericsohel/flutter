/** The top bar: the demo's controls. "Replay demo" plays the bundled Two Sum session on a fresh, unsaved board. */
export type DemoState = 'off' | 'playing' | 'paused' | 'done'

interface Props {
  demo: DemoState
  onReplay(): void
  onToggle(): void
  /** leave the demo board for the person's own */
  onBack(): void
}

export function TopBar({ demo, onReplay, onToggle, onBack }: Props) {
  return (
    <header className="topbar">
      <span id="title">{demo === 'off' ? 'Flutter' : 'Flutter · Two Sum demo'}</span>
      <span className="grow" />
      {(demo === 'playing' || demo === 'paused') && (
        <button id="bPlay" type="button" onClick={onToggle}>{demo === 'playing' ? 'Pause' : 'Play'}</button>
      )}
      <button id="bRe" type="button" onClick={onReplay}>Replay demo</button>
      {demo !== 'off' && <button id="bBack" type="button" onClick={onBack}>My board</button>}
    </header>
  )
}
