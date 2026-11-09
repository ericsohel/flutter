/**
 * The Scribe and the Placer: one call that tidies the line the person just wrote, names its kind, places it on the
 * question it serves and links it to the ideas it builds on, refutes or opens. Ported from the prototype's
 * `scribe()` (app/lantern/lantern.html L925-951); the prompt is copied word for word (L926-934).
 *
 * One change from the prototype: it applied the reply piece by piece as it went (L937-951). Here the reply is checked
 * as a whole first (`scribeOps`): a reply of the wrong shape gives nothing at all; otherwise each field keeps its
 * prototype rule, a field that breaks its rule is left out, and the ops that remain apply together, on the line's step.
 * Two open bugs from the trials are fixed (spec, "parity"): the reply's kind decides over the Pen's regex guess (a
 * method in words may become an `attempt`; the prototype kept every attempt's kind), and a line that refutes and
 * corrects the same idea `corrects` it (ink, and the old idea is marked corrected), not a red `refutes`. For the
 * second the Scribe has to say so: the prompt gains one sentence offering `corrects` (the only change from the
 * prototype's wording, app/lantern/trials/LOG.md L101), and the reply format names it.
 */
import type { BoardNode, BoardState, Kind, Op } from '../../shared/types'
import { isCode } from '../../shared/derive'
import { boardText } from './board'
import { keepsMeaning } from './guards'

/** L940: the kinds the Scribe may give an idea (never question, answer or diagram) */
const KINDS: readonly Kind[] = ['example', 'observation', 'conjecture', 'attempt', 'check', 'counter', 'reframing']

/** whether a step of the person's sets the Scribe off (L959, L963, L970): a new idea, question or answer card; not
 *  code, a diagram, the problem, a restate, a claim that closes a question, or an attempt the Pen already linked as
 *  the correction of a red-penned one (L966) */
export function scribeRuns(ops: Op[]): boolean {
  const card = ops.find((o): o is Extract<Op, { op: 'idea' | 'question' }> => o.op === 'idea' || o.op === 'question')
  if (!card) return false
  if (card.op === 'question') return true
  if (card.kind === 'diagram' || (card.kind === 'attempt' && isCode(card.text))) return false
  return !ops.some((o) => o.op === 'rel' && o.a === card.id && o.t2 === 'corrects')
}

/**
 * L926-934, verbatim: the board without the card itself, the line as sent, where it was sent (the card's question,
 * as the Pen placed it) and the Pen's guess at its kind, and the placement options (the problem and the open
 * questions on the board, the card left out).
 */
export function scribeRequest(st: BoardState, cardId: string, raw: string, localKind: Kind | 'question'): string {
  const n = st.nodes.get(cardId)
  const from = n?.parent ?? 'P'
  const opts = st.order
    .map((id) => st.nodes.get(id))
    .filter((x): x is BoardNode => !!x && x.vis && x.id !== cardId && (x.type === 'P' || (x.type === 'q' && !!x.open)))
    .map((x) => '#' + x.id)
    .join(', ')
  return 'You are the Scribe and the Placer on a learning board where a learner discovers a solution themselves. They just sent a line.\n'+
    'Problem and board (ids with #):\n'+boardText(st).split('\n').filter((l) => !l.startsWith('#'+cardId+' ')).join('\n')+'\n\n'+
    'The line, exactly as sent: "'+raw+'"\nThey sent it while on #'+from+'. The page guessed kind: '+localKind+'.\n\n'+
    '1) Scribe: tidy the wording: spelling, grammar, capitals, punctuation; write maths as $...$ LaTeX (e.g. $O(n^2)$, $x_i + x_j$, $\\frac{n(n+1)}{2}$), but leave a lone number or a list of numbers as plain text (10, not $10$; 1, 3, 6, not $1, 3, 6$). Never add a number that is not in the line (write 1..n as $1, \\dots, n$). Keep their words, voice, meaning and every number. Never add an idea, a step, an answer or a correction; never fix a wrong idea. If it is already clean, return it unchanged.\n'+
    '2) Kind: one of question, example, observation, conjecture, attempt (a method or algorithm they propose to solve it, in code or in words), check, counter, reframing'+(localKind==='question'?' (it is a question; keep "question")':' (not "question")')+'.\n'+
    '3) Placer: "on" is the id it serves best, one of '+opts+'. Usually where they were; move it only when it is clearly about another question.\n'+
    '4) Links: at most 2 links to existing ids: "uses" (builds on that idea), "refutes" (only if this line shows that idea is wrong: a counterexample, a check or a run that contradicts it, or the learner saying it was wrong; never for a doubt or a question, never to an idea this line agrees with)'+
    // the one change from the prototype's wording (trials LOG.md L101: a line that refutes and corrects is `corrects`)
    ', "corrects" (the line says that idea was wrong AND gives the fixed version in the same line; "refutes" is for a line that only shows it is wrong)'+
    ', "opens" (this line raises that new question). If the line is a question, link "uses" to the idea it grows out of, if there is one. Never invent links.\n'+
    'Reply with only JSON: {"text":"...","kind":"...","on":"id","links":[{"to":"id","rel":"uses|refutes|corrects|opens"}],"why":"at most 8 words on where it went"}'
}

