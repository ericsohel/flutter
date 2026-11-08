import { useEffect, useRef } from 'react'
import type { Op } from '../../shared/types'
import { BoardSession, BoardStage } from '../model/session'

/** the board: the latest board (or a new one) opened in a session, shown on the stage */
export function App() {
  const host = useRef<HTMLElement>(null)
  useEffect(() => {
    const store = window.flutter.store
    const session = new BoardSession(store)
    const stage = new BoardStage(host.current!, session)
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
      stage.dispose()
      if (window.flutter.test) delete window.__test
    }
  }, [])
  return <main className="app" ref={host} />
}
