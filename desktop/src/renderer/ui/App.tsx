import { useCallback, useEffect, useRef, useState } from 'react'
import type { BoardMeta } from '../../shared/api'
import type { Op } from '../../shared/types'
import { BoardSession, BoardStage, titleOf, type SaveIssue, type SaveState } from '../model/session'
import { exportRefusal, recordingOf } from '../../shared/recording'
import { Pen, clearPen, editCode, penBlur, penHolds, penSay, penTuck, typeInto, validTarget } from './Pen'
import { TopBar, type DemoState } from './TopBar'
import { Gate, playOps } from '../replay/player'
import { PerfOverlay } from './PerfOverlay'
import { BoardList } from './BoardList'
import { backFromDemo, lastTarget } from './boards'
import { frameMeter } from '../motion/meter'
import { Agents, type AgentsStatus } from '../agents/agents'
import { CodeRuns } from '../model/runs'
import { Dock } from './Dock'
import { Column } from './Column'
import { columnShow, columnTuck, columnWrite, columnWriting, penEditorOpen } from './columnControl'
import { ESC_BLUR, ESC_WORDS, closeClaim, escAction, escClaimed } from './esc'
import { keepLiveDrafts, keepProgramMode, loadDrafts, programModeOf } from './drafts'
import type { MenuCommand } from '../../shared/api'
import { withPieces } from '../model/program'
import { prewarmEditor } from '../pen/editor'
import { applyTheme } from './theme'
import twoSum from '../../../resources/demos/two-sum.json'

const DEMO_OPS = twoSum.ops as unknown as Op[]
const TWO_SUM_TITLE = 'Two Sum demo'

/** the title of a played recording: the one given, else its problem (on one line) */
const recordingTitle = (ops: readonly Op[], title?: string): string => {
  const t = title ?? ops.find((o) => o.op === 'problem')?.text ?? 'Replay'
  return t.replace(/\s+/g, ' ').trim() || 'Replay'
}