interface Reply { text?: string; kind?: string; on?: string; links?: Array<{ to: string; rel: string }> }

/** the card as it was when the Scribe was asked: a field the person changed since is theirs (`scribeOps`) */
export interface ScribeAsked { parent: string | undefined; text: string; kind: Kind | undefined }
export const scribeAsked = (n: BoardNode): ScribeAsked => ({ parent: n.parent, text: n.text, kind: n.kind })

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const optStr = (x: unknown): boolean => x === undefined || x === null || typeof x === 'string'

/** the reply's shape: an object with at least one of the Scribe's fields, each of the right type; else null */
function shaped(reply: unknown): Reply | null {
  if (!isObj(reply)) return null
  const { text, kind, on, links } = reply
  if (!optStr(text) || !optStr(kind) || !optStr(on)) return null
  if (links !== undefined && links !== null) {
    if (!Array.isArray(links) || !links.every((l) => isObj(l) && typeof l.to === 'string' && typeof l.rel === 'string')) return null
  }
  if (typeof text !== 'string' && typeof kind !== 'string' && typeof on !== 'string' && !Array.isArray(links)) return null
  return {
    ...(typeof text === 'string' ? { text } : {}),
    ...(typeof kind === 'string' ? { kind } : {}),
    ...(typeof on === 'string' ? { on } : {}),
    ...(Array.isArray(links) ? { links: links as Reply['links'] } : {})
  }
}

