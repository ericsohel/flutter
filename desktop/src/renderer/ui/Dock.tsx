/**
 * Flutter by the Pen, the dock (Plan 3 Task 0; Eric, 2026-11-08: app/living/DECISIONS.md "Flutter", the reference
 * `app/living/wordle/play.html` #fline). It replaces Plan 2's right margin. It sits just above the Pen, as wide:
 * - the note line: Flutter's perch (the sprite, or the sketch thumbnail when his note carries one), the tone label
 *   (warmer / colder / red pen / hint; plain shows none), the current note with KaTeX (at most 2 lines, then it fades),
 *   his state (`thinking…` while a coach call runs, `now` with a note under 10 s old, else `listening`) and
 *   `N earlier notes`;
 * - a streamed reply grows on the line sentence by sentence (each has passed noteGuard), each fading in over .8 s;
 * - the fold opens upward from the line: up to 6 earlier notes (the newest by the line), and, after a click on a long
 *   note, that note whole;
 * - the sketch: a click on the thumbnail opens Flutter's sketch of his question larger above the line (a second click
 *   or Esc closes it). It shows his question, never the answer (leakFree guards `think.fig` upstream);
 * - clicking a note glides the camera to its card.
 * The notes are the board's (derived from think / redpen ops, so undo takes them back); only the note still streaming
 * lives here. The dock tells the stage how much of the window's bottom it covers (the camera's bottom keep-out).
 */
