import { useCallback, useEffect, useRef, useState } from 'react'
import type { Op } from '../../shared/types'
import { BoardSession, BoardStage, type SaveIssue, type SaveState } from '../model/session'
import { Pen, clearPen, typeInto, validTarget } from './Pen'
import { TopBar, type DemoState } from './TopBar'
import { Gate, playOps } from '../replay/player'
import { PerfOverlay } from './PerfOverlay'
import { frameMeter } from '../motion/meter'
import twoSum from '../../../resources/demos/two-sum.json'

const DEMO_OPS = twoSum.ops as unknown as Op[]

/** the board: the latest board (or a new one) opened in a session, shown on the stage */
export function App() {
  const host = useRef<HTMLDivElement>(null)
  const [save, setSave] = useState<SaveState>('saved')
  const [issue, setIssue] = useState<SaveIssue>(null)
  const [session, setSession] = useState<BoardSession | null>(null)
  const [ready, setReady] = useState(false)
  // the Pen's target: the problem or an open question
  const [target, setTarget] = useState('P')
  const stageRef = useRef<BoardStage | null>(null)
  const [demo, setDemo] = useState<DemoState>('off')
  const gate = useRef(new Gate())
  const run = useRef<AbortController | null>(null)
  const home = useRef<string | null>(null)
  useEffect(() => {
    const store = window.flutter.store
    const session = new BoardSession(store)
    const stage = new BoardStage(host.current!, session)
    stageRef.current = stage
    setSession(session)
    // a closed, undone or folded target hands the Pen to the nearest question that can still take writing
    const offTarget = session.onChange((st) => setTarget((t) => validTarget(st, t)))
    // click a question (or a card on it) to write on it
    stage.onPick = (id) => {
      const st = session.state
      const n = st.nodes.get(id)
      if (!n) return
      const q = n.type === 'i' ? n.parent ?? 'P' : id
      const qn = st.nodes.get(q)
      if (qn && (qn.type === 'P' || (qn.type === 'q' && qn.open))) setTarget(q)
      ;(document.getElementById('pen') as HTMLTextAreaElement | null)?.focus()
    }
    const offSave = session.onSaveState((s, i) => { setSave(s); setIssue(i) })
    // main asks before the window closes: answer once everything is stored (main gives up after 3 s and asks)
    window.flutter.onFlushRequest(async () => { await session.flush(); return true })
    let live = true
    void (async () => {
      const boards = await store.listBoards()
      const id = boards[0]?.id ?? (await store.createBoard('Untitled board')).id
      if (live) await session.open(id)
      if (live) setReady(true)
    })().catch((e) => console.error('Flutter could not open a board:', e))
    let stopPerf: (() => void) | null = null
    if (window.flutter.test) {
      window.__test = {
        async loadOps(ops: Op[]) {
          const b = await store.createBoard('test board')
          await session.open(b.id)
          session.beginStep()
          for (const op of ops) session.apply(op)
          await session.flush()
        },
        typeInto,
        retargets: () => Object.fromEntries(stage.retargetCounts()),
        targets: () => stage.targetPositions(),
        play: (ops, speed) => playRef.current!(ops, speed),
        perf: {
          start() {
            stopPerf?.()
            frameMeter.reset()
            stopPerf = frameMeter.hold()
          },
          stop() {
            stopPerf?.()
            stopPerf = null
          },
          stats: () => frameMeter.stats(),
          samples: () => frameMeter.samples()
        },
        layout: () => ({ ...stage.layoutStats(), mainSolves: (globalThis as { __flutterSolves?: number }).__flutterSolves ?? 0 })
      }
    }
    return () => {
      run.current?.abort()
      live = false
      offSave()
      offTarget()
      stage.dispose()
      stageRef.current = null
      stopPerf?.()
      if (window.flutter.test) delete window.__test
    }
  }, [])
  useEffect(() => { stageRef.current?.select(target === 'P' ? null : target) }, [target, session])
  /** a recorded session (the bundled Two Sum one by default), typed into the Pen on a fresh board that is never stored */
  const replay = (ops: Op[] = DEMO_OPS.slice(0, window.__test?.demoOps ?? DEMO_OPS.length), speed = window.__test?.demoSpeed ?? 1): Promise<void> => {
    if (!session) return Promise.resolve()
    run.current?.abort()
    const ac = new AbortController()
    run.current = ac
    if (!session.ephemeral && session.boardId) home.current = session.boardId
    gate.current.paused = false
    session.openEphemeral()
    setTarget('P')
    setDemo('playing')
    return playOps(session, ops, { speed, signal: ac.signal, gate: gate.current, onTarget: setTarget, type: typeInto, clear: clearPen })
      .then(() => { if (run.current === ac) setDemo('done') })
      .catch((e) => { if (e?.name !== 'AbortError') console.error('The replay failed:', e) })
  }
  // the e2e plays its own recordings through the same path
  const playRef = useRef(replay)
  playRef.current = replay
  const solveMs = useCallback(() => stageRef.current?.layoutStats().lastMs ?? 0, [])
  const toggle = () => {
    gate.current.paused = !gate.current.paused
    setDemo(gate.current.paused ? 'paused' : 'playing')
  }
  const back = async () => {
    if (!session) return
    run.current?.abort()
    run.current = null
    setDemo('off')
    const boards = await window.flutter.store.listBoards()
    const id = home.current && boards.some((b) => b.id === home.current) ? home.current : boards[0]?.id
    if (id) await session.open(id)
    setTarget('P')
  }
  return (
    <main className="app">
      <TopBar demo={demo} onReplay={() => void replay()} onToggle={toggle} onBack={() => void back()} />
      {/* the stage mounts here, outside React's children */}
      <div ref={host} />
      {session && <Pen session={session} ready={ready} target={target} onTarget={setTarget} />}
      <PerfOverlay solveMs={solveMs} />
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
