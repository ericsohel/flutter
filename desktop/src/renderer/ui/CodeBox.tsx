/**
 * The code editor's box (Plan 3 Task 4a, sheet app/living/pen/pen-states.png rows 3-5): a slim bar (the piece's name,
 * its version when it edits a card, where it goes), the quiet CodeMirror editor (pen/editor.ts) and, on the right, the
 * run panel. The Pen hosts it at the bottom; Task 4b's program column can host the same box.
 *
 * Running (Task 1's Runner, through pen/runcode.ts) comes before placing:
 *  - ⌘↵ runs in place: the panel shows the output, or the error on its line (underlined in the editor) and nothing
 *    more: no fix, no hint (DISCOVERY.md rule 7);
 *  - Enter on an empty last line (or "Put … on the board ↵") runs it and, on a clean run, asks the host to place it;
 *    an error keeps the code here;
 *  - ⌘⇧↵ asks the host to place it anyway (with the last run's output, when that run was of this very code);
 *  - Esc leaves (the host tucks the code away).
 * The panel's checks come only from the learner's own example, counter and check cards (`checksFrom`), shown before a
 * run and then right or wrong. A version that runs but fails a check still places: it is a real attempt.
 *
 * Plan 3 Task 4b:
 *  - the piece that would make the board's code a program (the call rule, model/program.ts `programCall`) is flagged
 *    before it is placed: "play uses score and valid: placing it makes a program; its code moves to the left". On a
 *    board where the person sent the code back to the board, the rule is off: a small "make this a program" instead;
 *  - an edit of a card already on the board that runs clean asks once, when placed, whether it is a small fix (that
 *    version updates in place) or a new idea (a new version; the older one folds): sheet pen-states row 6. Enter (or
 *    Enter on an empty last line again) takes the new idea; ⌘⇧↵ (placing anyway) is always a new version;
 *  - the program column hosts the same box (`inColumn`: the run panel under the editor);
 *  - code that calls other pieces runs with their newest definitions (model/program.ts `withPieces`).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { EditorSelection } from '@codemirror/state'
import type { BoardSession } from '../model/session'
import { langOf } from '../../shared/derive'
import { createEditor, pieceName, placedSource, type CodeEditor } from '../pen/editor'
import { checksFrom, errorText, runEditor, type EditorRun } from '../pen/runcode'
import { shownOut } from '../model/runs'
import { andList, programCall, withPieces } from '../model/program'

/** how an edit of a card on the board lands: a new version (the older one folds) or a small fix in place */
export type PlaceMode = 'version' | 'fix'
/** the flag before placing the piece that makes a program: `play uses score and valid: placing it makes …` */
export const PROGRAM_FLAG = 'placing it makes a program; its code moves to the left'
export const programFlag = (c: { by: string; uses: string[] }): string =>
  (c.uses.length ? c.by + ' uses ' + andList(c.uses) + ': ' : '') + PROGRAM_FLAG

/** the Runner's card id for the editor's runs (one at a time: a new run stops the last) */
export const PEN_RUN = 'pen'
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const K = MAC ? '⌘' : 'Ctrl+'

export interface CodeBoxHandle {
  readonly editor: CodeEditor
}

interface Props {
  session: BoardSession
  /** the code it opens with */
  doc: string
  /** the code card it edits (a clean run places a new version of it), else null */
  editing: string | null
  /** where it goes: `on How do I score a guess?` */
  where: string
  /** the last run, kept while the box is tucked away */
  lastRun: { src: string; r: EditorRun } | null
  onPlace(src: string, run: EditorRun | null, mode: PlaceMode): void
  onLeave(src: string, run: { src: string; r: EditorRun } | null): void
  /** a run finished (the agents keep a failed one as context for Flutter) */
  onRan?(src: string, r: EditorRun): void
  /** a word for the Pen's line (the demo board is not saved, …) */
  onSay?(s: string): void
  handle?(h: CodeBoxHandle | null): void
  /** hosted in the program column (the run panel under the editor) */
  inColumn?: boolean
  /** the edited card's version number, when the host counts it (the column: its piece's versions) */
  ver?: number
  /** the code changed (the column names the piece being written) */
  onSrc?(src: string): void
  /** where the caret starts (a draft handed over from the Pen keeps its place); default: the end */
  cursor?: number
}

