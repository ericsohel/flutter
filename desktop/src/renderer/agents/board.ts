/**
 * The board as text for the agents' prompts, and the coach's event lines.
 * Ported from the prototype (app/lantern/lantern.html) L696-706 and L885-888; the wording is copied, not reworded.
 */
import type { BoardNode, BoardState } from '../../shared/types'
import { trim } from '../pen/label'

export interface CoachEvent {
  type: 'problem' | 'placed' | 'answered' | 'ran' | 'hint' | 'closed' | 'subclosed' | 'allclosed'
  id?: string
  /** the events this one outranked in the coach queue, in the order they were outranked (never the event itself): eventText mentions each */
  also?: Array<{ type: CoachEvent['type']; id?: string }>
}

/** L791: a card's text on one line, LaTeX turned into plain marks (the prompts show this, not the $…$ source) */
export const plainText = (t: string): string =>
  String(t)
    .replace(/\\[lc]?dots/g, '…')
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)')
    .replace(/\\ne(q)?\b/g, '≠')
    .replace(/\\le(q)?\b/g, '≤')
    .replace(/\\ge(q)?\b/g, '≥')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\(log|binom|frac)\b/g, '$1')
    .replace(/\\[a-zA-Z]+/g, '')
    .replace(/[${}\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

const nodesOf = (st: BoardState): BoardNode[] => {
  const out: BoardNode[] = []
  for (const id of st.order) {
    const n = st.nodes.get(id)
    if (n) out.push(n)
  }
  return out
}

export const problemText = (st: BoardState): string => st.nodes.get('P')?.text ?? ''

/** a run of the editor's code that failed (Plan 3 Task 4a): it never reached the board */
export interface FailedRun { src: string; err: string; line?: number }

/** L696-697: every card, one per line: `#id kind on #parent (flags): text`, with what its code printed. New in the
 *  desktop (Plan 3 Task 4a): the editor's failed runs since its last clean one, after the board, so Flutter sees them
 *  as context; he never writes the fix */
export function boardText(st: BoardState, failed: readonly FailedRun[] = []): string {
  return [cardLines(st), ...failedLines(failed)].join('\n')
}

function failedLines(failed: readonly FailedRun[]): string[] {
  if (!failed.length) return []
  return [
    'Runs in the editor that failed (not on the board; the learner is fixing them: never write, name or hint the fix):',
    ...failed.map((f) => '- ' + (f.line ? 'line ' + f.line + ' · ' : '') + f.err.slice(0, 200) + ', in:\n' +
      f.src.slice(0, 400).split('\n').map((l) => '   ' + l).join('\n'))
  ]
}

function cardLines(st: BoardState): string {
  return nodesOf(st)
    .map((n) =>
      n.type === 'P'
        ? '#P problem: ' + problemText(st)
        : n.type === 'q'
          ? '#' + n.id + ' question on #' + n.parent + (n.open ? ' (open): ' + n.text : ' (closed, claim): ' + n.claim)
          : '#' + n.id + ' ' + n.kind + ' on #' + n.parent + (n.struck ? ' (struck out)' : '') + (n.refuted ? ' (refuted)' : '') + (n.redpen ? ' (red-penned)' : '') + ': ' +
            String(n.src || n.text || '').slice(0, 500) +
            (n.out ? '\n   it ran and printed: ' + n.out.slice(0, 200) : n.src ? '\n   (code, not run yet: nobody has seen its output)' : '')
    )
    .join('\n')
}

/**
 * L698-706: what just happened, in the coach's words. A `ran` event reads the card's own output (and its error flag).
 * New in the desktop: the events merged into a queued event are mentioned after it, one line each
 * (the cards written in one line: "They also just wrote #u1, #u2.").
 */
export function eventText(ev: CoachEvent, st: BoardState): string {
  const base = eventLine(ev, st)
  if (!base) return base
  const also = (ev.also ?? []).filter((e) => !(e.type === ev.type && e.id === ev.id))
  const wrote = also.filter((e) => e.type === 'placed' && e.id).map((e) => '#' + e.id)
  const lines: string[] = []
  let wroteSaid = false
  for (const e of also) {
    if (e.type === 'placed') {
      if (!wroteSaid && wrote.length) lines.push('They also just wrote ' + wrote.join(', ') + '.')
      wroteSaid = true
    } else lines.push(alsoLine(e, st))
  }
  return [base, ...lines.filter(Boolean)].join(' ')
}

/** an outranked event, in one line */
function alsoLine(e: { type: CoachEvent['type']; id?: string }, st: BoardState): string {
  const n = e.id ? st.nodes.get(e.id) : undefined
  switch (e.type) {
    case 'ran': {
      const out = String(n?.out ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
      return 'They also ran #' + e.id + ': ' + (n?.err ? 'Error: ' + out : out ? 'it printed ' + out : 'it printed nothing') + '.'
    }
    case 'hint':
      return 'They also asked for a hint on #' + (e.id ?? 'P') + '.'
    case 'closed':
      return 'They also closed #' + e.id + ' with the claim "' + (n?.claim || '') + '".'
    case 'subclosed':
      return 'They also closed #' + e.id + '.'
    case 'allclosed':
      return 'They also closed every question.'
    case 'answered':
      return 'They also wrote #' + e.id + ' as their answer to the whole problem.'
    case 'problem':
      return 'They also just wrote the problem.'
    default:
      return ''
  }
}

function eventLine(ev: CoachEvent, st: BoardState): string {
  const n = ev.id ? st.nodes.get(ev.id) : undefined
  const target = ev.id ?? 'P'
  switch (ev.type) {
    case 'placed':
      return 'The learner just wrote #' + ev.id + ' (' + (n?.type === 'q' ? 'question' : n?.type === 'P' ? 'problem' : n?.kind) + ').' +
        (n?.src && !n.out ? ' It is code they have not run yet: never say or hint what it prints, what its values do or approach, or whether it works; at most ask what they expect it to print.' : '')
    case 'ran': {
      const out = n?.out ?? ''
      return 'The learner ran #' + ev.id + '. Output: ' + (n?.err ? '' : out.slice(0, 300)) + (n?.err ? ' Error: ' + out : '')
    }
    case 'hint':
      return 'The learner asked for ONE hint on #' + target + '. Give exactly one rung: a question or a smaller case that points the way without giving it away.'
    case 'allclosed':
      return 'Every question is closed. Help them look back: what was the key idea, and where else does it work?'
    case 'subclosed':
      return 'The learner just closed #' + ev.id + '. No question is open now. Do not set phase "back" and do not look back yet: they have not written their answer to the problem. Read the board: if it already holds what the problem asks for (every part of it), say so in a few words and invite them to write it as their answer with "claim:" on the problem. If not, give one rung toward what the problem still asks, as a question.'
    case 'closed':
      return 'The learner just closed #' + ev.id + ' with the claim "' + (n?.claim || '') + '". Still open: ' + nodesOf(st).filter((x) => x.type === 'q' && x.open).map((x) => '#' + x.id).join(', ') + '. In a few words: if this claim already answers the problem, say so and suggest closing what is left; otherwise give one rung that connects it to what is still open.'
    case 'answered':
      return 'The learner wrote #' + ev.id + ' as their answer to the whole problem. Read the board (their examples, counterexamples, checks and runs). If it truly answers the problem in general, say so in a few words, set phase "back" and ask ONE look-back question (what was the key move? where else would it work? could they get it another way?) without stating the key idea yourself. If it does not yet answer the problem, do not look back: name one gap as a question or a failing case.'
    case 'problem':
      return 'The learner just wrote the problem. Open the session with one short note.'
    default:
      return ''
  }
}

/** L885-888: what the learner has not answered yet, so a picture does not answer it either */
export function stillOpen(st: BoardState): string {
  const all = nodesOf(st)
  const qs = all.filter((n) => n.type === 'q' && n.open).map((n) => '- ' + trim(plainText(n.text), 200))
  if (!all.some((n) => n.kind === 'answer')) qs.unshift('- ' + trim(plainText(problemText(st)), 200))
  const t = st.notes.filter((x) => x.text && !x.red).pop()
  return 'Still open for the learner (they have NOT answered these):\n' + (qs.join('\n') || '- (none)') + (t ? '\nFlutter just asked them: "' + trim(plainText(t.text), 200) + '"' : '') +
    '\nYour picture and caption must not answer any of these, hint at their answer, or name what resists, cancels, balances, wins or follows, unless THIS idea already says it in its own words. Draw only what this one idea states: for a list, only the things it names; for code, what the code does and what it printed, never a conclusion the learner has not written. Where an answer would go, put "?".'
}
