/**
 * The program column (Plan 3 Task 4b; app/living/DECISIONS.md "Code", sheets app/living/layout/code-handoff.png and
 * app/living/real/column-states.png). Small problems keep code on the board; once the pieces make a program
 * (model/program.ts `programOf`) the column on the left holds every piece:
 *  - 320 px wide; each piece is a section: its name, its versions (the newest underlined, an older one a click away),
 *    its code read-only with the gallery's syntax colours. One piece is open at a time (the newest one changed, or the
 *    one asked for); the others fold to their first line;
 *  - the last run, drawn as the thing being built (a word and its marks become squares), else its plain output;
 *  - writing: code typed in the Pen hands off here (ui/columnControl.ts), and `edit` on a piece opens it here. The
 *    section becomes the editor in place (ui/CodeBox.tsx, its run panel under it) and the column widens to half the
 *    screen; placing it, Esc or ⌘E ends writing and the column returns to 320 px, in one glide each way. A draft
 *    not placed is kept, tucked (each a dashed line, newest first): another hand-off never throws one away; Esc on
 *    one line of new code gives it back to the Pen as words. `edit` refused while the Pen's editor is open says why;
 *  - closed, it is a 48 px rail of piece names: a click opens the column at that piece. A board with no program has
 *    no column and no rail.
 * Whether it is open is per-board UI state, kept in memory (never an op). Its width is the camera's left keep-out
 * (`onWidth`): opening and closing move the camera only when its subject would be covered; writing at half the
 * screen frames the subject in the right half (one glide in, one glide back: model/view.ts `setLeft`).
 *
 * Frames (fix round 1): a hand-off mounts the editor first, at the column's present width, and starts the widening on
 * the next frame, so CodeMirror's mount never lands on the glide's first frame. The column's contents sit in a box of
 * fixed width (`.colin`): the column's own width glides over it, and nothing inside re-lays out frame by frame.
 * "▶ play it" runs the program: the piece that calls the others, with their newest versions (`onPlay`).
 *
 * The call rule (app/living/trigger/trigger-rule.png): the column comes when one piece calls another. A quiet "back to
 * the board" in the header returns the code to cards on the board, and the rule stays off for that board
 * (`session.setProgramMode('board')`) until the person chooses "make this a program" or "move code to the left". Drafts
 * tucked here go to the Pen's shelf then (nothing typed is lost).
 */
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { BoardSession } from '../model/session'
import type { Agents } from '../agents/agents'
import { pieceOf, programOf, runGrid, type Piece, type Program } from '../model/program'
import { placeCode, placeFix, placeVersion } from '../pen/place'
import { onLabel } from '../pen/label'
import { pieceName, placedSource } from '../pen/editor'
import { runOut, type EditorRun } from '../pen/runcode'
import { hlLine } from '../render/cards'
import { liveReds, redIndexes, redLines, redText } from '../agents/redtest'
import type { BoardState, Red } from '../../shared/types'
import { shownOut } from '../model/runs'
import { CodeBox, type CodeBoxHandle, type PlaceMode } from './CodeBox'
import { penEditorOpen, penShelve, setColumnControl } from './columnControl'
import { penWords, validTarget } from './Pen'
import { keepDrafts, keptDrafts, liveDrafts, type KeptDraft } from './drafts'

/** the column's word when its `edit` is refused: the Pen's editor is open */
export const PEN_FIRST = 'finish or tuck the code in the Pen first'

export const COLUMN_W = 320
export const RAIL_W = 48
/** the column while code is written in it: half the screen */
export const writingWidth = (w: number = innerWidth): number => Math.round(w / 2)

/** per board: the column was closed to its rail (UI state, in memory only) */
const closedOn = new Map<string, boolean>()

interface Writing { key: number; src: string; editing: string | null; run: { src: string; r: EditorRun } | null; cursor?: number }

