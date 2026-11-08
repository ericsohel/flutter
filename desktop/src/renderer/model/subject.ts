/** What a change is about: the card the camera frames after it (Task 0's transition table). No DOM, no layout: the
 *  e2e reads it too. */
import type { Op } from '../../shared/types'

/**
 * What a change was about: the card the camera frames after it (`id`; null: an empty board), who made the change
 * (`cause`) and a counter that moves on every change with a subject (`v`).
 */
export type SubjectCause = 'write' | 'undo' | 'redo' | 'open' | 'agent'
export interface Subject { id: string | null; cause: SubjectCause; v: number }

/** ops an agent writes (Flutter, the board): never the person's own change */
const AGENT_OPS = new Set(['think', 'suggest', 'redpen', 'sig', 'livefig', 'phase'])
export const isAgentOp = (op: Op): boolean => AGENT_OPS.has(op.op) || (op.op === 'shape' && !op.mine)

/**
 * The card an op is about, and how much it says about its step: 2 a new card (or the problem) or a fold (a claim
 * closes a question: the folded question), 1 a change to a card (text, move, kind, a figure, a run). Ops that only
 * go with another (a link, a strike, a `from`) and the agents' ops have none.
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

