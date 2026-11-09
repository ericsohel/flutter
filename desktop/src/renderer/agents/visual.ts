/**
 * The Visualizer and drawings: pictures are ◫ diagram cards on the board, made only from the learner's lines (Plan 3
 * Task 2, "drawings are cards"; Eric's decisions, app/living/DECISIONS.md "The board"). Ported from the prototype's
 * askLead / askFig / drawDiagram (app/lantern/lantern.html L889-892, L841-844, L974-980); the prompts keep the
 * prototype's words, with the board's taste rule (app/living/taste/) added to the Visualizer's.
 *
 * - The learner's "draw …" is a diagram card. The Pen gives it the board's own figure when one fits (render/figof.ts);
 *   only when none does is Claude asked to draw it (`drawRequest` / `drawOps`).
 * - The Visualizer proposes a picture for a line that has a shape (a count, an arrangement, a structure) and stays
 *   quiet otherwise: words, code and opinions get none (`mayLead`). The board's own figure comes first
 *   (`builtinOps`, no call); else Claude is asked (`visualRequest`), and may skip.
 * - **A new picture is a new card**: an `idea` of kind `diagram` on the line's question, its text the picture's
 *   caption, linked to the line it came from with `uses` (a picture card). Both ops join the line's step.
 * - **The same picture updates in place**: "the same picture" is a picture card already on the board (shown, not
 *   struck) whose figure has the same `about` (what it is of: `array 2 7 11 15` for the built-ins, the words Claude
 *   gives, which it is told to repeat exactly when it redraws one of the board's pictures). Then the picture card gets
 *   one `fig` op (and a `uses` link to the new line), on the new line's step: undoing the line gives the old picture
 *   back. An identical figure changes nothing. A figure with no `about` is always a new card.
 *
 * Every figure Claude draws goes through the same checks (`checkFig`): `leakFree` takes out each label with a number
 * the board does not have, the caption (and `about`) lose each sentence with such a number, `normFig` moves long
 * labels into the caption, and a figure whose labels still touch a shape or each other (`figIssues`) is not kept.
 */
import type { BoardNode, BoardState, Fig, FigEl, Op } from '../../shared/types'
import { diagramDesc, diagramFig, figOf, sameAbout } from '../render/figof'
import { trim } from '../pen/label'
import { boardText, problemText, stillOpen } from './board'
import { boardNumbers, figIssues, leadIdea, leakFree, normFig, worthDrawing } from './guards'
import { tidyLabelsLint } from './figlint'
import { DRAW_ASKED, DRAW_RULES, FIGFMT, OWN_WORDS } from './prompts'

export { diagramDesc }

/** L842: askFig adds this to the Visualizer's prompt */
export const SKIP_CLAUSE = '\nIf this idea has no structure worth drawing (a setup or import line, a definition of syntax, a bare fact, a few words), reply with only {"skip":true}.'

/** the taste rule (app/living/taste/ rules 1, 5 and "when unsure"), added to the Visualizer's prompt */
export const TASTE_CLAUSE = '\nDraw only when the line has a shape: a count, an arrangement, a structure. Words, code and opinions stay quiet. A wrong guess gets a picture only if it shows the gap without the fix. When unsure, draw nothing.'

/** the first line of the Visualizer's prompt (the prototype's said the picture "sits under it on the board") */
const VISUAL_HEAD = 'You are the Visualizer on a learning board where a learner is discovering a solution themselves. Draw their latest idea as one small ink picture on its own card beside it on the board.\n'

/** L858: the key a Visualizer answer is remembered under: the card and the text it was asked about */
export const liveKey = (n: BoardNode): string => 'i:' + n.id + ':' + (n.claim || n.text || '')

/** a line that may get the Visualizer's picture: L889's filter (an idea, not struck, refuted, a counterexample, a check or
 *  red-penned), worth drawing (L854), and by the taste rule not code (code already is a picture of the idea), a
 *  diagram (a picture already) or an answer (never drawn, L959) */
export const mayLead = (n: BoardNode | undefined | null): boolean =>
  !!n && n.type === 'i' && n.src == null && n.kind !== 'diagram' && n.kind !== 'answer' && !n.struck && !n.refuted && n.kind !== 'counter' && n.kind !== 'check' && !n.redpen && worthDrawing(n)

/** the line the Visualizer would draw now: the newest that may lead (a question, diagram, answer, counterexample or
 *  short line written since does not take the lead from it, as the ask may wait behind another picture) */
export const visualLead = (st: BoardState): string | null => leadIdea(st, mayLead)?.id ?? null

