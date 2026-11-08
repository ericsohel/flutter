import { useEffect, useRef, useState } from 'react'
import type { Op } from '../../shared/types'
import { BoardSession, BoardStage, type SaveIssue, type SaveState } from '../model/session'

/** the board: the latest board (or a new one) opened in a session, shown on the stage */
export function App() {
  const host = useRef<HTMLDivElement>(null)
  const [save, setSave] = useState<SaveState>('saved')
  const [issue, setIssue] = useState<SaveIssue>(null)
  useEffect(() => {
    const store = window.flutter.store
    const session = new BoardSession(store)
    const stage = new BoardStage(host.current!, session)
    const offSave = session.onSaveState((s, i) => { setSave(s); setIssue(i) })
    // main asks before the window closes: answer once everything is stored (main gives up after 3 s and asks)
    window.flutter.onFlushRequest(async () => { await session.flush(); return true })
    let live = true
    void (async () => {
      const boards = await store.listBoards()
      const id = boards[0]?.id ?? (await store.createBoard('Untitled board')).id
      if (live) await session.open(id)
    })().catch((e) => console.error('Flutter could not open a board:', e))
    if (window.flutter.test) {
      window.__test = {
        async loadOps(ops: Op[]) {
          const b = await store.createBoard('test board')
          await session.open(b.id)
          session.beginStep()
          for (const op of ops) session.apply(op)
          await session.flush()
        }
      }
    }
    return () => {
      live = false
      offSave()
      stage.dispose()
      if (window.flutter.test) delete window.__test
    }
  }, [])
  return (
    <main className="app">
      {/* the stage mounts here, outside React's children */}
      <div ref={host} />
      {/* a write failed: the work is kept and retried; say so until it is stored */}
      {(save === 'retrying' || issue) && (
        <div className="savemark" role="status">
          {[
            issue === 'recovered' && "Couldn't save some changes · kept in a recovery file",
            issue === 'lost' && "Couldn't save some changes",
            save === 'retrying' && 'not saved, retrying'
          ].filter(Boolean).join(' · ')}
        </div>
      )}
    </main>
  )
}
