/**
 * The Visualizer (a picture of the learner's latest idea, shown in Flutter's margin under "The idea, as it stands")
 * and drawings (the learner writes "draw …": the diagram card gets its figure). Ported from the prototype's
 * askLead / askFig / drawDiagram (app/lantern/lantern.html L889-892, L841-844, L974-980); the prompts are copied
 * word for word.
 *
 * Every figure, the Visualizer's and a drawing's, goes through the same checks (the prototype filtered only the
 * Visualizer's): `leakFree` takes out each label with a number the board does not have, the caption loses each
 * sentence with such a number, `normFig` moves long labels into the caption, and a figure whose labels still touch a
 * shape or each other (`figIssues`) is not kept; a kept figure's labels sit where the lint placed them. A drawing that fails falls back to the board's own `autoFig`.
 */
import type { BoardNode, BoardState, Fig, FigEl, Op } from '../../shared/types'
import { autoFig } from '../render/figs'
import { trim } from '../pen/label'
import { boardText, problemText, stillOpen } from './board'
import { boardNumbers, figIssues, leadIdea, leakFree, normFig, worthDrawing } from './guards'
import { tidyLabelsLint } from './figlint'
import { DRAW_ASKED, DRAW_RULES, FIGFMT, OWN_WORDS } from './prompts'

/** L842: askFig adds this to the Visualizer's prompt */
export const SKIP_CLAUSE = '\nIf this idea has no structure worth drawing (a setup or import line, a definition of syntax, a bare fact, a few words), reply with only {"skip":true}.'

/** L858: the key a live picture is kept under: the card and the text it was drawn for */
export const liveKey = (n: BoardNode): string => 'i:' + n.id + ':' + (n.claim || n.text || '')

/** an idea that may get the Visualizer's picture: L889's filter (not struck, refuted, a counterexample, a check or
 *  red-penned), worth drawing (L854), and not a diagram (drawn on its own card) or an answer (never drawn, L959) */
export const mayLead = (n: BoardNode | undefined | null): boolean =>
  !!n && n.type === 'i' && n.kind !== 'diagram' && n.kind !== 'answer' && !n.struck && !n.refuted && n.kind !== 'counter' && n.kind !== 'check' && !n.redpen && worthDrawing(n)

/** the idea the Visualizer would draw now: the newest that may lead (a question, diagram, answer, counterexample or
 *  short line written since does not take the lead from it, as the ask may wait behind another picture) */
export const visualLead = (st: BoardState): string | null => leadIdea(st, mayLead)?.id ?? null

/** L974: what a "draw …" line asks for */
export const diagramDesc = (text: string): string => String(text).replace(/^(draw|sketch|diagram|picture)\s*(me|a|an|the)?\s*/i, '')

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/**
 * L889-892 with L842: the Visualizer's prompt for card `ideaId`, or null when it is not to be asked: the card is not
 * worth drawing (L854), it is not the newest idea that may lead (`visualLead`), it has a built-in picture (its own `fig`; Plan 3 brings
 * the rest of the prototype's ideaFig), or a live picture is already kept for its text.
 */
export function visualRequest(st: BoardState, ideaId: string): string | null {
  const n = st.nodes.get(ideaId)
  if (!n || !worthDrawing(n) || n.fig) return null
  if (visualLead(st) !== ideaId) return null
  if (st.liveFigs[liveKey(n)]) return null
  return 'You are the Visualizer on a learning board where a learner is discovering a solution themselves. Draw their latest idea as one small ink picture that sits under it on the board.\n' + DRAW_RULES +
    '\nProblem: "' + problemText(st) + '"\nThe idea (' + (n.kind || 'claim') + '): "' + trim(n.src || n.claim || n.text || '', 600) + '"\nBoard:\n' + boardText(st) + '\n' + stillOpen(st) +
    '\nReply with only JSON FIG, at most 250 wide, caption of one sentence saying what the picture shows.\n' + FIGFMT + SKIP_CLAUSE
}

/** L976: the prompt for a drawing the learner asked for on card `cardId` (the board leaves the card's own line out) */
export function drawRequest(st: BoardState, cardId: string, desc: string): string {
  return 'Draw this for a learner on an ink-on-paper learning board where they discover the answer themselves. Problem: "' + problemText(st) + '". Draw: "' + desc + '". ' + OWN_WORDS + ' ' + DRAW_ASKED +
    '\nBoard:\n' + boardText(st).split('\n').filter((l) => !l.startsWith('#' + cardId + ' ')).join('\n') + '\nReply with only JSON FIG.\n' + FIGFMT
}

/** a figure the checks kept, or why none was */
export type FigCheck = { fig: Fig } | { reason: string }

/** the caption keeps only its sentences whose numbers are all on the board (leakFree covers the labels) */
function captionFree(caption: string, have: Set<string>): string {
  const parts = caption.match(/[^.!?]+[.!?]*\s*/g) ?? []
  return parts.filter((s) => (s.match(/\d+/g) || []).every((x) => have.has(x))).join('').trim()
}

/**
 * A reply as a figure the board may show: a JSON object with a non-empty `els` list (w and h default to the
 * format's 260 × 170), its off-board numbers taken out (labels and caption sentences), long labels moved into the
 * caption, and no label touching a shape or another label. `{skip:true}` and anything else give a reason instead.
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
  if (!f.els.length) return { reason: 'every element had an off-board number' }
  const issues = figIssues(f)
  if (issues) return { reason: issues + ' label(s) touch a shape or a label' }
  // kept as the lint placed it (L267-276: each label stepped into clear space, one with nowhere clear left out, as
  // the prototype's figSVG drew it), so what is drawn is what was checked
  const els2 = tidyLabelsLint(f.els).filter((e) => !e._drop).map(({ _drop, ...e }) => e as FigEl)
  return { fig: { ...f, els: els2 } }
}

/**
 * L844: the Visualizer's reply for card `ideaId` → one `livefig` op under the card's key, or none: `{skip:true}`, a
 * reply that is not a figure, a figure that fails its checks, or a card that is gone.
 */
export function visualOps(reply: unknown, st: BoardState, ideaId: string, t = Date.now()): Op[] {
  const n = st.nodes.get(ideaId)
  if (!n) return []
  const c = checkFig(reply, st)
  return 'fig' in c ? [{ t, op: 'livefig', key: liveKey(n), fig: c.fig }] : []
}

/**
 * L977-978: a drawing's reply for diagram card `cardId` → one `fig` op (its caption, or what was asked for). A reply
 * that fails its checks (or no reply: `null`) falls back to the board's own figure for what was asked
 * (`autoFig`, an array drawn as cells), unless the card already shows one; else nothing.
 */
export function drawOps(reply: unknown, st: BoardState, cardId: string, t = Date.now()): Op[] {
  const n = st.nodes.get(cardId)
  if (!n || n.type !== 'i' || n.kind !== 'diagram') return []
  const desc = diagramDesc(n.text || '')
  const c = checkFig(reply, st)
  if ('fig' in c) return [{ t, op: 'fig', id: cardId, fig: { ...c.fig, caption: c.fig.caption || desc } }]
  if (n.fig) return []
  const f = autoFig(desc + ' ')
  return f ? [{ t, op: 'fig', id: cardId, fig: { ...f, caption: f.caption || desc } }] : []
}