interface Props {
  session: BoardSession
  agents?: Agents | null
  /** the Pen's target: a new piece goes on it */
  target: string
  onTarget(id: string): void
  /** the column's width on screen (0: none), and whether it is the writing width, for the camera's left keep-out
   *  and the Pen's place */
  onWidth(w: number, writing: boolean): void
  /** "▶ play it": run the program's top piece (with the pieces it calls) */
  onPlay?(id: string): void
  /** the code cards running now */
  running?: ReadonlySet<string>
  /** the piece being written here (null: none), for the Pen's slim line */
  onWriting(name: string | null): void
}

/** a run's output as rows of squares (the sheet's Wordle grid): G a heavy square, Y a dot, `.` faint, X red */
function Grid({ rows }: { rows: Array<{ word: string; marks: string }> }) {
  const S = 26
  const G = 4
  const w = Math.max(...rows.map((r) => r.word.length)) * (S + G)
  return (
    <svg className="grid" width={w} height={rows.length * (S + G)} aria-hidden="true">
      {rows.map((r, j) => [...r.word].map((c, i) => {
        const k = r.marks[i]
        const x = 1 + i * (S + G)
        const y = 1 + j * (S + G)
        const cls = k === 'G' ? 'g' : k === 'Y' ? 'y' : k === 'X' ? 'x' : 'n'
        return (
          <g key={j + '.' + i} className={cls}>
            <rect x={x} y={y} width={S} height={S} rx={2} />
            <text x={x + S / 2} y={y + S / 2 + 4.5} textAnchor="middle">{c}</text>
            {k === 'Y' && <circle cx={x + S - 5} cy={y + 5} r={2} />}
          </g>
        )
      }))}
    </svg>
  )
}

/** a live red pen, as its note says it */
const redNote = (st: BoardState, r: Red): string => redText(st.nodes.get(r.from)?.kind ?? 'check', r.test, r.result, r.want ?? '')

/** a piece's code, read-only; the red pen's lines underlined (as on its card) */
function Code({ src, old, red = [] }: { src: string; old?: boolean; red?: string[] }) {
  const lines = src.split('\n')
  const at = redIndexes(lines, red)
  return (
    <pre className={'code' + (old ? ' old' : '')}>
      {lines.map((l, i) => <span key={i} className={at.has(i) ? 'redl' : undefined} dangerouslySetInnerHTML={{ __html: hlLine(l) || ' ' }} />)}
    </pre>
  )
}