/** on launch the board list; a board (stored, new or the demo) opened in a session, shown on the stage */
export function App() {
  const host = useRef<HTMLDivElement>(null)
  const [save, setSave] = useState<SaveState>('saved')
  const [issue, setIssue] = useState<SaveIssue>(null)
  /** a quiet word to the person (an export that could not be made), gone after a while */
  const [notice, setNoticeState] = useState<string | null>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const setNotice = useCallback((s: string) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current)
    setNoticeState(s)
    noticeTimer.current = setTimeout(() => setNoticeState(null), 8000)
  }, [])
  useEffect(() => () => { if (noticeTimer.current) clearTimeout(noticeTimer.current) }, [])
  const [session, setSession] = useState<BoardSession | null>(null)
  // a board is open (else the list is shown)
  const [ready, setReady] = useState(false)
  const [boards, setBoards] = useState<BoardMeta[] | null>(null)
  // the Pen's target: the problem or an open question
  const [target, setTarget] = useState('P')
  const stageRef = useRef<BoardStage | null>(null)
  // the stage and the agents, for Flutter's dock and the top bar (they live as long as the app)
  const [stage, setStage] = useState<BoardStage | null>(null)
  const [agents, setAgents] = useState<Agents | null>(null)
  const [status, setStatus] = useState<AgentsStatus>({ online: true, thinking: false })
  const [demo, setDemo] = useState<DemoState>('off')
  const [demoTitle, setDemoTitle] = useState(TWO_SUM_TITLE)
  // the open board's problem: the top bar's title
  const [boardTitle, setBoardTitle] = useState<string | null>(null)
  const demoTitleRef = useRef(demoTitle)
  demoTitleRef.current = demoTitle
  // the piece being written in the program column (Plan 3 Task 4b), for the Pen's slim line
  const [writingLeft, setWritingLeft] = useState<string | null>(null)
  // the program column's width: the camera's left keep-out and the Pen's place (set on the Pen alone, never on the
  // document's root: a root variable would restyle every card on the board)
  const [colW, setColW] = useState(0)
  const onColumnWidth = useCallback((w: number, writing: boolean) => {
    stageRef.current?.setLeft(w, writing)
    setColW(w)
  }, [])
  const runsRef = useRef<CodeRuns | null>(null)
  const [runningIds, setRunningIds] = useState<ReadonlySet<string>>(new Set())
  const gate = useRef(new Gate())
  const run = useRef<AbortController | null>(null)
  const home = useRef<string | null>(null)
  useEffect(() => {
    const store = window.flutter.store
    const session = new BoardSession(store)
    // where each board's code lives, when the person chose (the call rule's overrides): kept with its drafts
    session.programPrefs = { get: programModeOf, set: keepProgramMode }
    const stage = new BoardStage(host.current!, session)
    stageRef.current = stage
    setSession(session)
    // Flutter and the agents: they hear the person's steps and answer through the session (never in a replay or the demo)
    const agents = new Agents(session, window.flutter.brain, { onSelect: (id) => setTarget(id) })
    const offTidy = agents.onTidying((ids) => stage.tidying(ids))
    const offDrawing = agents.onDrawing((ids) => stage.drawing(ids))
    const offStatus = agents.onStatus((s) => setStatus(s))
    // a code card's ▶ run: main runs it (python3 or a JavaScript process); its output lands on the run's step
    const runs = new CodeRuns(session, window.flutter)
    runsRef.current = runs
    const offRunning = runs.onRunning((ids) => { stage.running(ids); setRunningIds(ids) })
    stage.onRun = (id) => { runs.run(id) }
    // a code card's `edit`: the Pen opens it in the editor (a clean run places a new version)
    stage.onEdit = (id) => editCode(id)
    // a piece's one-line card: the program column opens that piece
    stage.onPiece = (id) => columnShow(id)
    // "move code to the left" on a code card: the column opens anyway (the person's call), at that piece
    stage.onToLeft = (id) => {
      session.setProgramMode('left')
      columnShow(id)
    }
    // the board's own theme shows while it is open (the list and a new board follow the system)
    const offTheme = session.onTheme(applyTheme)
    // File › Export Recording…: the open board's live ops as {title, ops} (nothing on the list or an empty board)
    const offExport = window.flutter.onExportRecording(() => {
      if (!session.boardId) return
      const rec = recordingOf(session.ephemeral ? demoTitleRef.current : titleOf(session.state) ?? '', session.storedOps())
      if (!rec.ops.length) return
      // over the limits a recording could not be opened again: say so, quietly, and write nothing
      const no = exportRefusal(rec)
      if (no) return setNotice(no)
      window.flutter.saveRecording(rec).catch((e) => {
        console.error('Flutter could not export the recording:', e)
        setNotice("Couldn't export the recording.")
      })
    })
    // File › Open Recording…: played onto a new board of the person's own, at the recorded pace
    const offOpen = window.flutter.onOpenRecording((rec) => {
      void playRef.current(rec.ops, window.__test?.demoSpeed ?? 1, recordingTitle(rec.ops, rec.title || undefined), true)
    })
    // View › Overview (⌘\\): the whole board, and back (only while a board is open)
    const offOverview = window.flutter.onToggleOverview(() => { if (session.boardId) stage.toggleOverview() })
    setStage(stage)
    setAgents(agents)
    // typing or touching the board: Resting ends, the idle clock starts again
    const poke = () => agents.poke()
    addEventListener('keydown', poke, true)
    addEventListener('pointerdown', poke, true)
    // a closed, undone or folded target hands the Pen to the nearest question that can still take writing
    const offTarget = session.onChange((st) => {
      setTarget((t) => validTarget(st, t))
      setBoardTitle(st.nodes.get('P')?.text ?? null)
      setReady(session.boardId !== null)
    })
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
    // main asks before the window closes: answer once everything is stored (main gives up after 3 s and asks); a
    // write held only in memory (the store and the recovery file both failed) answers false, so main asks too
    // what the open board's Pen and column hold unplaced is kept with it first (ui/drafts.ts)
    window.flutter.onFlushRequest(async () => {
      // the board first (a new one is created by its first write), then what its Pen and column hold
      const ok = await session.flush()
      try { await keepLiveDrafts() } catch (e) { console.error('Flutter could not keep the drafts:', e) }
      return ok
    })
    // every board's kept drafts, read once: a board opened later gets its own back
    void loadDrafts(store)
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
        play: (ops, speed, title) => playRef.current!(ops, speed, recordingTitle(ops, title)),
        apply(ops: Op[]) {
          session.beginStep()
          for (const op of ops) session.apply(op)
        },
        card(id: string) {
          const n = session.state.nodes.get(id)
          return n ? { parent: n.parent ?? null, text: n.text, kind: n.kind ?? null, vis: n.vis } : null
        },
        notes: () => session.state.notes.map((n) => ({ at: n.at, text: n.text, tone: n.tone ?? null })),
        liveFigs: () => Object.keys(session.state.liveFigs),
        camera: () => stage.cameraState(),
        overview: (on: boolean) => stage.overview(on),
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
        restoredFrom: () => session.restoredFrom,
        layout: () => ({ ...stage.layoutStats(), mainSolves: (globalThis as { __flutterSolves?: number }).__flutterSolves ?? 0 })
      }
    }
    return () => {
      run.current?.abort()
      removeEventListener('keydown', poke, true)
      removeEventListener('pointerdown', poke, true)
      offTidy()
      offDrawing()
      offStatus()
      offRunning()
      runs.dispose()
      agents.dispose()
      setAgents(null)
      setStage(null)
      offSave()
      offTarget()
      offTheme()
      offOverview()
      offExport()
      offOpen()
      stage.dispose()
      stageRef.current = null
      stopPerf?.()
      if (window.flutter.test) delete window.__test
    }
  }, [])
  useEffect(() => { stageRef.current?.select(target === 'P' ? null : target) }, [target, session])
  // CodeMirror's first mount restyles the page once: done at an idle moment after a board opens
  useEffect(() => { if (ready) prewarmEditor() }, [ready])
  // the list (re)loads whenever it is shown, and after a board goes to the trash or comes back
  const [trash, setTrash] = useState<Array<BoardMeta & { deleted: number }>>([])
  const listLive = useRef(0)
  const loadList = useCallback(() => {
    const k = ++listLive.current
    window.flutter.store.listBoards().then((b) => { if (listLive.current === k) setBoards(b) }, (e) => console.error('Flutter could not list the boards:', e))
    window.flutter.store.listTrash().then((t) => { if (listLive.current === k) setTrash(t) }, (e) => console.error('Flutter could not list the trash:', e))
  }, [])
  useEffect(() => {
    if (ready || !session) return
    setBoards(null)
    loadList()
    return () => { listLive.current++ }
  }, [ready, session, loadList])
  const trashBoard = (id: string) => {
    window.flutter.store.trashBoard(id).then(loadList, (e) => console.error('Flutter could not delete the board:', e))
  }
  const restoreBoard = (id: string) => {
    window.flutter.store.restoreBoard(id).then(loadList, (e) => console.error('Flutter could not restore the board:', e))
  }
  const stopDemo = () => {
    run.current?.abort()
    run.current = null
    setDemo('off')
  }
  /** restore a stored board: positions are solved again, the camera frames its newest card, the Pen goes back there */
  const openBoard = async (id: string) => {
    if (!session) return
    stopDemo()
    try {
      await loadDrafts(window.flutter.store)
      await session.open(id)
    } catch (e) {
      console.error('Flutter could not open the board:', e)
      return
    }
    if (session.boardId === id) setTarget(validTarget(session.state, lastTarget(session.state)))
  }
  const newBoard = () => {
    if (!session) return
    stopDemo()
    session.openNew()
    setTarget('P')
  }
  const toList = () => {
    if (!session) return
    stopDemo()
    home.current = null
    session.close()
  }
  /**
   * A recorded session (the bundled Two Sum one by default), typed into the Pen. The demo plays on a fresh board that
   * is never stored; an opened recording (`stored`, File › Open Recording…) plays onto a new board of the person's own,
   * stored as it plays (no agent hears it), which is theirs to write on once it ends.
   */
  const replay = (
    ops: Op[] = DEMO_OPS.slice(0, window.__test?.demoOps ?? DEMO_OPS.length),
    speed = window.__test?.demoSpeed ?? 1,
    title = TWO_SUM_TITLE,
    stored = false
  ): Promise<void> => {
    if (!session) return Promise.resolve()
    run.current?.abort()
    const ac = new AbortController()
    run.current = ac
    if (!session.ephemeral) home.current = session.boardId
    gate.current.paused = false
    if (stored) session.openNew()
    else session.openEphemeral()
    setTarget('P')
    setDemoTitle(title)
    setDemo('playing')
    return playOps(session, ops, { speed, signal: ac.signal, gate: gate.current, onTarget: setTarget, type: typeInto, clear: clearPen })
      .then(() => { if (run.current === ac) { if (stored) run.current = null; setDemo(stored ? 'off' : 'done') } })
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
  /** leave the demo: back to the board it was started from (when that board is stored), a fresh board when that was
   *  a new one with nothing on it yet, else to the list */
  const back = async () => {
    if (!session) return
    stopDemo()
    const boards = await window.flutter.store.listBoards()
    const id = home.current
    const to = backFromDemo(id, boards.map((b) => b.id))
    if (to === 'open') await openBoard(id!)
    else if (to === 'new') newBoard()
    else toList()
  }
  // the app menu (File › New Problem, Open Two Sum Demo, Boards…; View › Theme; Help › Ask Flutter for a Hint) and
  // Esc (ui/esc.ts): the latest closures, heard by listeners set once
  const onMenu = (cmd: MenuCommand) => {
    if (!session) return
    if (cmd === 'new') return newBoard()
    if (cmd === 'demo') return void replay()
    if (!ready) return
    if (cmd === 'boards') return toList()
    if (cmd === 'theme-light') return session.setTheme('light')
    if (cmd === 'theme-dark') return session.setTheme('dark')
    if (cmd === 'theme-system') return session.setTheme(null)
    if (cmd === 'hint' && demo === 'off' && !session.ephemeral && !session.playing) agents?.hint(validTarget(session.state, target))
  }
  const onEsc = (): boolean => {
    if (!session) return false
    const held = penHolds()
    const act = escAction({
      board: ready,
      demo: demo !== 'off' || session.ephemeral,
      editor: penEditorOpen() || columnWriting(),
      claimed: escClaimed(),
      overview: !!stage?.cameraState().overview,
      typing: held.typing,
      words: held.words,
      unsaved: session.unsaved
    })
    if (act === 'none') return false
    if (act === 'editor') { if (!penTuck()) columnTuck() }
    else if (act === 'claim') closeClaim()
    else if (act === 'overview') stage?.overview(false)
    else if (act === 'blur') { penBlur(); penSay(ESC_BLUR) }
    else if (act === 'stay-words') penSay(ESC_WORDS)
    else toList()
    return true
  }
  const keys = useRef({ onMenu, onEsc })
  keys.current = { onMenu, onEsc }
  useEffect(() => {
    const off = window.flutter.onMenu((cmd) => keys.current.onMenu(cmd))
    // an editor's own Esc (CodeMirror's keymap) has already run on its way here, and prevented the default
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      if (keys.current.onEsc()) e.preventDefault()
    }
    addEventListener('keydown', onKey)
    return () => { off(); removeEventListener('keydown', onKey) }
  }, [])
  // the menu enables the board's items (Boards…, Theme, the hint) for what shows
  useEffect(() => {
    try { window.flutter.setMenuWhere(!ready ? 'list' : demo !== 'off' || session?.ephemeral ? 'demo' : 'own') } catch (e) { console.error('Flutter could not set the menu:', e) }
  }, [ready, demo, session, boardTitle])
  return (
    <main className="app">
      {ready && (
        <TopBar
          demo={demo} demoTitle={demoTitle} boardTitle={boardTitle} onReplay={() => void replay()} onToggle={toggle} onBack={() => void back()}
          online={status.online}
        />
      )}
      {/* the stage mounts here, outside React's children */}
      <div ref={host} />
      {session && (
        <Pen
          session={session} ready={ready} target={target} onTarget={setTarget} agents={agents}
          dock={ready ? <Dock session={session} agents={agents} stage={stage} /> : null}
          onEditing={(id) => stage?.focusCard(id)}
          onHandOff={(src, editing, run, cursor) => columnWrite(src, editing, run, cursor)}
          writingLeft={writingLeft}
          colW={colW}
        />
      )}
      {session && ready && (
        <Column session={session} agents={agents} target={target} onTarget={setTarget} onWidth={onColumnWidth} onWriting={setWritingLeft}
          running={runningIds}
          onPlay={(id) => { const s = session; runsRef.current?.run(id, (src) => withPieces(s.state, src, null).src) }}
        />
      )}
      <PerfOverlay solveMs={solveMs} />
      {session && !ready && <BoardList boards={boards} trash={trash} onOpen={(id) => void openBoard(id)} onNew={newBoard} onDemo={() => void replay()} onTrash={trashBoard} onRestore={restoreBoard} />}
      {notice && <div className="notice" id="notice" role="status">{notice}</div>}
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
