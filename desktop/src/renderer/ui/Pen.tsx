/**
 * The Pen: where the learner writes (ported from the prototype's Pen). Each line becomes a card on the target
 * question, of the kind the line reads as (`sniff`), tidied but never changed in meaning (`place`).
 *  - an empty box (Plan 3 Task 4a): one line when empty; grows with the text to at most 180 px; never stays tall when
 *    emptied. No kind chip, no `on "…"` label, no hint line: one slim line under the words says what the line lands
 *    as and where ("lands as ◇ example under How do I score a guess? · Enter ↵", sheet app/living/pen/words-states.png);
 *    it also carries the Pen's short words (Undone., put it back). "draw …" opens a side panel that sketches from the
 *    learner's words (the board's own figure when they ask for nothing but data, render/figof.ts `placedFig`: what
 *    the card will carry when placed; anything more is drawn by Claude once placed);
 *  - Enter places, Shift+Enter breaks the line, Tab inserts 4 spaces; ⌘/ asks Flutter for a hint;
 *  - code goes to the editor (ui/CodeBox.tsx): the Pen grows into it when a line reads as code (`looksLikeCode`) or
 *    on ⌘E, and code is placed only after a clean run (⌘⇧↵ places it anyway); Esc tucks it away under the Pen (one
 *    line: open it again with a click or ⌘E), except one line of new code, which Esc gives back to the Pen as words
 *    (and words it stays). A code card's `edit` opens it in the editor: a clean run places a new version, and the
 *    earlier ones fold behind it. A draft another one replaces is kept on a shelf under the Pen, never thrown away;
 *  - Undo / Redo come from the app menu (⌘Z / ⇧⌘Z or a click; main sends `edit:undo` / `edit:redo`) and take one
 *    path: the Pen's own text undo when the Pen has focus and text (any other text field: its own), else a board
 *    step; Redo right after a text undo redoes the text, even when that undo emptied the Pen. Off macOS, Chromium may handle Ctrl+Z in a text field before the menu sees it, so a keydown handler takes
 *    Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y itself (by key code, any layout) and the menu's echo just after is ignored.
 * `typeInto` types a line into the mounted Pen for the replay player.
 *
 * Once the board's code is a program (Plan 3 Task 4b) the Pen never opens its editor: code typed here, ⌘E, a tucked
 * draft and a card's `edit` hand off to the program column (`onHandOff`), which widens to half the screen while it is
 * written; the slim line says where it went; ⌘E while the column is writing tucks the code away there. Never an
 * editor in both places. The replay's `clearPen` ends the column's writing too (nothing of a played line stays open).
 */
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { BoardState } from '../../shared/types'
import type { BoardSession } from '../model/session'
import type { Agents } from '../agents/agents'
import { place, placeCode, placeFix, placeVersion } from '../pen/place'
import { programOf } from '../model/program'
import { columnEditor, columnEnd, columnKeep, columnTuck, setPenEditorOpen, setPenShelve } from './columnControl'
import { KINDS, looksLikeCode, wordsKind, type PenKind } from '../pen/sniff'
import { typeText } from '../pen/type'
import { landsAs, onLabel, plain, trim, type Part } from '../pen/label'
import { diagramDesc, placedFig } from '../render/figof'
import { figHTML } from '../render/rich'
import { pieceName, placedSource } from '../pen/editor'
import { runOut, type EditorRun } from '../pen/runcode'
import { CodeBox, PEN_RUN, type CodeBoxHandle, type PlaceMode } from './CodeBox'
import { keepDrafts, keptDrafts, liveDrafts, type BoardDrafts } from './drafts'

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
  edit(id: string): void
  words(text: string): boolean
  tuck(): boolean
  holds(): { words: boolean; tucked: boolean; typing: boolean }
  say(text: string): void
  blur(): void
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
/** open code card `id` in the editor (its `edit`): a clean run places a new version */
export function editCode(id: string): void {
  control?.edit(id)
}
/** a line the editor gives back (Esc on one line): it goes into the Pen as words, and stays words while it is there;
 *  false when the Pen cannot take it (it holds words of its own) */
