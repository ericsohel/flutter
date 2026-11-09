/**
 * The board list, shown on launch: each board by its problem and when it last changed, newest first, plus
 * "New problem" and the bundled "Two Sum demo". Opening a board restores it where it was left.
 * Deleting a board asks first, then moves it to the trash, where it is kept 30 days and can be restored as it was
 * (anti-goal: losing a board). The trash shows under the list once it holds anything.
 */
import { useState } from 'react'
import type { BoardMeta } from '../../shared/api'
import { daysLeft, listTitle, shownTitle, updatedLabel } from './boards'
import { keptDrafts } from './drafts'

interface Props {
  /** null while the list loads */
  boards: BoardMeta[] | null
  /** the boards in the trash, with when they were deleted */
  trash?: Array<BoardMeta & { deleted: number }>
  onOpen(id: string): void
  onNew(): void
  onDemo(): void
  /** move a board to the trash (the list has asked) */
  onTrash?(id: string): void
  onRestore?(id: string): void
}

export function BoardList({ boards, trash = [], onOpen, onNew, onDemo, onTrash, onRestore }: Props) {
  // the board whose delete is being asked about
  const [asking, setAsking] = useState<string | null>(null)
  const [trashOpen, setTrashOpen] = useState(false)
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
            {boards.map((b) => ({ ...b, title: listTitle(b.title, keptDrafts(b.id).words) })).map((b) => (
              <li key={b.id} className={asking === b.id ? 'asking' : ''}>
                {asking === b.id ? (
                  <div className="ask" role="alertdialog" aria-label="Delete this board?" data-id={b.id}>
                    <span className="q">Move <b>{shownTitle(b.title)}</b> to the trash? It is kept there for 30 days.</span>
                    <button type="button" className="yes" autoFocus onClick={() => { setAsking(null); onTrash?.(b.id) }}>Move to trash</button>
                    <button type="button" className="no" onClick={() => setAsking(null)}>Keep it</button>
                  </div>
                ) : (
                  <>
                    <button type="button" className="board" data-id={b.id} onClick={() => onOpen(b.id)}>
                      <span className={'bt' + (b.title.trim() ? '' : ' untitled')}>{shownTitle(b.title)}</span>
                      <span className="bu">{updatedLabel(b.updated)}</span>
                    </button>
                    {onTrash && (
                      <button type="button" className="del" data-id={b.id} title="Delete this board" aria-label={'Delete ' + shownTitle(b.title)} onClick={() => setAsking(b.id)}>
                        delete
                      </button>
                    )}
                  </>
                )}
              </li>
            ))}
          </ol>
        )}
        {trash.length > 0 && (
          <div className="trash">
            <button id="bTrash" type="button" className="tt" aria-expanded={trashOpen} onClick={() => setTrashOpen((o) => !o)}>
              {'Trash · ' + trash.length}
            </button>
            {trashOpen && (
              <ol className="boards-list trash-list">
                {trash.map((b) => (
                  <li key={b.id}>
                    <span className={'bt' + (b.title.trim() ? '' : ' untitled')}>{shownTitle(b.title)}</span>
                    <span className="bu">{daysLeft(b.deleted)}</span>
                    {onRestore && <button type="button" className="restore" data-id={b.id} onClick={() => onRestore(b.id)}>Restore</button>}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
