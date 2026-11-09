/**
 * The Pen: where the learner writes (ported from the prototype's Pen). Each line becomes a card on the target
 * question, of the kind the line reads as (`sniff`), tidied but never changed in meaning (`place`).
 *  - one line when empty; grows with the text to at most 180 px; never stays tall when emptied;
 *  - the kind chip shows the kind and cycles on click; `on "…"` names the target;
 *  - Enter places, Shift+Enter breaks the line; in code (an attempt) Enter breaks the line (indenting after a colon),
 *    Enter on an empty last line or ⌘/Ctrl+Enter places; Tab inserts 4 spaces;
 *  - Undo / Redo come from the app menu (⌘Z / ⇧⌘Z or a click; main sends `edit:undo` / `edit:redo`) and take one
 *    path: the Pen's own text undo when the Pen has focus and text (any other text field: its own), else a board
 *    step; Redo right after a text undo redoes the text, even when that undo emptied the Pen. Off macOS, Chromium may handle Ctrl+Z in a text field before the menu sees it, so a keydown handler takes
 *    Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y itself (by key code, any layout) and the menu's echo just after is ignored.
 * `typeInto` types a line into the mounted Pen for the replay player.
 */
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import type { BoardState } from '../../shared/types'
import type { BoardSession } from '../model/session'
import type { Agents } from '../agents/agents'
import { place } from '../pen/place'
import { KINDS, sniff, type PenKind } from '../pen/sniff'
import { typeText } from '../pen/type'
import { onLabel, plain, trim } from '../pen/label'

export { onLabel }

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const MAX_H = 180
/** off macOS: the menu's accelerator echo of a Ctrl+Z the keydown handler already took */
const ECHO_MS = 300


/** the Pen's target, when it can still take writing: the problem or an open, shown question */
export function validTarget(st: BoardState, target: string): string {
  let id: string | undefined = target
  for (let i = 0; id && i < 64; i++) {
    const n = st.nodes.get(id)
    if (n && (n.type === 'P' || (n.type === 'q' && n.open && n.vis))) return id
    id = n?.parent
  }
  return 'P'
}


interface PenControl {
  type(text: string, kind: string, signal?: AbortSignal, sleep?: (ms: number, signal?: AbortSignal) => Promise<void>): Promise<void>
  clear(): void
}
let control: PenControl | null = null

/** type `text` into the Pen as `kind` (the replay's timing); rejects with an AbortError when `signal` aborts */
export function typeInto(
  text: string, kind: string, signal?: AbortSignal, sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
): Promise<void> {
  if (!control) return Promise.reject(new Error('The Pen is not mounted'))
  return control.type(text, kind, signal, sleep)
}
/** empty the Pen (after a replayed line is placed) */
export function clearPen(): void {
  control?.clear()
}

interface Props {
  session: BoardSession
  /** a board is open (writing before that would have nowhere to go) */
  ready: boolean
  target: string
  onTarget(id: string): void
  /** the agents: told the line as typed (the Scribe reads it), and whether Claude is there to read it */
  agents?: Agents | null
  /** Flutter's dock: his note line, just above the Pen and as wide (Plan 3 Task 0) */
  dock?: React.ReactNode
}