/** the picture cards: diagram cards on the board (shown, not struck) linked with `uses` to the line they came from */
export function pictureCards(st: BoardState): BoardNode[] {
  const from = new Set(st.links.filter((l) => l.t === 'uses').map((l) => l.a))
  return st.order.map((id) => st.nodes.get(id)).filter((n): n is BoardNode => !!n && n.type === 'i' && n.kind === 'diagram' && n.vis && !n.struck && !!n.fig && from.has(n.id))
}

/** the picture card a line already has (one that `uses` it), if any */
export function pictureOf(st: BoardState, lineId: string): BoardNode | null {
  const cards = new Set(pictureCards(st).map((n) => n.id))
  const l = st.links.find((k) => k.t === 'uses' && k.b === lineId && cards.has(k.a))
  return l ? st.nodes.get(l.a) ?? null : null
}

/** the same picture: the newest picture card whose figure is about the same thing */
export function samePicture(st: BoardState, about: string | undefined): BoardNode | null {
  if (!about) return null
  return pictureCards(st).reverse().find((n) => sameAbout(n.fig?.about, about)) ?? null
}

/** the next free id for a card an agent makes (v1, v2, …): above every live id and every id in `used` */
export function nextPictureId(st: BoardState, used: Iterable<string> = []): string {
  let max = 0
  const see = (id: string) => {
    const m = /^v(\d+)$/.exec(id)
    if (m) max = Math.max(max, +m[1])
  }
  for (const id of st.nodes.keys()) see(id)
  for (const id of used) see(id)
  return 'v' + (max + 1)
}

/** the pictures already on the board, for the Visualizer's prompt: it reuses one's `about` to redraw it in place */
function aboutClause(st: BoardState): string {
  const abouts = [...new Set(pictureCards(st).map((n) => n.fig!.about).filter((a): a is string => !!a))]
  return '\nAdd "about": a few words naming what the picture is of (the thing drawn, not what this line says about it).' +
    (abouts.length
      ? ' If you redraw one of the pictures already on the board (the same thing, grown or changed), use its about exactly and it is redrawn in place:\n' + abouts.map((a) => '- "' + a + '"').join('\n')
      : '')
}

/**
 * L889-892 with L842: the Visualizer's prompt for line `ideaId`, or null when it is not to be asked: the line may
 * not lead (above) or is not the newest that may, the board has its own picture for it (`figOf`: no call), or the
 * line already has its picture card.
 */
export function visualRequest(st: BoardState, ideaId: string): string | null {
  const n = st.nodes.get(ideaId)
  if (!n || !mayLead(n) || figOf(st, n)) return null
  if (visualLead(st) !== ideaId) return null
  if (pictureOf(st, ideaId)) return null
  return VISUAL_HEAD + DRAW_RULES +
    '\nProblem: "' + problemText(st) + '"\nThe idea (' + (n.kind || 'claim') + '): "' + trim(n.src || n.claim || n.text || '', 600) + '"\nBoard:\n' + boardText(st) + '\n' + stillOpen(st) +
    '\nReply with only JSON FIG, at most 250 wide, caption of one sentence saying what the picture shows.\n' + FIGFMT + TASTE_CLAUSE + aboutClause(st) + SKIP_CLAUSE
}

/** L976: the prompt for a drawing the learner asked for on card `cardId` (the board leaves the card's own line out) */
export function drawRequest(st: BoardState, cardId: string, desc: string): string {
  return 'Draw this for a learner on an ink-on-paper learning board where they discover the answer themselves. Problem: "' + problemText(st) + '". Draw: "' + desc + '". ' + OWN_WORDS + ' ' + DRAW_ASKED +
    '\nBoard:\n' + boardText(st).split('\n').filter((l) => !l.startsWith('#' + cardId + ' ')).join('\n') + '\nReply with only JSON FIG.\n' + FIGFMT
}

/** a figure the checks kept, or why none was */
export type FigCheck = { fig: Fig } | { reason: string }

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/** the text keeps only its sentences whose numbers are all on the board (leakFree covers the labels) */
function captionFree(caption: string, have: Set<string>): string {
  const parts = caption.match(/[^.!?]+[.!?]*\s*/g) ?? []
  return parts.filter((s) => (s.match(/\d+/g) || []).every((x) => have.has(x))).join('').trim()
}

/**
 * A reply as a figure the board may show: a JSON object with a non-empty `els` list (w and h default to the
 * format's 260 × 170), its off-board numbers taken out (labels, caption sentences, `about`), long labels moved into
 * the caption, and no label touching a shape or another label. `{skip:true}` and anything else give a reason instead.
 */
