/** What a change is about: the card the camera frames after it (Task 0's transition table). No DOM, no layout: the
 *  e2e reads it too. */
import type { BoardState, Op } from '../../shared/types'
import type { FocusCause } from '../motion/camera'

/**
 * What a change was about: the card the camera frames after it (`id`; null: an empty board), who made the change
 * (`cause`) and a counter that moves on every change with a subject (`v`). `redraw`: an agent changed a card that
 * is not its step's subject (the Visualizer redrawing its picture card in place): framed like a reshape, so the
 * camera moves only if that card left the view.
 */
export type SubjectCause = 'write' | 'undo' | 'redo' | 'open' | 'agent' | 'redraw'
export interface Subject { id: string | null; cause: SubjectCause; v: number }

/**
 * Who a change with a new subject is, for the camera: the person's line, undo and opening a board may take a held
 * camera back (when the subject would be off-screen); an agent's change never does; a picture redrawn in place is a
 * reshape. A redo is not new work (P1 final review: a redone card counted as new and broke a pan or zoom hold): it is
 * framed by the same rules as any change, but never against the person's hold.
 */
export function focusCause(c: SubjectCause): FocusCause {
  return c === 'agent' || c === 'redo' ? 'auto' : c === 'redraw' ? 'layout' : 'person'
}

/** ops an agent writes (Flutter, the board): never the person's own change */
const AGENT_OPS = new Set(['think', 'suggest', 'redpen', 'sig', 'livefig', 'phase'])
export const isAgentOp = (op: Op): boolean => AGENT_OPS.has(op.op) || (op.op === 'shape' && !op.mine)

/**
 * The card an op is about, and how much it says about its step: 2 a new card (or the problem) or a fold (a claim
 * closes a question: the folded question), 1 a change to a card (text, move, kind, a figure, a run). Ops that only
 * go with another (a link, a strike, a `from`) and the agents' ops have none.
 *
 * The Scribe's text, kind and move (Task 4) join the step of the line they tidy, ranked below the line's own card,
 * so that card stays the subject (camera row "the Scribe moves a card": the moved card, re-framed with one glide only
 * if the move took it out of view, as a reshape; never breaking a hold). A reply that lands after the person wrote on
 * leaves the subject on their newer card.
 *
 * A drawing (Task 7) is a `fig` op on the diagram card's step, ranked below the card itself: the card grows when its
 * figure lands, a change with no new subject (camera row "a drawing lands": no move while the card is in view, never
 * breaking a hold). A `livefig` (Plan 2's margin picture) is an agent op that old recordings keep and nothing shows.
 *
 * Drawings are cards (Plan 3 Task 2). The Visualizer's new picture card is an `idea` on the line's step, ranked as a
 * new card, so it becomes the step's subject, applied as an agent's change (BoardSession.apply's `agent`: framed the
 * usual way, never breaking a hold; camera row "the Visualizer proposes a picture card"). Its in-place update is a
 * `fig` op on that card on a later line's step: rank 1, so the line stays its step's subject, but the session makes
 * the updated card the subject (cause `redraw`), framed like a reshape: the camera moves only if that card left the
 * view, then in one glide, never against a hold (camera rows "the same picture redrawn in place").
 *
 * A run (Plan 3 Task 1) is the person's change to a code card: `run`, then `out` on the same step, each with that
 * card as the subject (camera row "run a code card": `running…` and then the output grow the card; no move while it
 * is in view, one glide only if the grown card left the view).
 */
export function opSubject(op: Op): { id: string; rank: number; adds: boolean } | null {
  switch (op.op) {
    case 'problem': return { id: 'P', rank: 2, adds: true }
    case 'question':
    case 'idea': return { id: op.id, rank: 2, adds: true }
    case 'close': return { id: op.id, rank: 2, adds: false }
    case 'restate': return { id: 'P', rank: 1, adds: false }
    case 'text':
    case 'move':
    case 'kind':
    case 'fig':
    case 'run':
    case 'out': return { id: op.id, rank: 1, adds: false }
    case 'shape': return op.mine ? { id: op.q, rank: 1, adds: false } : null
    default: return null
  }
}

/**
 * What the camera frames around card `at` (ids from `vis`, the shown and placed ones):
 * - a card (or question) on a question: that question, its cards and sub-questions, and the question's parent;
 * - a card on the problem: the problem, its own cards (its shape) and `at` — never the top-level questions, which
 *   also hang from P and would make the focus most of the board.
 */
export function focusGroup(st: BoardState, at: string, vis: readonly string[]): string[] {
  const an = st.nodes.get(at)
  if (!an) return []
  const qid = an.type === 'i' ? an.parent ?? 'P' : an.id
  if (qid === 'P') return vis.filter((id) => id === 'P' || id === at || (st.nodes.get(id)?.parent === 'P' && st.nodes.get(id)?.type === 'i'))
  const parent = st.nodes.get(qid)?.parent
  return vis.filter((id) => id === qid || id === parent || st.nodes.get(id)?.parent === qid)
}

/**
 * The shown card that stands for subject `id`: the card itself when shown, else its nearest shown ancestor (an idea
 * folded into a closed question: that question), else the latest shown card.
 */
export function subjectCard(st: BoardState, id: string | null, vis: readonly string[]): string {
  const shown = new Set(vis)
  for (let at = id ?? undefined, hops = 0; at && hops < 64; hops++) {
    if (shown.has(at)) return at
    at = st.nodes.get(at)?.parent ?? (at !== 'P' && st.nodes.has(at) ? 'P' : undefined)
  }
  return vis[vis.length - 1]
}

/** what is worth seeing around the subject, in order: the problem, the subject's question, the cards it links to */
export function surroundings(st: BoardState, at: string, vis: readonly string[]): string[] {
  const shown = new Set(vis)
  const n = st.nodes.get(at)
  const out = ['P', n?.type === 'i' ? n.parent ?? 'P' : n?.parent ?? 'P']
  for (const l of st.links) {
    if (l.a === at) out.push(l.b)
    else if (l.b === at) out.push(l.a)
  }
  return [...new Set(out)].filter((id) => id !== at && shown.has(id))
}