export function Pen({ session, ready, target, onTarget, agents, dock }: Props) {
  const ta = useRef<HTMLTextAreaElement>(null)
  const kindManual = useRef<PenKind | null>(null)
  const inserting = useRef(false)
  /** the Pen's last text edit was undone: Redo brings it back even when the undo emptied the Pen */
  const textRedo = useRef(false)
  const [, rerender] = useReducer((x: number) => x + 1, 0)
  const [flash, setFlash] = useState<string | null>(null)
  const [lastPlace, setLastPlace] = useState<{ id: string; from: string } | null>(null)
  const targetRef = useRef(target)
  targetRef.current = target


  const st = session.state
  const hasP = st.nodes.has('P')
  const value = ta.current?.value ?? ''
  const kindNow = (): PenKind => kindManual.current ?? sniff(ta.current?.value ?? '', session.state.nodes.has('P'))
  const k = kindNow()

  /** size the Pen to its text: one line when empty, at most 180 px */
  const sync = useCallback(() => {
    const el = ta.current
    if (!el) return
    el.style.height = '22px'
    el.style.height = el.value ? Math.min(MAX_H, el.scrollHeight) + 'px' : ''
    rerender()
  }, [])
  useLayoutEffect(() => { sync() }, [sync])

  /** the board the Pen's state belongs to: another board (opened, new, the demo or none) starts the Pen afresh */
  const penBoard = useRef(session.boardId)
  const reset = useCallback(() => {
    const el = ta.current
    kindManual.current = null
    textRedo.current = false
    setFlash(null)
    setLastPlace(null)
    if (!el) return
    el.value = ''
    sync()
  }, [sync])
  // the board changes: chip, label and hint follow; on another board the draft, a chosen kind, the hint and the
  // last place are left behind (this runs in the change's microtask, before a replay types its first line)
  useEffect(() => session.onChange(() => {
    if (session.boardId !== penBoard.current) {
      penBoard.current = session.boardId
      reset()
      if (session.boardId) ta.current?.focus()
    }
    rerender()
  }), [session, reset])
  // a board opens: the Pen is shown, empty, with the caret in it
  useEffect(() => {
    const el = ta.current
    if (!ready || !el) return
    reset()
    el.focus()
  }, [ready, reset])

  /** insert at the caret as typing would (so the textarea's own undo has it) */
  const insert = (s: string) => {
    const el = ta.current!
    inserting.current = true
    try {
      if (!document.execCommand('insertText', false, s)) el.setRangeText(s, el.selectionStart, el.selectionEnd, 'end')
    } finally {
      inserting.current = false
    }
    sync()
  }

  const commit = () => {
    const el = ta.current
    if (!el || !session.boardId) return
    if (session.ephemeral || session.playing) return setFlash('This demo board is not saved. Go back to your board to write.')
    const v = el.value.replace(/\s+$/, '')
    if (!v.trim()) return
    const kind = kindNow()
    el.value = ''
    kindManual.current = null
    textRedo.current = false
    setFlash(null)
    sync()
    agents?.sent(v)
    const r = place(session, v, kind, validTarget(session.state, targetRef.current), Date.now(), { scribe: !!agents?.status.online })
    onTarget(r.target)
    setLastPlace(r.movedFrom && r.id ? { id: r.id, from: r.movedFrom } : null)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return
    const el = e.currentTarget
    if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault()
      insert('    ')
      return
    }
    if (e.key !== 'Enter') return
    const code = kindNow() === 'attempt'
    if (code && !(e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      const s = el.selectionStart
      const before = el.value.slice(0, s)
      const line = before.split('\n').pop() ?? ''
      if (!line.trim() && before.endsWith('\n')) return commit()
      const ind = (line.match(/^\s*/) ?? [''])[0] + (/:\s*$/.test(line) ? '    ' : '')
      insert('\n' + ind)
      return
    }
    if (e.shiftKey && !code) return // a new line
    e.preventDefault()
    commit()
  }

  const onInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const t = (e.nativeEvent as InputEvent).inputType
    if (t !== 'historyUndo' && t !== 'historyRedo') textRedo.current = false
    if (!inserting.current) kindManual.current = null
    setLastPlace(null)
    setFlash(null)
    sync()
  }

  const cycle = () => {
    kindManual.current = KINDS[(KINDS.indexOf(kindNow()) + 1) % KINDS.length]
    sync()
  }

  // Undo / Redo: the Pen's text when it has focus and text, any other text field its own, else the board's steps
  useEffect(() => {
    const route = (cmd: 'undo' | 'redo') => {
      const el = ta.current
      const a = document.activeElement
      const field = a instanceof HTMLElement && (a.isContentEditable || a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement)
      if ((a === el && (el?.value || (cmd === 'redo' && textRedo.current))) || (field && a !== el)) {
        document.execCommand(cmd)
        if (a === el) textRedo.current = cmd === 'undo' || (textRedo.current && document.queryCommandEnabled('redo'))
        return
      }
      if (session.playing) return // the replay is still writing
      setLastPlace(null)
      if (cmd === 'redo') {
        if (!session.canRedo) return setFlash('Nothing to redo.')
        session.redo()
        setFlash('Redone.')
      } else {
        if (!session.canUndo) return setFlash('Nothing to undo.')
        session.undo()
        setFlash('Undone. ' + (MAC ? '⇧⌘Z' : 'Ctrl+Shift+Z') + ' brings it back.')
      }
    }
    let keyAt = -Infinity
    const offMenu = window.flutter.onEdit((cmd) => {
      if (performance.now() - keyAt < ECHO_MS) return // the keydown below already did it
      route(cmd)
    })
    const onKey = (e: KeyboardEvent) => {
      if (MAC || e.altKey || e.metaKey || !e.ctrlKey) return
      const cmd = e.code === 'KeyZ' ? (e.shiftKey ? 'redo' : 'undo') : e.code === 'KeyY' && !e.shiftKey ? 'redo' : null
      if (!cmd) return
      e.preventDefault()
      keyAt = performance.now()
      route(cmd)
    }
    if (!MAC) addEventListener('keydown', onKey)
    return () => {
      offMenu()
      if (!MAC) removeEventListener('keydown', onKey)
    }
  }, [session])

  // the replay player types through the Pen
  useEffect(() => {
    control = {
      type: async (text, kind, signal, sleep) => {
        const el = ta.current
        if (!el) throw new Error('The Pen is not mounted')
        kindManual.current = (KINDS as readonly string[]).includes(kind) || kind === 'answer' ? (kind as PenKind) : null
        el.value = ''
        setLastPlace(null)
        sync()
        await typeText(text, (v) => { el.value = v; sync() }, { signal, ...(sleep ? { sleep } : {}) })
      },
      clear: () => {
        const el = ta.current
        if (!el) return
        el.value = ''
        kindManual.current = null
        sync()
      }
    }
    return () => { control = null }
  }, [sync])

  const putBack = () => {
    if (!lastPlace) return
    session.beginStep()
    session.apply({ t: Date.now(), op: 'move', id: lastPlace.id, to: lastPlace.from })
    setLastPlace(null)
  }

  const moved = lastPlace && !value ? st.nodes.get(lastPlace.id) : undefined
  const movedTo = moved?.parent ? st.nodes.get(moved.parent) : undefined
  let hint: React.ReactNode
  if (flash) hint = flash
  else if (moved && movedTo)
    hint = (
      <>
        {'Placed on “' + trim(movedTo.type === 'P' ? 'the problem' : plain(movedTo.text), 34) + '” because it shares words with that question. '}
        <button type="button" onClick={putBack}>put it back</button>
      </>
    )
  else if (!hasP) hint = 'Write what you want to understand or solve, then press Enter.'
  else if (k === 'attempt' && value) hint = 'Code: Enter for a new line, ' + (MAC ? '⌘' : 'Ctrl') + '+Enter to place it.'
  else
    hint = 'Enter places it. End with ? to open a question, start with “draw” for a diagram, “claim:” to close a question. ' +
      (MAC ? '⌘Z' : 'Ctrl+Z') + ' undoes a step.'

  return (
    <div className="penwrap" data-ready={ready ? '1' : '0'} hidden={!ready}>
      {dock}
      <div className="pen">
        <textarea
          id="pen"
          ref={ta}
          rows={1}
          dir="auto"
          autoFocus
          spellCheck
          className={k === 'attempt' ? 'code' : ''}
          placeholder="Write a question, an example, an attempt…"
          aria-label="The Pen"
          onKeyDown={onKeyDown}
          onInput={onInput}
        />
        <div className="meta">
          <button id="kind" type="button" title="Change the kind" onMouseDown={(e) => e.preventDefault()} onClick={cycle}>
            {value ? k : hasP ? 'idea' : 'problem'}
          </button>
          <span id="on">{onLabel(st, validTarget(st, target))}</span>
        </div>
      </div>
      <div className="hint" id="hint">{hint}</div>
    </div>
  )
}