const tag = (k: string) => (k === 'counter' ? 'your counter' : k === 'check' ? 'your check' : 'your example')

export function CodeBox({ session, doc, editing, where, lastRun, onPlace, onLeave, onRan, onSay, handle, inColumn, ver, cursor, onSrc }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const ed = useRef<CodeEditor | null>(null)
  const [src, setSrc] = useState(doc)
  const [run, setRun] = useState<{ src: string; r: EditorRun } | null>(lastRun)
  const [busy, setBusy] = useState(false)
  /** a clean edit asked to be placed: "a small fix or a new idea?" (the code it asks about) */
  const [asking, setAsking] = useState<string | null>(null)
  const askingRef = useRef(asking)
  askingRef.current = asking
  const busyRef = useRef(false)
  const runRef = useRef(run)
  runRef.current = run
  const props = useRef({ onPlace, onLeave, onRan, onSay, onSrc })
  props.current = { onPlace, onLeave, onRan, onSay, onSrc }

  const go = async (then: 'none' | 'place' | 'anyway') => {
    const e = ed.current
    if (!e || busyRef.current) return
    const code = placedSource(e.value)
    if (!code.trim()) return
    const last = runRef.current && runRef.current.src === code ? runRef.current.r : null
    if (then === 'anyway') return props.current.onPlace(code, last, 'version')
    // asked already: Enter (on an empty last line, or the button) takes the new idea
    if (then === 'place' && askingRef.current === code && last && !last.err) return props.current.onPlace(code, last, 'version')
    const board = session.boardId
    if (!board || session.ephemeral || session.playing) return props.current.onSay?.('This demo board is not saved. Go back to your board to write.')
    let r = then === 'place' ? last : null
    if (!r) {
      busyRef.current = true
      setBusy(true)
      try {
        // the pieces it calls run with it (their newest definitions first); the error's line is the code's own
        const full = withPieces(session.state, code, editing)
        r = await runEditor(window.flutter, PEN_RUN, full.src, langOf(code), board, checksFrom(code, session.state))
        if (full.offset && r.line != null) {
          const line = r.line - full.offset
          if (line > 0) r = { ...r, line }
          else { r = { ...r }; delete r.line }
        }
      } finally {
        busyRef.current = false
        setBusy(false)
      }
      // stopped (the board changed, the box closed) or another board by now: nothing to show
      if (r.cancelled || session.boardId !== board || ed.current !== e) return
      setRun({ src: code, r })
      props.current.onRan?.(code, r)
    }
    // the error's line is underlined (again, when only blank lines changed since the run)
    e.markError(r.err ? r.line ?? null : null)
    if (then === 'place' && !r.err) {
      // an edit of a card on the board: ask once, a small fix or a new idea?
      const ed = editing ? session.state.nodes.get(editing) : undefined
      if (ed && ed.vis && ed.src != null) setAsking(code)
      else props.current.onPlace(code, r, 'version')
    }
  }
  const goRef = useRef(go)
  goRef.current = go

  useLayoutEffect(() => {
    const e = createEditor(host.current!, doc, {
      onRun: () => void goRef.current('none'),
      onPlace: () => void goRef.current('place'),
      onPlaceAnyway: () => void goRef.current('anyway'),
      onLeave: () => props.current.onLeave(placedSource(e.value) ? e.value : '', runRef.current),
      onChange: (s) => { setSrc(s); props.current.onSrc?.(s) }
    })
    ed.current = e
    if (cursor != null) e.view.dispatch({ selection: EditorSelection.cursor(Math.min(cursor, e.view.state.doc.length)) })
    // a tucked-away error is underlined again when the box opens on the same code
    if (lastRun && lastRun.src === placedSource(doc) && lastRun.r.err && lastRun.r.line) e.markError(lastRun.r.line)
    e.focus()
    handle?.({ editor: e })
    return () => {
      handle?.(null)
      ed.current = null
      e.destroy()
    }
    // the box is mounted once per opening: the host remounts it (a key) for another draft
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // a run still going when the box closes (placed, tucked, another board) is stopped
  useEffect(() => () => { if (busyRef.current && session.boardId) window.flutter.cancelRun(session.boardId, PEN_RUN) }, [session])

  const code = placedSource(src)
  const name = pieceName(code)
  const ed0 = editing ? session.state.nodes.get(editing) : undefined
  const v = ed0 ? ver ?? (ed0.versions?.length ?? 0) + 1 : 0
  const fresh = run && run.src === code ? run.r : null
  const stale = run && !fresh ? run.r : null
  const checks = fresh ? fresh.checks : checksFrom(code, session.state)
  const ask = asking != null && asking === code && fresh && !fresh.err && !busy
  // the piece that makes a program: said before it is placed
  const call = !busy && code.trim() ? programCall(session.state, { src: code, editing }, session.programMode) : null
  // the person sent this board's code back to the board: the rule stays off, and a small way back to a program
  const offer = !busy && session.programMode === 'board' && !inColumn && !session.ephemeral

  let state: React.ReactNode
  if (busy) state = <div className="st">running…</div>
  else if (!run) state = <div className="st">not run yet · {K}↵ runs it</div>
  else {
    const r = run.r
    state = (
      <div className={stale ? 'stale' : ''}>
        {stale && <div className="st">edited since this run · {K}↵ runs it again</div>}
        {r.out && <pre className="out">{shownOut(r.out)}</pre>}
        {r.err ? (
          <>
            <div className="err" id="runerr">{errorText(r)}</div>
            {!stale && <div className="st">fix it here; {ed0 ? 'the board keeps v' + v + ' until this runs' : 'it goes on the board once it runs'}</div>}
          </>
        ) : (!r.out && <pre className="out">(no output)</pre>)}
      </div>
    )
  }

  return (
    <div className={'codebox' + (inColumn ? ' incol' : '')}>
      <div className="bar">
        editor <b className="piece">{name}</b>{ed0 && <i className="ver">{ask ? 'v' + v + ' → ?' : 'v' + (v + 1)}</i>}
        <span className="on">{where}</span>
      </div>
      <div className="cm-host" ref={host} />
      <div className="side" id="runp">
        <div className="lb">run</div>
        {state}
        {checks.length > 0 && (
          <div className="checks">
            {!fresh && <div className="lb">checks from your cards</div>}
            {checks.map((c, i) => {
              const res = fresh ? fresh.checks[i] : undefined
              // a check that is not valid in the code's language: said quietly, never red, never against the code
              if (res?.skipped) return (
                <div key={i} className="chk skip">· {c.call} → {c.want}<span className="from">couldn't read this check</span></div>
              )
              return (
                <div key={i} className={'chk' + (res ? (res.ok ? ' ok' : ' no') : '')}>
                  {res ? (res.ok ? '✓ ' : '✗ ') : '· '}{c.call} → {res && !res.ok ? res.got : c.want}
                  <span className="from">{res && !res.ok ? tag(c.kind) + ' says ' + c.want : tag(c.kind)}</span>
                </div>
              )
            })}
          </div>
        )}
        {call && (
          <div className="flag" id="flag">
            {call.uses.length > 0 && <><code>{call.by}</code> uses {call.uses.map((u, i) => <span key={u}>{i ? (i === call.uses.length - 1 ? ' and ' : ', ') : ''}<code>{u}</code></span>)}: </>}
            {PROGRAM_FLAG}
          </div>
        )}
        {offer && (
          <button type="button" className="mkprog" id="mkprog" onMouseDown={(e) => e.preventDefault()} onClick={() => session.setProgramMode('left')}>
            make this a program
          </button>
        )}
        {ask ? (
          <div className="choice" id="choice">
            <button type="button" className="put sm" id="fix" onMouseDown={(e) => e.preventDefault()} onClick={() => props.current.onPlace(code, fresh!, 'fix')}>
              Small fix · update v{v}
            </button>
            <button type="button" className="put sm alt" id="newv" onMouseDown={(e) => e.preventDefault()} onClick={() => props.current.onPlace(code, fresh!, 'version')}>
              New idea · v{v + 1} ↵
            </button>
          </div>
        ) : fresh && !fresh.err && !busy && (
          <button type="button" className="put" onMouseDown={(e) => e.preventDefault()} onClick={() => void go('place')}>
            {ed0 ? 'Put v' + (v + 1) + ' on the board ↵' : 'Put ' + name + ' on the board ↵'}
          </button>
        )}
        {fresh?.err && !busy && <div className="keys">{K}⇧↵ places it anyway</div>}
      </div>
    </div>
  )
}