export function Column({ session, agents, target, onTarget, onWidth, onWriting, onPlay, running }: Props) {
  const [, rerender] = useReducer((x: number) => x + 1, 0)
  const board = session.boardId
  const prog: Program | null = board ? programOf(session.state, session.programMode) : null
  const [writing, setWritingState] = useState<Writing | null>(null)
  const writingRef = useRef(writing)
  const setWriting = (w: Writing | null) => { writingRef.current = w; setWritingState(w); if (!w) setWide(false) }
  /** the column has widened for writing: one frame after the editor mounted (its mount never opens the glide) */
  const [wide, setWide] = useState(false)
  useEffect(() => {
    if (!writing || wide) return
    let h = requestAnimationFrame(() => { h = requestAnimationFrame(() => setWide(true)) })
    return () => cancelAnimationFrame(h)
  }, [writing, wide])
  /** drafts kept unplaced (Esc, ⌘E, or another piece opened while one was written), newest first, each with its
   *  last run: a dashed line in the column opens each again. Typed code is never thrown away */
  /** the board the column's drafts belong to (null: none, or the demo): another board keeps them with this one
   *  (ui/drafts.ts) and brings its own back, tucked */
  const owner = useRef<string | null>(session.boardId && !session.ephemeral ? session.boardId : null)
  const keyRef = useRef(0)
  const fromKept = (l: KeptDraft[]): Writing[] => l.map((t) => ({ ...t, key: ++keyRef.current }))
  const [tucked, setTuckedState] = useState<Writing[]>(() => fromKept(keptDrafts(owner.current).column))
  const tuckedRef = useRef(tucked)
  const setTucked = (l: Writing[]) => { tuckedRef.current = l; setTuckedState(l) }
  /** keep draft `w` (unless it is empty), newest first; the same code for the same card is kept once */
  const keepDraft = (w: Writing) => {
    if (!placedSource(w.src)) return
    const same = (t: Writing) => t.editing === w.editing && placedSource(t.src) === placedSource(w.src)
    setTucked([w, ...tuckedRef.current.filter((t) => !same(t))])
  }
  /** the piece open (by name), and an older version shown in its place */
  const [openName, setOpenName] = useState<string | null>(null)
  const [older, setOlder] = useState<{ name: string; v: number } | null>(null)
  const [say, setSay] = useState<string | null>(null)
  const box = useRef<CodeBoxHandle | null>(null)
  /** a discarded draft, until the next thing the person does here: the column's line can bring it back */
  const [discarded, setDiscarded] = useState<Writing | null>(null)
  const targetRef = useRef(target)
  targetRef.current = target

  // another board: nothing carries over but its own closed-or-open
  const shownBoard = useRef(board)
  /** the board had no program at the last render: the column slides in (it was just made) */
  const hadProgram = useRef<boolean>(!!prog)
  const slide = useRef(false)
  if (shownBoard.current !== board) {
    shownBoard.current = board
    hadProgram.current = !!prog
    slide.current = false
  } else if (!!prog !== hadProgram.current) {
    slide.current = !!prog
    hadProgram.current = !!prog
  }
  /** what the column holds unplaced now: the draft being written, then the tucked ones */
  const heldNow = (): KeptDraft[] => {
    const w = liveWriting()
    return [...(w ? [w] : []), ...tuckedRef.current]
      .filter((t) => placedSource(t.src))
      .map((t) => ({ src: t.src, editing: t.editing, run: t.run }))
  }
  useEffect(() => liveDrafts('column', () => (owner.current ? { board: owner.current, drafts: { column: heldNow() } } : null)))
  useEffect(() => {
    let seen = session.boardId
    const off = session.onChange(() => {
      const id = session.boardId && !session.ephemeral ? session.boardId : null
      if (session.boardId !== seen) {
        seen = session.boardId
        // another board: the column's drafts stay with the one it leaves; the next one's come back, tucked
        if (owner.current) keepDrafts(owner.current, { column: heldNow() })
        owner.current = id
        setWriting(null)
        setTucked(fromKept(keptDrafts(id).column))
        setDiscarded(null)
      }
      rerender()
    })
    return () => {
      off()
      // the column goes (the board list): what it holds stays with its board
      if (owner.current) keepDrafts(owner.current, { column: heldNow() })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session])
  useEffect(() => {
    setOpenName(null)
    setOlder(null)
    setSay(null)
    // the board switch is the session's change: the effect runs once per board
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board])
  // the window's width sets the writing width
  useEffect(() => {
    const f = () => rerender()
    addEventListener('resize', f)
    return () => removeEventListener('resize', f)
  }, [])

  const closed = !!(board && closedOn.get(board))
  const setClosed = (c: boolean) => {
    if (!board) return
    if (c) closedOn.set(board, true)
    else closedOn.delete(board)
    rerender()
  }
  // the program went away (an undo) while writing: the code goes back to nowhere but stays in the editor's draft
  const shown = !!prog || !!writing
  const half = writingWidth()
  const width = !shown ? 0 : writing ? (wide ? half : COLUMN_W) : closed ? RAIL_W : COLUMN_W
  const widthRef = useRef(-1)
  useLayoutEffect(() => {
    if (width === widthRef.current) return
    widthRef.current = width
    onWidth(width, !!writing && wide)
  })
  // gone (the board list): nothing on the left
  useEffect(() => () => {
    onWidth(0, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  /** the name of the piece being written, as it is typed (set only when it changes: not a render per keystroke) */
  const [liveName, setLiveName] = useState<string | null>(null)
  const liveRef = useRef<string | null>(null)
  const nameFrom = (src: string) => {
    const n = pieceName(placedSource(src))
    if (n !== liveRef.current) { liveRef.current = n; setLiveName(n) }
  }
  useEffect(() => { liveRef.current = null; if (writing) nameFrom(writing.src); else setLiveName(null) }, [writing?.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const writingName = writing ? liveName ?? pieceName(placedSource(writing.src)) : null
  useEffect(() => { onWriting(writing ? writingName ?? 'code' : null) }, [writing, writingName, onWriting])

  /** the draft being written, as it is now (its code and caret in the editor, its last run) */
  const liveWriting = (): Writing | null => {
    const w = writingRef.current
    const ed = box.current?.editor
    return w && ed ? { ...w, src: ed.value, cursor: ed.view.state.selection.main.head } : w
  }
  // the rest of the app reaches the column here
  useEffect(() => {
    setColumnControl({
      write: (src, editing, run, cursor) => {
        if (!session.boardId) return
        setSay(null)
        setDiscarded(null)
        setClosed(false)
        const cur = liveWriting()
        // the same code for the same card is already being written: it stays as it is
        if (cur && cur.editing === editing && placedSource(cur.src) === placedSource(src) && placedSource(src)) return
        // code being written is never thrown away: it is kept, tucked, and the new draft opens
        if (cur) keepDraft(cur)
        // ⌘E with nothing to carry: the newest tucked draft opens again
        if (!placedSource(src) && !editing && !cur && tuckedRef.current.length) {
          const [t, ...rest] = tuckedRef.current
          setTucked(rest)
          if (t.editing) {
            const p = pieceOf(programOf(session.state, session.programMode)!, t.editing)
            if (p) setOpenName(p.piece.name)
          }
          flushSync(() => setWriting({ ...t, key: ++keyRef.current }))
          return
        }
        if (editing) {
          const p = pieceOf(programOf(session.state, session.programMode)!, editing)
          if (p) setOpenName(p.piece.name)
        }
        flushSync(() => setWriting({ key: ++keyRef.current, src, editing, run, cursor }))
      },
      writing: () => !!writingRef.current,
      held: () => tuckedRef.current.length > 0,
      tuck: () => {
        const w = liveWriting()
        if (!w) return false
        setWriting(null)
        keepDraft(w)
        return true
      },
      keep: (src, editing, run) => {
        if (!session.boardId) return
        keepDraft({ key: ++keyRef.current, src, editing, run })
      },
      end: () => {
        if (writingRef.current) setWriting(null)
        if (tuckedRef.current.length) setTucked([])
        setDiscarded(null)
      },
      show: (id) => {
        const p = programOf(session.state, session.programMode)
        const at = p ? pieceOf(p, id) : null
        if (!at) return
        setClosed(false)
        setOpenName(at.piece.name)
        setOlder(at.v === at.piece.v ? null : { name: at.piece.name, v: at.v })
      },
      editor: () => box.current?.editor ?? null
    })
    return () => setColumnControl(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, board])

  if (!shown || !board) return null

  const st = session.state
  const pieces = prog?.pieces ?? []
  // the piece open: the one asked for, else the one written in, else the newest run's, else the newest piece
  const lastName = prog?.last?.name ?? null
  const at = new Map(st.order.map((id, i) => [id, i]))
  const newest = pieces.slice().sort((a, b) => (at.get(b.id) ?? 0) - (at.get(a.id) ?? 0))[0]
  const editingPiece = writing?.editing && prog ? pieceOf(prog, writing.editing)?.piece ?? null : null
  const openNow = editingPiece?.name ?? (openName && pieces.some((p) => p.name === openName) ? openName : newest?.name ?? lastName)

  // closed: the same element, narrowed to the rail (one glide), its pieces' names standing
  if (closed && !writing) {
    return (
      <aside
        id="column" className={'column closed' + (slide.current ? ' slide' : '')} style={{ width }} aria-label="The program"
        onAnimationEnd={(e) => { if (e.target === e.currentTarget && slide.current) { slide.current = false; rerender() } }}
      >
        <nav id="rail" className="rail">
          <div className="rl">program</div>
          {pieces.map((p) => (
            <button key={p.name} type="button" className="rn" onClick={() => { setOpenName(p.name); setOlder(null); setClosed(false) }}>{p.name}</button>
          ))}
        </nav>
      </aside>
    )
  }

  /** the editor places its code: a small fix or a new version of the card it edits, else a new piece on the target */
  const place = (src: string, run: EditorRun | null, mode: PlaceMode) => {
    const w = writingRef.current
    if (!w || !session.boardId) return
    if (session.ephemeral || session.playing) return setSay('This demo board is not saved. Go back to your board to write.')
    const out = run ? { ...runOut(run), checks: run.checks, cut: run.cut } : null
    const old = w.editing ? session.state.nodes.get(w.editing) : undefined
    if (old && old.vis && old.src != null) {
      if (mode === 'fix') placeFix(session, src, old.id, out)
      else placeVersion(session, src, old.id, out)
    } else {
      const r = placeCode(session, src, validTarget(session.state, targetRef.current), out)
      onTarget(r.target)
    }
    setOpenName(pieceName(src))
    setOlder(null)
    setSay(null)
    setWriting(null)
  }
  /** Esc: writing ends. A new draft of one line goes back to the Pen as words (the one-key way back when a sentence
   *  read as code); anything else is kept, tucked */
  const leave = (src: string, run: Writing['run']) => {
    const w = writingRef.current
    setWriting(null)
    if (!w) return
    const code = placedSource(src)
    if (!w.editing && code && !code.includes('\n') && penWords(code)) return
    keepDraft({ ...w, src, run })
  }

  const editor = (w: Writing, ver?: number) => (
    <CodeBox
      key={w.key}
      session={session}
      doc={w.src}
      editing={w.editing}
      ver={ver}
      where={onLabel(st, w.editing && st.nodes.get(w.editing)?.parent ? st.nodes.get(w.editing)!.parent! : validTarget(st, target))}
      lastRun={w.run}
      cursor={w.cursor}
      onSrc={nameFrom}
      inColumn
      onPlace={place}
      onLeave={leave}
      onRan={(src, r) => {
        if (writingRef.current) writingRef.current = { ...writingRef.current, src, run: { src, r } }
        agents?.editorRan(src, r)
      }}
      onSay={setSay}
      handle={(h) => { box.current = h }}
    />
  )

  const section = (p: Piece) => {
    const isEditing = editingPiece?.name === p.name && writing
    const open = p.name === openNow
    const showV = older && older.name === p.name ? older.v : p.v
    const ver = p.versions[showV - 1]
    // the red pens still live on the version shown: underlined, each naming the card its check came from
    const vnode = st.nodes.get(ver.id)
    const reds = vnode ? [...liveReds(st, vnode).values()] : []
    const lines = p.versions[p.v - 1].src.split('\n').length
    const first = p.versions[p.v - 1].src.split('\n').find((l) => l.trim()) ?? ''
    const toggle = () => { setOpenName(open ? '' : p.name); setOlder(null) }
    return (
      <section key={p.name} className={'pc' + (open ? ' open' : '') + (isEditing ? ' editing' : '')} data-piece={p.name}>
        <div className="ph">
          <button type="button" className="nm" onClick={toggle}>{p.name}</button>
          <span className="vs">
            {p.versions.map((v, i) => (
              <button
                key={v.id} type="button" className={'v' + (i + 1 === showV ? ' on' : '') + (v.struck ? ' struck' : '')}
                onClick={() => { setOpenName(p.name); setOlder(i + 1 === p.v ? null : { name: p.name, v: i + 1 }) }}
              >v{i + 1}</button>
            ))}
          </span>
          {isEditing ? <span className="tag">editing</span> : (
            !writing && <button type="button" className="ed" onClick={() => {
              // never an editor in both places: the Pen's own editor open means this one stays shut (and says why)
              if (penEditorOpen()) return setSay(PEN_FIRST)
              setOlder(null)
              setSay(null)
              setWriting({ key: ++keyRef.current, src: p.versions[p.v - 1].src, editing: p.id, run: null })
            }}>edit</button>
          )}
          <button type="button" className="tg" aria-label={open ? 'fold' : 'open'} onClick={toggle}>{open ? '▾' : '▸'}</button>
        </div>
        {isEditing ? editor(writing!, p.v) : open ? (
          <>
            <Code src={ver.src} old={showV !== p.v} red={vnode ? redLines(st, vnode) : []} />
            {reds.map((r) => <div key={r.from} className="redn">{redNote(st, r)}</div>)}
            {showV !== p.v && <div className="note">v{showV} · v{p.v} is the newest</div>}
          </>
        ) : (
          <div className="fold"><code dangerouslySetInnerHTML={{ __html: hlLine(first) }} /> <i>· {lines} {lines === 1 ? 'line' : 'lines'}</i></div>
        )}
      </section>
    )
  }

  const last = prog?.last ?? null
  const grid = last && !last.err ? runGrid(last.out) : null
  // the program's top piece, when it calls others ("▶ play it" runs it); pieces the person sent left side by side,
  // calling none, have nothing to play
  const top = prog ? prog.pieces.find((p) => p.name === prog.name && p.calls.length > 0) ?? null : null
  const playing = !!(top && running?.has(top.id))
  return (
    <aside
      id="column" className={'column' + (writing ? ' writing' : '') + (slide.current ? ' slide' : '')} style={{ width }} aria-label="The program"
      onAnimationEnd={(e) => { if (e.target === e.currentTarget && slide.current) { slide.current = false; rerender() } }}
    >
      <div className="colin" style={{ width: writing ? half : COLUMN_W }}>
      <div className="hd">
        <span>program</span>
        <i>{prog?.name ?? ''}</i>
        {top && onPlay && (
          <button type="button" className="play" id="play" disabled={playing || !!writing} onClick={() => onPlay(top.id)}>
            {playing ? 'running…' : '▶ play it'}
          </button>
        )}
        {!writing && (
          <button type="button" className="toboard" id="toboard" title="Return the code to cards on the board (the column stays away on this board until you choose)" onClick={() => {
            // drafts tucked here are kept under the Pen (the column goes)
            if (tuckedRef.current.length) {
              penShelve(tuckedRef.current.map((t) => ({ src: t.src, editing: t.editing, run: t.run })))
              setTucked([])
            }
            setDiscarded(null)
            session.setProgramMode('board')
          }}>back to the board</button>
        )}
        <button type="button" className="close" aria-label="Close the program column" title="Close (the rail keeps the pieces' names)" onClick={() => setClosed(true)}>‹</button>
      </div>
      {pieces.map(section)}
      {writing && !editingPiece && (
        <section className="pc open editing new" data-piece="">
          <div className="ph"><span className="nm">{writingName ?? 'code'}</span><span className="tag">new · writing</span></div>
          {editor(writing)}
        </section>
      )}
      {!writing && tucked.map((t, i) => (
        <div className="tuckrow" key={t.key}>
          <button
            type="button" className="tucked" id={i === 0 ? 'ctucked' : undefined}
            onClick={() => {
              setTucked(tuckedRef.current.filter((x) => x !== t))
              setSay(null)
              setDiscarded(null)
              setWriting({ ...t, key: ++keyRef.current })
            }}
          >
            <b>{pieceName(placedSource(t.src))}</b>
            <span>{' · ' + placedSource(t.src).split('\n').length + ' lines · not placed'}</span>
            <span className="open">open ↑</span>
          </button>
          <button
            type="button" className="discard" id={i === 0 ? 'ctuckedDiscard' : undefined} aria-label={'Discard ' + pieceName(placedSource(t.src))}
            title="Discard this draft (it is not in the program)"
            onClick={() => { setTucked(tuckedRef.current.filter((x) => x !== t)); setSay(null); setDiscarded(t) }}
          >discard</button>
        </div>
      ))}
      {!writing && discarded && (
        <div className="say" id="cdiscarded">
          {'Discarded '}<b className="m">{pieceName(placedSource(discarded.src))}</b>{'. '}
          <button type="button" className="back" onClick={() => { setTucked([{ ...discarded, key: ++keyRef.current }, ...tuckedRef.current]); setDiscarded(null) }}>bring it back</button>
        </div>
      )}
      {say && <div className="say">{say}</div>}
      {last && !writing && (
        <div className="run" id="lastrun">
          <div className="lb">last run · {last.name} v{last.v}</div>
          {grid && <Grid rows={grid} />}
          <pre className={'out' + (last.err ? ' err' : '')}>{shownOut(last.out)}</pre>
        </div>
      )}
      </div>
    </aside>
  )
}
