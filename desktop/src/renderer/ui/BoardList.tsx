/**
 * The board list, shown on launch: each board by its problem and when it last changed, newest first, plus
 * "New problem" and the bundled "Two Sum demo". Opening a board restores it where it was left. There is no delete
 * here (a board is never lost from this list).
 */
import type { BoardMeta } from '../../shared/api'
import { shownTitle, updatedLabel } from './boards'

interface Props {
  /** null while the list loads */
  boards: BoardMeta[] | null
  onOpen(id: string): void
  onNew(): void
  onDemo(): void
}

export function BoardList({ boards, onOpen, onNew, onDemo }: Props) {
  return (
    <section id="boards" className="boards" aria-label="Your boards">
      <div className="boards-in">
        <header className="boards-head">
          <h1>Flutter</h1>
          <div className="boards-acts">
            <button id="bNewBoard" type="button" className="primary" autoFocus onClick={onNew}>New problem</button>
            <button id="bDemoBoard" type="button" onClick={onDemo}>Two Sum demo</button>
          </div>
        </header>
        {boards && !boards.length && (
          <p className="boards-empty">Bring a problem you want to understand or solve. Your boards are kept here.</p>
        )}
        {boards && boards.length > 0 && (
          <ol className="boards-list">
            {boards.map((b) => (
              <li key={b.id}>
                <button type="button" className="board" data-id={b.id} onClick={() => onOpen(b.id)}>
                  <span className={'bt' + (b.title.trim() ? '' : ' untitled')}>{shownTitle(b.title)}</span>
                  <span className="bu">{updatedLabel(b.updated)}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}