import { memo, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import type { BoardNode, BoardState, Fig, Note } from '../../shared/types'
import { ellipsize } from '../../shared/text'
import type { Agents, AgentsStatus, NoteStream } from '../agents/agents'
import { plainText } from '../agents/board'
import { splitSentences } from '../agents/coach'
import type { BoardSession } from '../model/session'
import type { BoardStage } from '../model/view'
import { figHTML, rich } from '../render/rich'
import { claimEsc } from './esc'

/** at most this many earlier notes are kept in the fold */
export const EARLIER_MAX = 6
/** the `now` state lasts this long after a note appears */
export const NOW_MS = 10_000

/** L494: how long ago, in the prototype's words */
export function ago(t: number, now: number = Date.now()): string {
  const s = (now - t) / 1000
  return s < 45 ? 'just now' : s < 90 ? 'a minute ago' : s < 3600 ? Math.round(s / 60) + ' minutes ago' : 'a while ago'
}

/** L495: `about “<30 chars>” · ` (not for the problem) and how long ago. A question by its text (its claim once
 *  closed), code by its kind, any other card by its text */
export function noteMeta(st: BoardState, at: string, t: number, now: number = Date.now()): string {
  const n = st.nodes.get(at)
  const what = (x: BoardNode) => (x.type === 'q' ? (x.open ? x.text : x.claim ?? x.text) : x.src ? x.kind ?? '' : x.text)
  return (n && n.type !== 'P' ? 'about “' + ellipsize(plainText(what(n)), 30) + '” · ' : '') + ago(t, now)
}

/** the note still streaming in: the sentences shown so far; `base` is how many notes the board had when it began
 *  (the slot it fills), `since` when it began */
export interface LiveStream { base: number; at: string; tone: string | null; sentences: string[]; since: number }

/** the dock's stream state: a LiveStream, its call and the board it began on */
export type DockStream = LiveStream & { id: string; board: string | null }

/** the stream to show on `board` with `count` notes: only one that began on this board, for the slot it fills (a
 *  board switch clears it; until then an old board's sentence must never show as the new board's note) */
export function liveStream(stream: DockStream | null, board: string | null, count: number): DockStream | null {
  return stream && stream.board === board && stream.base === count ? stream : null
}

/** a note as the dock shows it. `key`: its slot (a streamed note keeps it when its reply lands); `since`: when the
 *  dock first showed it; `t`: when it was written */
export interface ShownNote {
  key: string
  at: string
  tone: string | null
  red: boolean
  fig: Fig | null
  sentences: string[]
  since: number
  t: number
}

const sentencesOf = (text: string): string[] => {
  const { done, rest } = splitSentences(String(text ?? ''), true)
  return rest.trim() ? [...done, rest.trim()] : done
}

/**
 * The current note and the earlier fold (newest first, at most 6). The streamed note is the current one while its
 * reply is still out (the board has no note in its slot yet); once its `think` op lands, the board's note takes the
 * same slot. `sinceOf(i)`: when the dock first showed the board's note i (default its own time).
 */
export function dockNotes(notes: readonly Note[], stream: LiveStream | null, sinceOf: (i: number, n: Note) => number = (_i, n) => n.t):
  { current: ShownNote | null; earlier: ShownNote[] } {
  const all: ShownNote[] = notes.map((n, i) => ({
    key: 'n' + i, at: n.at, tone: n.tone ?? null, red: !!n.red, fig: n.fig ?? null, sentences: sentencesOf(n.text), since: sinceOf(i, n), t: n.t
  }))
  if (stream && stream.base === notes.length && stream.sentences.length) {
    all.push({ key: 'n' + stream.base, at: stream.at, tone: stream.tone, red: false, fig: null, sentences: stream.sentences, since: stream.since, t: stream.since })
  }
  const current = all.length ? all[all.length - 1] : null
  return { current, earlier: all.slice(Math.max(0, all.length - 1 - EARLIER_MAX), -1).reverse() }
}

/** Flutter's state on the line */
export function headerState(current: ShownNote | null, thinking: boolean, now: number): 'thinking…' | 'now' | 'listening' {
  if (thinking) return 'thinking…'
  return current && now - current.since < NOW_MS ? 'now' : 'listening'
}

// ---------- the view ----------

/** Plan 2's sprite (L485-488), 34 × 26 */
const SPRITE = '<g class="w" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"><path d="M16 14 C11 3 1 2 2 10 C3 15 10 16 16 14 Z"/><path d="M18 14 C23 3 33 2 32 10 C31 15 24 16 18 14 Z"/><path d="M16 15 C12 20 6 22 7 18"/><path d="M18 15 C22 20 28 22 27 18"/></g><path d="M17 9 L17 21" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'

/** one sentence: rendered once (KaTeX is not re-run on every tick), fading in when it first appears */
const Sentence = memo(function Sentence({ text }: { text: string }) {
  return <span className="s" dangerouslySetInnerHTML={{ __html: rich(text) }} />
})
const FigBlock = memo(function FigBlock({ fig, red }: { fig: Fig; red: boolean }) {
  return <div className="fig" dangerouslySetInnerHTML={{ __html: figHTML(fig, red) }} />
})

interface NoteProps {
  n: ShownNote
  st: BoardState
  now: number
  onPick(id: string, el: HTMLElement): void
  /** in the fold: an earlier note (`old`) or the current one whole (`full`), each with its meta line */
  old?: boolean
  full?: boolean
  noteRef?: React.Ref<HTMLDivElement>
}

function NoteView({ n, st, now, onPick, old, full, noteRef }: NoteProps) {
  const tone = n.tone && n.tone !== 'plain' ? n.tone : null
  return (
    <div
      className={'thought' + (n.red ? ' red' : '') + (old ? ' old' : '') + (full ? ' full' : '')}
      data-at={n.at}
      title="Click to see what this is about"
      ref={noteRef}
      onClick={(e) => onPick(n.at, e.currentTarget)}
    >
      {tone && <span className="tone">{tone}</span>}
      {n.sentences.map((s, i) => (
        <span key={i}>{i > 0 && ' '}<Sentence text={s} /></span>
      ))}
      {(old || full) && <span className="meta">{noteMeta(st, n.at, n.t > 1e12 ? n.t : n.since, now)}</span>}
    </div>
  )
}

export interface DockViewProps {
  st: BoardState
  stream: LiveStream | null
  now: number
  thinking: boolean
  /** the earlier notes are open */
  showOld: boolean
  /** the current note is shown whole in the fold (a click on a long note) */
  full: boolean
  /** the sketch is open above the line */
  sketch: boolean
  onToggle(): void
  /** a note was clicked (`line`: the one on the note line) */
  onPick(id: string, el: HTMLElement, line: boolean): void
  onSketch(): void
  sinceOf?: (i: number, n: Note) => number
  refs?: { root?: React.Ref<HTMLElement>; line?: React.Ref<HTMLDivElement>; cur?: React.Ref<HTMLDivElement> }
}

export function DockView({ st, stream, now, thinking, showOld, full, sketch, onToggle, onPick, onSketch, sinceOf, refs }: DockViewProps) {
  const { current, earlier } = dockNotes(st.notes, stream, sinceOf)
  const k = earlier.length
  // the thumbnail takes the perch when his note carries a sketch, unless he is thinking (then he is back, flapping)
  const fig = current?.fig && !thinking ? current.fig : null
  const folded = (showOld && k > 0) || (full && !!current)
  return (
    <section id="dock" className={'dock' + (showOld ? ' showold' : '') + (folded ? ' open' : '')} ref={refs?.root} aria-label="Flutter">
      <div id="fold">
        {showOld && [...earlier].reverse().map((n) => <NoteView key={n.key} n={n} st={st} now={now} onPick={(id, el) => onPick(id, el, false)} old />)}
        {full && current && <NoteView key={'full-' + current.key} n={current} st={st} now={now} onPick={(id, el) => onPick(id, el, false)} full />}
      </div>
      {sketch && fig && (
        <div id="sketch" aria-label="Flutter's sketch">
          <FigBlock fig={fig} red={!!current?.red} />
        </div>
      )}
      <div id="fline" ref={refs?.line}>
        <span className="perch">
          {fig
            ? (
              <button id="thumb" type="button" title={sketch ? 'Close the sketch' : 'Open the sketch'} aria-expanded={sketch} onClick={onSketch}>
                <span dangerouslySetInnerHTML={{ __html: figHTML({ ...fig, caption: undefined }, !!current?.red) }} />
              </button>
            )
            : <svg id="fl" className={thinking ? 'busy' : undefined} viewBox="0 0 34 26" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SPRITE }} />}
        </span>
        <div id="fnow" aria-live="polite" ref={refs?.cur}>
          {current
            ? <NoteView key={current.key} n={current} st={st} now={now} onPick={(id, el) => onPick(id, el, true)} />
            : <p className="empty">He speaks when there is something worth saying.</p>}
        </div>
        <i id="fstate">{headerState(current, thinking, now)}</i>
        {k > 0 && (
          <button id="earlier" type="button" onClick={onToggle}>
            {showOld ? 'hide earlier notes' : k + ' earlier note' + (k > 1 ? 's' : '')}
          </button>
        )}
      </div>
    </section>
  )
}