export function penWords(text: string): boolean {
  return control?.words(text) ?? false
}
/** Esc with the Pen's editor open but not focused: it tucks away, as ⌘E does (kept); false when it is not open */
export function penTuck(): boolean {
  return control?.tuck() ?? false
}
/** what the Pen holds that is not placed: words, and code (tucked under it or kept on its shelf); `typing`: the caret
 *  is in the Pen and it holds words */
export function penHolds(): { words: boolean; tucked: boolean; typing: boolean } {
  return control?.holds() ?? { words: false, tucked: false, typing: false }
}
/** the caret leaves the Pen (its words stay) */
export function penBlur(): void {
  control?.blur()
}
/** a short word on the Pen's slim line */
export function penSay(text: string): void {
  control?.say(text)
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
  /** the editor opened on a code card (its id), or closed (null): the camera frames that card clear of the editor */
  onEditing?(id: string | null): void
  /** the board's code is a program: code goes to the column (its source, the card it edits, its last run) */
  onHandOff?(src: string, editing: string | null, run: { src: string; r: EditorRun } | null, cursor?: number): void
  /** the piece being written in the program column, if any (the slim line says so) */
  writingLeft?: string | null
  /** the program column's width: the Pen is centred in the room to its right */
  colW?: number
}

/** the editor's draft: its code, the card it edits, and its last run; `open` while the editor shows */
interface Draft { src: string; editing: string | null; run: { src: string; r: EditorRun } | null; open: boolean; key: number }
const NO_DRAFT: Draft = { src: '', editing: null, run: null, open: false, key: 0 }

const partsHTML = (ps: Part[]) => ps.map((p, i) => <span key={i} className={p.c ?? undefined}>{p.t}</span>)

/** why the Pen cannot write now: the demo is never stored; a recording opened as a board is still playing */
const notNow = (s: BoardSession): string =>
  s.ephemeral ? 'This demo board is not saved. Go back to your board to write.' : 'The recording is still playing. Write once it ends.'

