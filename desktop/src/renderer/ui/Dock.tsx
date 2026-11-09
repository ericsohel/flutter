/**
 * Flutter's margin (Task 9; the prototype's #notes, L54-77, L93, L111-116, L494-514, L561-566, L650-651). It floats
 * over the board's right edge, 310 px wide, with a soft fade to the paper over 36 px:
 * - a header, `Flutter` and his state (`thinking…` while a coach call runs, `now` with a note under 10 s old, else
 *   `listening`);
 * - one current note: its tone label, the text with KaTeX, an optional figure and the meta line
 *   `about “<30 chars>” · just now`; a streamed reply grows here sentence by sentence, each fading in over .8 s;
 * - a new note retires the current one to the top of the earlier fold (6 at most), behind `N earlier notes`;
 * - the idea picture: the newest valid live picture of the lead idea;
 * - clicking a note glides the camera to its card (centred left of the margin);
 * - a dotted leader line from the current note to its card (drawn by the stage on the links canvas) for 10 s (14 s
 *   with a figure), and the sprite: just left of the current note, else beside the header, gliding once.
 * The notes are the board's (derived from think / redpen ops, so undo takes them back); only the note still
 * streaming lives here.
 */
import { memo, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import type { BoardNode, BoardState, Fig, Note } from '../../shared/types'
import { ellipsize } from '../../shared/text'
import type { Agents, AgentsStatus, NoteStream } from '../agents/agents'
import { plainText } from '../agents/board'
import { splitSentences } from '../agents/coach'
import { figIssues, leadIdea, worthDrawing } from '../agents/guards'
import type { BoardSession } from '../model/session'
import type { BoardStage } from '../model/view'
import { Flier } from '../motion/flier'
import { figHTML, rich } from '../render/rich'

/** at most this many earlier notes are kept in the fold */
export const EARLIER_MAX = 6
/** the leader line and the `now` state last this long after a note appears (14 s with a figure) */
export const LEAD_MS = 10_000
export const LEAD_FIG_MS = 14_000
/** below this window width the margin docks at the bottom */
export const NARROW_W = 760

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

/** the margin's stream state: a LiveStream, its call and the board it began on */
export type MarginStream = LiveStream & { id: string; board: string | null }

/** the stream to show on `board` with `count` notes: only one that began on this board, for the slot it fills (a
 *  board switch clears it; until then an old board's sentence must never show as the new board's note) */
export function liveStream(stream: MarginStream | null, board: string | null, count: number): MarginStream | null {
  return stream && stream.board === board && stream.base === count ? stream : null
}

/** a note as the margin shows it. `key`: its slot (a streamed note keeps it when its reply lands); `since`: when the
 *  margin first showed it; `t`: when it was written */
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
 * same slot. `sinceOf(i)`: when the margin first showed the board's note i (default its own time).
 */
export function marginNotes(notes: readonly Note[], stream: LiveStream | null, sinceOf: (i: number, n: Note) => number = (_i, n) => n.t):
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

/** how long the current note keeps its leader line (and the header says `now` for the first 10 s) */
const leadFor = (n: ShownNote): number => (n.fig ? LEAD_FIG_MS : LEAD_MS)

/** the header's state */
export function headerState(current: ShownNote | null, thinking: boolean, now: number): 'thinking…' | 'now' | 'listening' {
  if (thinking) return 'thinking…'
  return current && now - current.since < LEAD_MS ? 'now' : 'listening'
}

/** the idea picture: the lead idea (L831) with a live picture that lints clean, and that picture */
export function pictureOf(st: BoardState): { id: string; head: string; fig: Fig } | null {
  const live = (n: BoardNode): Fig | undefined => st.liveFigs['i:' + n.id + ':' + (n.claim || n.text || '')]
  const ok = (n: BoardNode) => {
    const f = live(n)
    return worthDrawing(n) && !!f && Array.isArray(f.els) && f.els.length > 0 && figIssues(f) === 0
  }
  const n = leadIdea(st, ok)
  const f = n && live(n)
  return n && f ? { id: n.id, head: ellipsize(plainText(n.claim || n.text || ''), 90), fig: f } : null
}

// ---------- the view ----------

/** one sentence: rendered once (KaTeX is not re-run on every tick), fading in when it first appears */
const Sentence = memo(function Sentence({ text }: { text: string }) {
  return <span className="s" dangerouslySetInnerHTML={{ __html: rich(text) }} />
})
const FigBlock = memo(function FigBlock({ fig, red }: { fig: Fig; red: boolean }) {
  return <div className="fig" dangerouslySetInnerHTML={{ __html: figHTML(fig, red) }} />
})

function NoteView({ n, st, now, onPick, old }: { n: ShownNote; st: BoardState; now: number; onPick(id: string): void; old?: boolean }) {
  const tone = n.tone && n.tone !== 'plain' ? n.tone : null
  return (
    <div
      className={'thought' + (n.red ? ' red' : '') + (old ? ' old' : '')}
      data-at={n.at}
      title="Click to see what this is about"
      onClick={() => onPick(n.at)}
    >
      {tone && <span className="tone">{tone}</span>}
      {n.sentences.map((s, i) => (
        <span key={i}>{i > 0 && ' '}<Sentence text={s} /></span>
      ))}
      {n.fig && <FigBlock fig={n.fig} red={n.red} />}
      <span className="meta">{noteMeta(st, n.at, n.t > 1e12 ? n.t : n.since, now)}</span>
    </div>
  )
}

export interface MarginViewProps {
  st: BoardState
  stream: LiveStream | null
  now: number
  thinking: boolean
  showOld: boolean
  onToggle(): void
  onPick(id: string): void
  sinceOf?: (i: number, n: Note) => number
  refs?: { head?: React.Ref<HTMLDivElement>; cur?: React.Ref<HTMLDivElement>; root?: React.Ref<HTMLElement> }
}

export function MarginView({ st, stream, now, thinking, showOld, onToggle, onPick, sinceOf, refs }: MarginViewProps) {
  const { current, earlier } = marginNotes(st.notes, stream, sinceOf)
  const pic = pictureOf(st)
  const k = earlier.length
  return (
    <aside id="notes" className={showOld ? 'showold' : undefined} ref={refs?.root} aria-label="Flutter">
      <div className="sec" id="fhead" ref={refs?.head}><span>Flutter</span><i id="fstate">{headerState(current, thinking, now)}</i></div>
      <div id="fnow" aria-live="polite" ref={refs?.cur}>
        {current
          ? <NoteView key={current.key} n={current} st={st} now={now} onPick={onPick} />
          : <p className="empty">He speaks when there is something worth saying.</p>}
      </div>
      {k > 0 && (
        <button id="earlier" type="button" onClick={onToggle}>
          {showOld ? 'hide earlier notes' : k + ' earlier note' + (k > 1 ? 's' : '')}
        </button>
      )}
      <div id="fold">
        {earlier.map((n) => <NoteView key={n.key} n={n} st={st} now={now} onPick={onPick} old />)}
      </div>
      {pic && (
        <div id="picture" data-id={pic.id}>
          <div className="ph"><span>The idea</span><i>as it stands</i></div>
          {pic.head && <div className="by head">{pic.head}</div>}
          <FigBlock fig={pic.fig} red={false} />
        </div>
      )}
    </aside>
  )
}

// ---------- the live margin ----------

const SPRITE = '<g class="w" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"><path d="M16 14 C11 3 1 2 2 10 C3 15 10 16 16 14 Z"/><path d="M18 14 C23 3 33 2 32 10 C31 15 24 16 18 14 Z"/><path d="M16 15 C12 20 6 22 7 18"/><path d="M18 15 C22 20 28 22 27 18"/></g><path d="M17 9 L17 21" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'

interface Props { session: BoardSession; agents: Agents | null; stage: BoardStage | null }

/** the margin on the open board: the session's notes, the agents' streamed note and status, the stage's camera,
 *  leader line and frame loop */
export function Margin({ session, agents, stage }: Props) {
  const [, bump] = useReducer((v: number) => v + 1, 0)
  const [stream, setStream] = useState<MarginStream | null>(null)
  const [status, setStatus] = useState<AgentsStatus>(() => agents?.status ?? { online: true, thinking: false })
  const [showOld, setShowOld] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const head = useRef<HTMLDivElement>(null)
  const cur = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLElement>(null)
  const sprite = useRef<SVGSVGElement>(null)
  const flier = useRef<Flier | null>(null)
  // positions the leader and the sprite (set below, after the render's values are known)
  const place = useRef(() => {})
  // the latest stream: the note that lands in its slot keeps its start time (the leader and `now` run from the first
  // sentence, not from the landing)
  const lastStream = useRef<{ base: number; since: number } | null>(null)
  // when the margin first showed each note (its slot and text); the notes a board opens with count as old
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
  // a board switch (or a new board) clears the old board's streamed note at once, not when its cancel comes back
  const boardId = session.boardId
  useEffect(() => { setStream((p) => (p && p.board !== boardId ? null : p)) }, [boardId])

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
  const { current } = marginNotes(st.notes, live, sinceOf)
  const lead = current && now - current.since < leadFor(current) ? current : null

  // a tick when the current note's `now` or its leader ends, and every 20 s for the meta lines
  useEffect(() => {
    const ends = current ? [current.since + LEAD_MS, current.since + leadFor(current)].filter((e) => e > Date.now()) : []
    const wait = Math.min(20_000, ...ends.map((e) => e - Date.now() + 30))
    const h = setTimeout(() => setNow(Date.now()), wait)
    return () => clearTimeout(h)
  })
  // a new current note: the clock catches up at once (the leader and `now` start from it)
  useLayoutEffect(() => { setNow(Date.now()) }, [current?.key, current?.since])

  // the sprite: glides on the stage's frame loop (transform only)
  useEffect(() => {
    if (!stage || !sprite.current) return
    const f = new Flier(sprite.current)
    flier.current = f
    place.current()
    const off = stage.onFrame((dt) => { f.tick(dt) })
    return () => { off(); flier.current = null }
  }, [stage])

  // where the leader starts and the sprite sits: measured after each render and when the margin or window resizes
  place.current = () => {
    const wide = innerWidth > NARROW_W
    const note = cur.current?.firstElementChild as HTMLElement | null
    const b = lead && note?.classList.contains('thought') ? note.getBoundingClientRect() : null
    if (stage) {
      stage.leader(b && lead ? { id: lead.at, red: lead.red, x: wide ? b.left - 6 : b.left + b.width / 2, y: wide ? b.top + 10 : b.top - 4, wide } : null)
    }
    const f = flier.current
    if (!f) return
    if (b) f.to(wide ? b.left - 30 : b.left + b.width / 2, wide ? b.top - 2 : b.top - 26)
    else {
      const h = head.current?.getBoundingClientRect()
      if (h) f.to(wide ? h.left - 30 : h.right - 20, h.top + 6)
    }
  }
  useLayoutEffect(() => place.current())
  useEffect(() => {
    const ro = new ResizeObserver(() => place.current())
    if (root.current) ro.observe(root.current)
    if (cur.current) ro.observe(cur.current)
    const onResize = () => place.current()
    addEventListener('resize', onResize)
    return () => { ro.disconnect(); removeEventListener('resize', onResize); stage?.leader(null) }
  }, [stage])

  const onPick = (id: string) => stage?.lookAt(id)
  return (
    <>
      <MarginView
        st={st} stream={live} now={now} thinking={status.thinking} showOld={showOld}
        onToggle={() => setShowOld((v) => !v)} onPick={onPick} sinceOf={sinceOf} refs={{ head, cur, root }}
      />
      <svg
        id="fl" ref={sprite} className={status.thinking ? 'busy' : undefined} viewBox="0 0 34 26" aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: SPRITE }}
      />
    </>
  )
}