// ---------- the live dock ----------

interface Props { session: BoardSession; agents: Agents | null; stage: BoardStage | null }

/** the dock on the open board: the session's notes, the agents' streamed note and status, the stage's camera */
export function Dock({ session, agents, stage }: Props) {
  const [, bump] = useReducer((v: number) => v + 1, 0)
  const [stream, setStream] = useState<DockStream | null>(null)
  const [status, setStatus] = useState<AgentsStatus>(() => agents?.status ?? { online: true, thinking: false })
  const [showOld, setShowOld] = useState(false)
  const [full, setFull] = useState(false)
  const [sketch, setSketch] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const root = useRef<HTMLElement>(null)
  const lineEl = useRef<HTMLDivElement>(null)
  const cur = useRef<HTMLDivElement>(null)
  // the latest stream: the note that lands in its slot keeps its start time (`now` runs from the first sentence)
  const lastStream = useRef<{ base: number; since: number } | null>(null)
  // when the dock first showed each note (its slot and text); the notes a board opens with count as old
  const seen = useRef<{ board: string | null | undefined; at: Map<string, number> }>({ board: undefined, at: new Map() })
  useEffect(() => session.onChange(() => bump()), [session])
  useEffect(() => {
    if (!agents) return
    setStatus(agents.status)
    const offS = agents.onStatus((s) => setStatus(s))
    const offN = agents.onNoteStream((ns: NoteStream) => {
      if (ns.done || ns.dropped) return setStream((p) => (p && p.id === ns.id ? null : p))
      setStream((p) => p && p.id === ns.id
        ? { ...p, at: ns.about, tone: ns.tone, sentences: ns.sentences }
        : { id: ns.id, board: session.boardId, base: session.state.notes.length, at: ns.about, tone: ns.tone, sentences: ns.sentences, since: Date.now() })
    })
    return () => { offS(); offN() }
  }, [agents, session])
  // a board switch (or a new board) clears the old board's streamed note at once, and closes the fold and sketch
  const boardId = session.boardId
  useEffect(() => {
    setStream((p) => (p && p.board !== boardId ? null : p))
    setShowOld(false)
    setFull(false)
    setSketch(false)
  }, [boardId])

  const st = session.state
  const t0 = Date.now()
  const sn = seen.current
  if (sn.board !== session.boardId) {
    sn.board = session.boardId
    sn.at = new Map(st.notes.map((n, i) => [i + ':' + n.text, 0]))
    lastStream.current = null
  }
  const sinceOf = (i: number, n: Note): number => {
    const k = i + ':' + n.text
    let v = sn.at.get(k)
    if (v === undefined) sn.at.set(k, (v = lastStream.current?.base === i && t0 - lastStream.current.since < 60_000 ? lastStream.current.since : t0))
    return v
  }
  const onBoard = stream && stream.board === session.boardId ? stream : null
  if (onBoard) lastStream.current = { base: onBoard.base, since: onBoard.since }
  const live = liveStream(stream, session.boardId, st.notes.length)
  const { current } = dockNotes(st.notes, live, sinceOf)

  // a tick when the current note's `now` ends, and every 20 s for the meta lines
  useEffect(() => {
    const end = current ? current.since + NOW_MS - Date.now() : -1
    const h = setTimeout(() => setNow(Date.now()), end > 0 ? Math.min(20_000, end + 30) : 20_000)
    return () => clearTimeout(h)
  })
  // a new current note: the clock catches up at once; the whole-note view and the sketch belong to the old one
  useLayoutEffect(() => {
    setNow(Date.now())
    setFull(false)
    setSketch(false)
  }, [current?.key, current?.since])

  // the line's note: marked `long` when it runs past its 2 lines (it fades, and a click shows it whole)
  const markLong = () => {
    const el = cur.current?.querySelector<HTMLElement>(':scope > .thought')
    if (!el) return
    el.classList.toggle('long', el.scrollHeight > el.clientHeight + 1)
  }
  // how much of the window's bottom the dock covers: the note line and the Pen (closed), and the open fold or sketch
  const measure = () => {
    markLong()
    if (!stage) return
    const h = innerHeight
    const line = lineEl.current?.getBoundingClientRect()
    const all = root.current?.getBoundingClientRect()
    if (!line || !all || !line.height) return stage.setDock(null)
    stage.setDock({ line: h - line.top, open: h - all.top })
  }
  useLayoutEffect(() => measure())
  useEffect(() => {
    const ro = new ResizeObserver(() => measure())
    if (root.current) ro.observe(root.current)
    // the Pen grows as the person writes: the dock rides on top of it
    const pen = root.current?.parentElement
    if (pen) ro.observe(pen)
    addEventListener('resize', measure)
    return () => { ro.disconnect(); removeEventListener('resize', measure); stage?.setDock(null) }
  }, [stage])
  // Esc closes the sketch, the whole note and the earlier notes, the newest opened first (ui/esc.ts: Esc goes to the
  // board list only once nothing is open)
  useEffect(() => (sketch ? claimEsc(() => setSketch(false)) : undefined), [sketch])
  useEffect(() => (full ? claimEsc(() => setFull(false)) : undefined), [full])
  useEffect(() => (showOld ? claimEsc(() => setShowOld(false)) : undefined), [showOld])

  const onPick = (id: string, el: HTMLElement, line: boolean) => {
    stage?.lookAt(id)
    // a long note on the line: shown whole in the fold (a second click folds it again)
    if (line && el.classList.contains('long')) setFull((v) => !v)
    else if (!line && el.classList.contains('full')) setFull(false)
  }
  return (
    <DockView
      st={st} stream={live} now={now} thinking={status.thinking} showOld={showOld} full={full} sketch={sketch}
      onToggle={() => setShowOld((v) => !v)} onPick={onPick} onSketch={() => setSketch((v) => !v)} sinceOf={sinceOf}
      refs={{ root, line: lineEl, cur }}
    />
  )
}