const bare = (id: string): string => id.trim().replace(/^#/, '')

/** true when `id` is `anc` or hangs below it */
function under(st: BoardState, id: string, anc: string): boolean {
  for (let at: string | undefined = id, hops = 0; at && hops < 256; hops++) {
    if (at === anc) return true
    at = st.nodes.get(at)?.parent
  }
  return false
}

/**
 * The Scribe's reply as ops for card `cardId` (L937-951), all or nothing: a reply of the wrong shape (or a card no
 * longer on the board) gives `[]`; otherwise each field follows its rule and is left out when it breaks it:
 *  - text: keeps the meaning of `raw` (every number, about the same length) and changes the card's text;
 *  - kind: one of the Scribe's kinds; a counter re-kinded as a question is an observation ("but why??" is a doubt,
 *    trial 3); code, questions and answers keep theirs;
 *  - on: the problem or an open question, not the card's question, never for an answer, never onto the card itself
 *    or a question below it;
 *  - links (the first 2): to cards on the board that are not the card or its question (after the move);
 *    a question that uses or opens an idea beside it grows from that idea (`from`, trial 6); `uses`; `refutes` only
 *    from an idea to an idea that is not struck out; `opens` only to a question; `corrects` (the line says that idea
 *    was wrong and gives the fixed version) as `refutes`, and it wins over a `refutes` to the same idea; a counter
 *    that corrects becomes a conjecture (an attempt, for code): a correction is ink, not red (LOG L101, trial 7).
 *    A link already drawn is not given again.
 * `asked`, the card when the Scribe was asked (`scribeAsked`): a field the person changed since wins over the reply,
 * so its op is left out (a "put it back" after the Pen's move keeps the card where they put it; a card they reworded
 * or re-kinded keeps their words or kind).
 * `st` is not changed.
 */
export function scribeOps(reply: unknown, st: BoardState, cardId: string, raw: string, t: number = Date.now(), asked?: ScribeAsked): Op[] {
  const r = shaped(reply)
  const n = st.nodes.get(cardId)
  if (!r || !n || n.type === 'P') return []
  const out: Op[] = []
  const theirs = (f: keyof ScribeAsked): boolean => !!asked && asked[f] !== n[f]

  if (r.text !== undefined && !theirs('text') && keepsMeaning(raw, r.text) && r.text.trim() !== n.text) out.push({ t, op: 'text', id: n.id, text: r.text.trim() })

  let parent = n.parent
  let move: Op | null = null
  if (r.on !== undefined && !theirs('parent')) {
    const on = bare(r.on)
    const q = st.nodes.get(on)
    if (q && q.vis && n.kind !== 'answer' && (q.type === 'P' || (q.type === 'q' && q.open)) && on !== n.parent && !under(st, on, n.id)) {
      parent = on
      move = { t, op: 'move', id: n.id, to: on }
    }
  }

  const rels: Op[] = []
  const has = (b: string, t2: string) => st.links.some((l) => l.a === n.id && l.b === b && l.t === t2) || rels.some((o) => o.op === 'rel' && o.b === b && o.t2 === t2)
  const links = (r.links ?? []).slice(0, 2)
  // the reply says the line both refutes and corrects an idea: it corrects it (ink, not red)
  const corrected = new Set(links.filter((l) => l.rel === 'corrects').map((l) => bare(l.to)))
  let grown = !!n.from
  for (const L of links) {
    const to = bare(L.to)
    const b = st.nodes.get(to)
    if (!b || to === n.id || to === parent) continue
    if (n.type === 'q' && !grown && (L.rel === 'uses' || L.rel === 'opens') && b.type === 'i' && b.parent === parent) {
      grown = true
      rels.push({ t, op: 'from', q: n.id, from: to })
      continue
    }
    let rel: 'uses' | 'refutes' | 'opens' | 'corrects' | null = null
    if (L.rel === 'uses') rel = 'uses'
    else if (L.rel === 'opens' && b.type === 'q') rel = 'opens'
    else if ((L.rel === 'refutes' || L.rel === 'corrects') && n.type === 'i' && b.type === 'i' && !b.struck) rel = corrected.has(to) ? 'corrects' : 'refutes'
    if (rel && !has(to, rel)) rels.push({ t, op: 'rel', a: n.id, b: to, t2: rel })
  }
  const corrects = rels.some((o) => o.op === 'rel' && o.t2 === 'corrects')

  if (n.type === 'i' && !n.src && n.kind !== 'answer') {
    let k: string = r.kind === undefined ? n.kind ?? '' : n.kind === 'counter' && r.kind === 'question' ? 'observation' : r.kind
    if (!(KINDS as readonly string[]).includes(k)) k = n.kind ?? ''
    // a correction is not a red counterexample: it keeps the kind of a line of its own (LOG L101)
    if (corrects && k === 'counter') k = isCode(n.text) ? 'attempt' : 'conjecture'
    if (k && k !== n.kind && !theirs('kind') && (KINDS as readonly string[]).includes(k)) out.push({ t, op: 'kind', id: n.id, kind: k as Kind })
  }
  if (move) out.push(move)
  out.push(...rels)
  return out
}
