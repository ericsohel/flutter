/** The board list's words: a board's shown title and when it last changed; and where the Pen resumes on a board. */
import type { BoardState } from '../../shared/types'

/** the problem on one line, as plain text (no $ around math) */
export function shownTitle(title: string): string {
  const t = title.replace(/\$([^$]*)\$/g, '$1').replace(/\s+/g, ' ').trim()
  return t || 'Untitled problem'
}

/** a board's title on the list: its problem; a board stored before its problem was placed (the person typed and
 *  left) shows the first words its Pen holds, so it can be found again */
export function listTitle(title: string, words = ''): string {
  if (title.trim()) return title
  const w = words.replace(/\s+/g, ' ').trim()
  return w.length > 120 ? w.slice(0, 119).replace(/\s+\S*$/, '') + '…' : w
}

const DAY = 86400000
const startOfDay = (t: number): number => {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** "Today, 09:05", "Yesterday, 23:59", "2 Nov", "2 Nov 2025" (in the person's locale) */
export function updatedLabel(t: number, now: number = Date.now()): string {
  const time = new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  const today = startOfDay(now)
  if (t >= today) return 'Today, ' + time
  if (t >= today - DAY) return 'Yesterday, ' + time
  const sameYear = new Date(t).getFullYear() === new Date(now).getFullYear()
  return new Date(t).toLocaleDateString(undefined, sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })
}

/** how long a board in the trash has left: "30 days left" … "1 day left", "goes today" */
export function daysLeft(deleted: number, now: number = Date.now(), keep = 30): string {
  const left = Math.ceil((deleted + keep * DAY - now) / DAY)
  return left <= 0 ? 'goes today' : left === 1 ? '1 day left' : left + ' days left'
}

/** the top bar's title: the board's own (its problem on one line), "Flutter" before it has one; the demo or a
 *  played recording says what plays */
export function topTitle(demo: 'off' | 'playing' | 'paused' | 'done', demoTitle: string, problem: string | null): string {
  if (demo !== 'off') return 'Flutter · ' + demoTitle
  return problem && problem.trim() ? shownTitle(problem) : 'Flutter'
}

/** where the Pen resumes on a restored board: the question the newest card went on (or the newest question) */
export function lastTarget(st: BoardState): string {
  for (let i = st.order.length - 1; i >= 0; i--) {
    const n = st.nodes.get(st.order[i])
    if (!n || !n.vis) continue
    if (n.type === 'q') return n.id
    if (n.type === 'i') return n.parent ?? 'P'
  }
  return 'P'
}

/** where "My board" goes after the demo: back to the board it was started from when that board is stored; a fresh
 *  board when it was a new one not stored yet (nothing was written on it: P1 L132); else (started from the list) the list */
export function backFromDemo(home: string | null, stored: readonly string[]): 'open' | 'new' | 'list' {
  if (!home) return 'list'
  return stored.includes(home) ? 'open' : 'new'
}