export function checkFig(reply: unknown, st: BoardState): FigCheck {
  if (isObj(reply) && reply.skip === true) return { reason: 'skip' }
  if (!isObj(reply)) return { reason: 'not JSON' }
  if (!Array.isArray(reply.els)) return { reason: 'no els' }
  const els = reply.els.filter((e): e is FigEl => isObj(e) && typeof e.t === 'string')
  if (!els.length) return { reason: 'no elements' }
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : d)
  const raw: Fig = { w: num(reply.w, 260), h: num(reply.h, 170), els }
  if (typeof reply.caption === 'string' && reply.caption.trim()) raw.caption = reply.caption.trim()
  const have = boardNumbers(st)
  // leakFree first: a long label that normFig moves into the caption has been checked already
  let f = normFig(leakFree(raw, st))
  if (f.caption !== undefined) {
    const c = captionFree(f.caption, have)
    f = { ...f, caption: c }
    if (!c) delete f.caption
  }
  if (typeof reply.about === 'string') {
    const a = captionFree(reply.about.trim().slice(0, 60), have)
    if (a) f = { ...f, about: a }
  }
  if (!f.els.length) return { reason: 'every element had an off-board number' }
  const issues = figIssues(f)
  if (issues) return { reason: issues + ' label(s) touch a shape or a label' }
  // kept as the lint placed it (L267-276: each label stepped into clear space, one with nowhere clear left out, as
  // the prototype's figSVG drew it), so what is drawn is what was checked
  const els2 = tidyLabelsLint(f.els).filter((e) => !e._drop).map(({ _drop, ...e }) => e as FigEl)
  return { fig: { ...f, els: els2 } }
}

const sameFig = (a: Fig | undefined, b: Fig): boolean => JSON.stringify(a ?? null) === JSON.stringify(b)

/**
 * Figure `fig` proposed for line `lineId`: the same picture (`samePicture`) updated in place with one `fig` op (plus
 * a `uses` link to this line if it has none), nothing when it is identical, else a new picture card on the line's
 * question linked to the line with `uses`. `used`: every id the board's log has used (ids are never handed out twice).
 */
export function proposeOps(st: BoardState, lineId: string, fig: Fig, t: number, used: Iterable<string> = []): Op[] {
  const line = st.nodes.get(lineId)
  if (!line || line.type !== 'i') return []
  const same = samePicture(st, fig.about)
  if (same) {
    const ops: Op[] = []
    if (!sameFig(same.fig, fig)) ops.push({ t, op: 'fig', id: same.id, fig })
    if (ops.length && !st.links.some((l) => l.t === 'uses' && l.a === same.id && l.b === lineId)) ops.push({ t, op: 'rel', a: same.id, b: lineId, t2: 'uses' })
    return ops
  }
  const id = nextPictureId(st, used)
  return [
    { t, op: 'idea', id, on: line.parent ?? 'P', kind: 'diagram', text: fig.caption || fig.about || 'a picture', fig },
    { t, op: 'rel', a: id, b: lineId, t2: 'uses' }
  ]
}

/** the board's own picture for line `lineId` (`figOf`, no call), proposed as `proposeOps` does; none when it has none
 *  or the line may not lead */
export function builtinOps(st: BoardState, lineId: string, t: number, used: Iterable<string> = []): Op[] {
  const n = st.nodes.get(lineId)
  if (!mayLead(n)) return []
  const f = figOf(st, n)
  return f ? proposeOps(st, lineId, f, t, used) : []
}

/**
 * L844: the Visualizer's reply for line `ideaId` → its picture, proposed (`proposeOps`), or none: `{skip:true}`, a
 * reply that is not a figure, a figure that fails its checks, or a line that is gone.
 */
export function visualOps(reply: unknown, st: BoardState, ideaId: string, t = Date.now(), used: Iterable<string> = []): Op[] {
  if (!st.nodes.get(ideaId)) return []
  const c = checkFig(reply, st)
  return 'fig' in c ? proposeOps(st, ideaId, c.fig, t, used) : []
}

/**
 * L977-978: a drawing's reply for diagram card `cardId` → one `fig` op (its caption, or what was asked for). A reply
 * that fails its checks (or no reply: `null`) falls back to the board's own figure for what was asked (`diagramFig`),
 * unless the card already shows one; else nothing.
 */
export function drawOps(reply: unknown, st: BoardState, cardId: string, t = Date.now()): Op[] {
  const n = st.nodes.get(cardId)
  if (!n || n.type !== 'i' || n.kind !== 'diagram') return []
  const desc = diagramDesc(n.text || '')
  const c = checkFig(reply, st)
  if ('fig' in c) return [{ t, op: 'fig', id: cardId, fig: { ...c.fig, caption: c.fig.caption || desc } }]
  if (n.fig) return []
  const f = diagramFig(st, desc)
  return f ? [{ t, op: 'fig', id: cardId, fig: f }] : []
}