export function Pen({ session, ready, target, onTarget, agents, dock, onEditing, onHandOff, writingLeft, colW = 0 }: Props) {
  const ta = useRef<HTMLTextAreaElement>(null)
  /** a kind set by the replay (typeInto), never by the person: the line is read afresh as they type */
  const kindManual = useRef<PenKind | null>(null)
  const inserting = useRef(false)
  /** the Pen's last text edit was undone: Redo brings it back even when the undo emptied the Pen */
  const textRedo = useRef(false)
  const [, rerender] = useReducer((x: number) => x + 1, 0)
  const [flash, setFlash] = useState<string | null>(null)
  const [lastPlace, setLastPlace] = useState<{ id: string; from: string } | null>(null)
  const [draft, setDraftState] = useState<Draft>(NO_DRAFT)
  const draftRef = useRef(draft)
  const setDraft = (d: Draft) => { draftRef.current = d; setDraftState(d) }
  /** other drafts kept unplaced (another draft opened over them), newest first: typed code is never thrown away */
  const [shelf, setShelfState] = useState<Draft[]>([])
  const shelfRef = useRef(shelf)
  const setShelf = (l: Draft[]) => { shelfRef.current = l; setShelfState(l) }
  /** the Pen's text came back from the editor as words (Esc on one line): it stays words while it is there */
  const asWords = useRef(false)
  const box = useRef<CodeBoxHandle | null>(null)
  const targetRef = useRef(target)
  targetRef.current = target

  const st = session.state
  const hasP = st.nodes.has('P')
  const value = ta.current?.value ?? ''
  const kindNow = (): PenKind => kindManual.current ?? wordsKind(ta.current?.value ?? '', session.state.nodes.has('P'))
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

  const handOff = useRef(onHandOff)
  handOff.current = onHandOff
  /** the Pen is placing its editor's code (the program that placing makes is not a reason to hand it off) */
  const placing = useRef(false)
  // the column opens no editor while this one is open
  useEffect(() => { setPenEditorOpen(draft.open) }, [draft])
  useEffect(() => () => setPenEditorOpen(false), [])
  // the column's tucked drafts come here when its code goes back to the board ("back to the board"): kept, tucked
  useEffect(() => {
    const fn = (l: Array<Pick<Draft, 'src' | 'editing' | 'run'>>) => {
      if (!l.length) return
      setShelf([...l.map((t) => ({ ...t, open: false, key: -++keyN.current })), ...shelfRef.current])
    }
    setPenShelve(fn)
    return () => setPenShelve(null)
  }, [])
  /** the editor opens (`src`: its code; `editing`: the card it edits), in one widening of the Pen; on a board whose
   *  code is a program it opens in the column instead (the Pen keeps nothing: never an editor in both places) */
  const openEditor = (src: string, editing: string | null = null, run: Draft['run'] = null, sync_ = false) => {
    // the draft there now, with the code in its editor (when open)
    const cur = draftRef.current.open ? { ...draftRef.current, src: box.current?.editor.value ?? draftRef.current.src } : draftRef.current
    const same = cur.editing === editing && placedSource(cur.src) === placedSource(src)
    if (handOff.current && programOf(session.state, session.programMode)) {
      if (cur.open || cur.src) {
        // the draft goes with the hand-off when it is the one asked for; any other code is kept in the column
        if (!same && placedSource(cur.src)) columnKeep(cur.src, cur.editing, cur.run)
        setDraft({ ...NO_DRAFT, key: draftRef.current.key + 1 })
      }
      handOff.current(src, editing, run)
      return
    }
    // code already here, unplaced, is never thrown away: it is kept on the shelf, tucked
    if (!same && placedSource(cur.src)) {
      const k = (d: Draft) => d.editing + '\0' + placedSource(d.src)
      setShelf([{ ...cur, open: false }, ...shelfRef.current.filter((x) => k(x) !== k(cur))])
    }
    const d = { src, editing, run, open: true, key: draftRef.current.key + 1 }
    if (sync_) flushSync(() => setDraft(d))
    else setDraft(d)
  }
  /** the editor closes: tucked away with its draft (`keep`), or emptied */
  const closeEditor = (keep: Draft | null) => {
    setDraft(keep && placedSource(keep.src) ? { ...keep, open: false } : { ...NO_DRAFT, key: draftRef.current.key + 1 })
    refocus.current = true
  }
  // the editor opened on a card (or closed): once the grown Pen is measured (the dock's ResizeObserver, before the
  // next frame), the camera frames that card clear above it
  const editingRef = useRef(onEditing)
  editingRef.current = onEditing
  const framedFor = useRef<string | null>(null)
  useEffect(() => {
    const id = draft.open ? draft.editing : null
    if (id === framedFor.current) return
    let h = requestAnimationFrame(() => {
      h = requestAnimationFrame(() => {
        framedFor.current = id
        editingRef.current?.(id)
      })
    })
    return () => cancelAnimationFrame(h)
  }, [draft])
  // the editor closed: the caret goes back to the words (once the text box is shown again)
  const refocus = useRef(false)
  useLayoutEffect(() => {
    if (!draft.open && refocus.current) {
      refocus.current = false
      ta.current?.focus()
    }
  }, [draft])

  /** the board the Pen's state belongs to (null: none, or the demo, which keeps nothing): when another board opens,
   *  what the Pen holds unplaced (its words, tucked code) is kept with this one (ui/drafts.ts), and the other's come
   *  back, tucked */
  const penBoard = useRef<string | null>(null)
  const keyN = useRef(0)
  /** what the Pen holds unplaced now: its words, and its code (the slot's draft first, then the shelf) */
  const held = (): Partial<BoardDrafts> => {
    const d = draftRef.current
    const src = d.open ? box.current?.editor.value ?? d.src : d.src
    const pen = [...(placedSource(src) ? [{ src, editing: d.editing, run: d.run }] : []), ...shelfRef.current.map((t) => ({ src: t.src, editing: t.editing, run: t.run }))]
    return { words: ta.current?.value ?? '', pen }
  }
  useEffect(() => liveDrafts('pen', () => (penBoard.current ? { board: penBoard.current, drafts: held() } : null)))
  /** a discarded draft, until the next thing the person does: the slim line can bring it back */
  const [discarded, setDiscarded] = useState<Draft | null>(null)
  const reset = useCallback(() => {
    const el = ta.current
    kindManual.current = null
    textRedo.current = false
    asWords.current = false
    setFlash(null)
    setLastPlace(null)
    setDiscarded(null)
    if (shelfRef.current.length) setShelf([])
    if (draftRef.current !== NO_DRAFT && (draftRef.current.src || draftRef.current.open)) {
      draftRef.current = { ...NO_DRAFT, key: draftRef.current.key + 1 }
      setDraftState(draftRef.current)
    }
    if (!el) return
    el.value = ''
    sync()
  }, [sync])
  /** the Pen follows the session's board: its own drafts kept with the board it leaves, the next one's back */
  const follow = () => {
    if (penBoard.current) keepDrafts(penBoard.current, held())
    reset()
    penBoard.current = session.boardId && !session.ephemeral ? session.boardId : null
    if (!penBoard.current) return
    const k = keptDrafts(penBoard.current)
    const el = ta.current
    if (el && k.words) {
      el.value = k.words
      // words they were: a sentence that reads as code stays words
      asWords.current = looksLikeCode(k.words)
      sync()
    }
    const [slot, ...rest] = k.pen
    if (slot) setDraft({ ...slot, open: false, key: draftRef.current.key + 1 })
    if (rest.length) setShelf(rest.map((t) => ({ ...t, open: false, key: -++keyN.current })))
  }
  const followRef = useRef(follow)
  followRef.current = follow
  const boardSeen = useRef<string | null>(null)
  // the board changes: the slim line follows; on another board the draft (words and code), the replay's kind, the
  // Pen's words and the last place are left behind (this runs in the change's microtask, before a replay types its
  // first line)
  useEffect(() => session.onChange(() => {
    if (session.boardId !== boardSeen.current) {
      boardSeen.current = session.boardId
      followRef.current()
      if (session.boardId) ta.current?.focus()
    } else if (draftRef.current.open && !placing.current && handOff.current && programOf(session.state, session.programMode)) {
      // the board's code became a program while this editor was open (an undo or a redo, an agent's step): its draft
      // goes to the column at once, the same code with the caret where it was. Never an editor in both places
      const d = draftRef.current
      const ed = box.current?.editor
      const src = ed?.value ?? d.src
      const cursor = ed ? ed.view.state.selection.main.head : undefined
      const hand = handOff.current
      queueMicrotask(() => {
        if (!draftRef.current.open || draftRef.current.key !== d.key) return
        setDraft({ ...NO_DRAFT, key: draftRef.current.key + 1 })
        hand(src, d.editing, d.run, cursor)
      })
    }
    rerender()
  }), [session, reset])
  // a board opens: the Pen is shown, with the caret in it (holding what was kept with the board, if anything; sized
  // now that it shows: words put back while it was hidden measured nothing)
  useLayoutEffect(() => {
    const el = ta.current
    if (!ready || !el) return
    if (session.boardId !== boardSeen.current) {
      boardSeen.current = session.boardId
      followRef.current()
    }
    sync()
    el.focus()
  }, [ready, session, sync])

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
    if (session.ephemeral || session.playing) return setFlash(notNow(session))
    const v = el.value.replace(/\s+$/, '')
    if (!v.trim()) return
    const kind = kindNow()
    el.value = ''
    asWords.current = false
    kindManual.current = null
    textRedo.current = false
    setFlash(null)
    sync()
    agents?.sent(v)
    const r = place(session, v, kind, validTarget(session.state, targetRef.current), Date.now(), { scribe: !!agents?.status.online })
    onTarget(r.target)
    setLastPlace(r.movedFrom && r.id ? { id: r.id, from: r.movedFrom } : null)
  }

  /** the editor places its code: a new version of the card it edits, else a code card on the target */
  const placeFromEditor = (src: string, run: EditorRun | null, mode: PlaceMode) => {
    if (!session.boardId) return
    if (session.ephemeral || session.playing) return setFlash(notNow(session))
    const out = run ? { ...runOut(run), checks: run.checks, cut: run.cut } : null
    const ed = draftRef.current.editing
    const old = ed ? session.state.nodes.get(ed) : undefined
    setFlash(null)
    setLastPlace(null)
    placing.current = true
    try {
      if (old && old.vis && old.src != null) {
        if (mode === 'fix') placeFix(session, src, old.id, out)
        else placeVersion(session, src, old.id, out)
      } else {
        const r = placeCode(session, src, validTarget(session.state, targetRef.current), out)
        onTarget(r.target)
      }
    } finally {
      placing.current = false
    }
    closeEditor(null)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault()
      insert('    ')
      return
    }
    if (e.key !== 'Enter') return
    if (e.shiftKey && !(e.metaKey || e.ctrlKey)) return // a new line
    e.preventDefault()
    commit()
  }

  const onInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const t = (e.nativeEvent as InputEvent).inputType
    if (t !== 'historyUndo' && t !== 'historyRedo') textRedo.current = false
    if (!inserting.current) kindManual.current = null
    setLastPlace(null)
    setFlash(null)
    setDiscarded(null)
    const el = e.currentTarget
    if (!el.value.trim()) asWords.current = false
    // the first words on a new board store it (still empty): leaving it any way keeps them with it
    else if (session.unsaved) session.storeNow()
    // the line reads as code: the Pen grows into the editor, carrying it (a tucked draft is kept); never a line the
    // editor just gave back as words
    if (session.state.nodes.has('P') && !asWords.current && looksLikeCode(el.value)) {
      const src = el.value
      el.value = ''
      textRedo.current = false
      sync()
      openEditor(src)
      return
    }
    sync()
  }

  // ⌘/ asks Flutter for a hint (on the Pen's target); ⌘E opens the editor, or tucks it away
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || !session.boardId || session.playing) return
      if (e.key === '/') {
        e.preventDefault()
        agents?.hint(validTarget(session.state, targetRef.current))
      } else if (e.code === 'KeyE' && !e.shiftKey) {
        e.preventDefault()
        if (session.ephemeral || !session.state.nodes.has('P')) return
        // writing in the program column: ⌘E tucks it away there, as in the Pen (kept, never emptied)
        if (columnTuck()) return
        const d = draftRef.current
        const text = ta.current?.value ?? ''
        if (d.open) closeEditor({ ...d, src: box.current?.editor.value ?? d.src })
        else if (!d.src && !text.trim() && shelfRef.current.length) {
          // nothing tucked in the slot and no words: the newest kept draft opens again
          const [t, ...rest] = shelfRef.current
          setShelf(rest)
          openEditor(t.src, t.editing, t.run)
        } else openEditor(d.src || placedSource(text), d.editing, d.run)
        if (!d.open && text && !d.src) { ta.current!.value = ''; asWords.current = false; sync() }
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, agents, sync])

  // Undo / Redo: the Pen's text (or the editor's code) when it has focus and text, any other text field its own, else
  // the board's steps
  useEffect(() => {
    const route = (cmd: 'undo' | 'redo') => {
      const el = ta.current
      const a = document.activeElement
      // the Pen's editor, or the program column's (only one is ever open)
      const ed = box.current?.editor ?? columnEditor()
      if (ed && ed.hasFocus && (ed.value || (cmd === 'redo' && ed.canRedo))) {
        if (cmd === 'undo') ed.undo()
        else ed.redo()
        return
      }
      const field = !(ed && ed.hasFocus) && a instanceof HTMLElement && (a.isContentEditable || a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement)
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

  // the replay player types through the Pen (code into the editor); a code card's `edit` opens the editor
  useEffect(() => {
    control = {
      type: async (text, kind, signal, sleep) => {
        const el = ta.current
        if (!el) throw new Error('The Pen is not mounted')
        kindManual.current = (KINDS as readonly string[]).includes(kind) || kind === 'answer' ? (kind as PenKind) : null
        el.value = ''
        setLastPlace(null)
        sync()
        if (kind === 'attempt' && (looksLikeCode(text) || text.includes('\n'))) {
          openEditor('', null, null, true)
          const ed = box.current?.editor ?? columnEditor()
          if (!ed) throw new Error('The editor is not mounted')
          await typeText(text, (v) => ed.set(v), { signal, ...(sleep ? { sleep } : {}) })
          return
        }
        if (draftRef.current.open) flushSync(() => closeEditor(null))
        await typeText(text, (v) => { el.value = v; sync() }, { signal, ...(sleep ? { sleep } : {}) })
      },
      clear: () => {
        const el = ta.current
        if (draftRef.current.open || draftRef.current.src) closeEditor(null)
        // the replayed line is placed: nothing of it stays open in the program column either
        columnEnd()
        if (!el) return
        el.value = ''
        kindManual.current = null
        sync()
      },
      edit: (id) => {
        const n = session.state.nodes.get(id)
        if (!n || n.src == null || !n.vis || session.playing || session.ephemeral) return
        openEditor(n.src, id)
      },
      words: (text) => {
        const el = ta.current
        if (!el || el.value.trim()) return false
        el.value = text
        asWords.current = true
        kindManual.current = null
        textRedo.current = false
        setFlash(null)
        sync()
        el.focus()
        el.setSelectionRange(text.length, text.length)
        return true
      },
      tuck: () => {
        const d = draftRef.current
        if (!d.open) return false
        closeEditor({ ...d, src: box.current?.editor.value ?? d.src })
        return true
      },
      holds: () => {
        const d = draftRef.current
        const src = d.open ? box.current?.editor.value ?? d.src : d.src
        const words = !!ta.current?.value.trim()
        return { words, tucked: !!placedSource(src) || shelfRef.current.length > 0, typing: words && document.activeElement === ta.current }
      },
      say: (text) => setFlash(text),
      blur: () => ta.current?.blur()
    }
    return () => { control = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync, session])

  const putBack = () => {
    if (!lastPlace) return
    session.beginStep()
    session.apply({ t: Date.now(), op: 'move', id: lastPlace.id, to: lastPlace.from })
    setLastPlace(null)
  }

  /** a tucked draft (the slot's, or one on the shelf) is thrown away, on the person's word; the slim line can bring it
   *  back until they do something else */
  const discard = (t: Draft) => {
    if (t === draftRef.current) setDraft({ ...NO_DRAFT, key: draftRef.current.key + 1 })
    else setShelf(shelfRef.current.filter((x) => x !== t))
    setFlash(null)
    setLastPlace(null)
    setDiscarded(t)
  }
  const bringBack = () => {
    const t = discarded
    if (!t) return
    setDiscarded(null)
    const d = draftRef.current
    if (!d.open && !placedSource(d.src)) setDraft({ ...t, open: false, key: d.key + 1 })
    else setShelf([{ ...t, open: false, key: -++keyN.current }, ...shelfRef.current])
  }

  const moved = lastPlace && !value ? st.nodes.get(lastPlace.id) : undefined
  const movedTo = moved?.parent ? st.nodes.get(moved.parent) : undefined
  const tgt = validTarget(st, target)
  const code = draft.open
  // the slim line: the Pen's words first, then where the line lands
  let line: React.ReactNode = null
  let enter = false
  if (discarded && !value.trim() && !code)
    line = (
      <span className="say">
        {'Discarded '}<b className="m">{pieceName(placedSource(discarded.src))}</b>{'. '}
        <button type="button" className="back" onClick={bringBack}>bring it back</button>
      </span>
    )
  else if (flash) line = <span className="say">{flash}</span>
  else if (writingLeft && !value.trim()) line = <span className="say">→ writing <b className="m">{writingLeft}</b> in the program on the left</span>
  else if (!code) {
    if (moved && movedTo)
      line = (
        <span className="say">
          {'Placed on “' + trim(movedTo.type === 'P' ? 'the problem' : plain(movedTo.text), 34) + '” because it shares words with that question. '}
          <button type="button" className="back" onClick={putBack}>put it back</button>
        </span>
      )
    else if (value.trim()) {
      line = partsHTML(landsAs(st, tgt, value, k, !!agents?.status.online))
      enter = true
    }
  }
  // "draw …": a side panel sketches the drawing from the learner's words (anything unclear stays blank)
  let side: React.ReactNode = null
  if (!code && k === 'diagram' && value.trim()) {
    const desc = diagramDesc(value).trim()
    // the figure the card will carry when placed: the board's own only when the words ask for nothing but data
    const f = placedFig(st, desc)
    side = (
      <div className="side" id="drawp">
        <div className="lb">lands as</div>
        <div className="card diagram">
          <span className="k"><i className="g">◫</i>diagram</span>
          {f ? <div dangerouslySetInnerHTML={{ __html: figHTML(f, false, true) }} /> : <div className="dg"><div className="cap">{desc}</div></div>}
        </div>
      </div>
    )
  }
  const where = draft.editing && st.nodes.get(draft.editing)?.parent ? onLabel(st, st.nodes.get(draft.editing)!.parent!) : onLabel(st, tgt)
  const tucked = !code && placedSource(draft.src) ? draft : null
  const tuckedRun = tucked?.run && tucked.run.src === placedSource(tucked.src) ? tucked.run.r : null

  return (
    <div
      className={'penwrap' + (code ? ' wide' : '')} data-ready={ready ? '1' : '0'} data-mode={code ? 'code' : 'words'} hidden={!ready}
      style={{ '--colw': colW + 'px' } as React.CSSProperties}
    >
      {dock}
      <div className={'pen' + (code ? ' ed' : '') + (side ? ' with-side' : '')}>
        <div className="pbody" hidden={code}>
          <textarea
            id="pen"
            ref={ta}
            rows={1}
            dir="auto"
            autoFocus
            spellCheck
            placeholder={hasP ? 'Write a question, an example, an attempt…' : 'Write what you want to understand or solve…'}
            aria-label="The Pen"
            onKeyDown={onKeyDown}
            onInput={onInput}
          />
        </div>
        {side}
        {code && (
          <CodeBox
            key={draft.key}
            session={session}
            doc={draft.src}
            editing={draft.editing}
            where={where}
            lastRun={draft.run}
            onPlace={placeFromEditor}
            onLeave={(src, run) => {
              // Esc on one line of new code: it goes back to the Pen as words (a sentence that read as code)
              const d = draftRef.current
              const one = placedSource(src)
              if (!d.editing && one && !one.includes('\n') && !ta.current?.value.trim()) {
                closeEditor(null)
                control?.words(one)
                return
              }
              closeEditor({ ...d, src, run })
            }}
            onRan={(src, r) => {
              draftRef.current = { ...draftRef.current, src, run: { src, r } }
              agents?.editorRan(src, r)
            }}
            onSay={(s) => setFlash(s)}
            handle={(h) => { box.current = h }}
          />
        )}
        {line && (
          <div className="foot" id="lands">
            {line}
            {enter && <button type="button" className="ent" onMouseDown={(e) => e.preventDefault()} onClick={commit}>Enter ↵</button>}
          </div>
        )}
      </div>
      {tucked && (
        <div className="tuckrow">
          <button type="button" className="tucked" id="tucked" onClick={() => { setDiscarded(null); openEditor(tucked.src, tucked.editing, tucked.run) }}>
            <b>{pieceName(placedSource(tucked.src))}</b>
            <span>{' · ' + placedSource(tucked.src).split('\n').length + ' lines · '}</span>
            <span className={tuckedRun?.err ? 'r' : ''}>{tuckedRun ? (tuckedRun.err ? 'an error' : 'runs clean') : 'not run'}</span>
            <span className="open">open the editor ↑</span>
          </button>
          <button type="button" className="discard" id="tuckedDiscard" aria-label={'Discard ' + pieceName(placedSource(tucked.src))} title="Discard this draft (it is not on the board)" onClick={() => discard(tucked)}>discard</button>
        </div>
      )}
      {!code && shelf.map((t) => {
        const r = t.run && t.run.src === placedSource(t.src) ? t.run.r : null
        return (
          <div className="tuckrow" key={t.key}>
            <button
              type="button" className="tucked kept"
              onClick={() => { setDiscarded(null); setShelf(shelfRef.current.filter((x) => x !== t)); openEditor(t.src, t.editing, t.run) }}
            >
              <b>{pieceName(placedSource(t.src))}</b>
              <span>{' · ' + placedSource(t.src).split('\n').length + ' lines · '}</span>
              <span className={r?.err ? 'r' : ''}>{r ? (r.err ? 'an error' : 'runs clean') : 'not run'}</span>
              <span className="open">open the editor ↑</span>
            </button>
            <button type="button" className="discard" aria-label={'Discard ' + pieceName(placedSource(t.src))} title="Discard this draft (it is not on the board)" onClick={() => discard(t)}>discard</button>
          </div>
        )
      })}
    </div>
  )
}

export { PEN_RUN }
