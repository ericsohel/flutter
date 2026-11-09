/**
 * The Shape agent: it chooses only the shape and reading order of the ideas under one question; it never changes,
 * judges or adds an idea. Ported from the prototype's `askShape` (app/lantern/lantern.html L447-461); the prompt is
 * copied word for word (L450-453) and the guards are L457-459.
 *
 * As the Scribe's, the reply is checked whole: `shapeOps` gives one `shape` op, or nothing.
 */
import type { BoardNode, BoardState, Op, Shape } from '../../shared/types'
import { isShape } from '../../shared/derive'
import { against as failed } from '../layout/shapes'
import { trim } from '../pen/label'
import { OWN_WORDS } from './prompts'

/** the visible ideas written under question `qid`, in the order written (the prototype's ideasOf) */
export function ideasOf(st: BoardState, qid: string): BoardNode[] {
  const out: BoardNode[] = []
  for (const id of st.order) {
    const n = st.nodes.get(id)
    if (n && n.type === 'i' && n.vis && n.parent === qid) out.push(n)
  }
  return out
}

/** L447: whether the Shape agent may be asked about `qid`: an open question, at least 2 ideas, a shape the person
 *  did not choose */
export function shapeEligible(st: BoardState, qid: string): boolean {
  const q = st.nodes.get(qid)
  return !!q && q.type === 'q' && !!q.open && !q.shapeMine && ideasOf(st, qid).length >= 2
}

/** L449-453, verbatim: the question, its ideas in the order written (with what failed and what their code printed)
 *  and the links between them */
export function shapeRequest(st: BoardState, qid: string): string {
  const q = st.nodes.get(qid)
  const ks = ideasOf(st, qid)
  const ids = new Set(ks.map((k) => k.id))
  const lines = ks.map((k) => '#'+k.id+' '+k.kind+(k.struck?' (struck out)':'')+(k.refuted?' (refuted)':'')+(k.redpen?' (red-penned)':'')+': '+trim(k.src||k.text||'',160)+(k.src?(k.out?'\n   it ran and printed: '+trim(k.out.replace(/\n/g,' | '),160):'\n   (not run yet)'):'')).join('\n')
  const rl = st.links.filter((L) => ids.has(L.a) && ids.has(L.b)).map((L) => '#'+L.a+' '+L.t+' #'+L.b).join('\n') || 'none'
  return 'You arrange the ideas under one question on a learning board, so the learner sees the structure of their own thinking at a glance. You choose only the shape and order; you never change, judge or add ideas. '+OWN_WORDS+'\n'+
    'Shapes: fan (separate, independent tries), chain (each idea builds on the previous one; give the reading order), stack (parallel cases of the same kind to compare), split (two sides: what holds up vs what was refuted, struck out or failed; list the "against" ids: only ideas marked (refuted), (struck out) or (red-penned), or counterexamples; never a card whose output is correct).\n'+
    'Question: "'+(q?.text||'')+'"\nIdeas, in the order written:\n'+lines+'\nLinks between them:\n'+rl+
    '\nReply with only JSON: {"shape":"fan|chain|stack|split","order":["id",...],"against":["id",...],"why":"at most 8 words"}. Use only the ids above, without #.'
}

const same = (a: readonly string[] | undefined, b: readonly string[] | undefined): boolean => (a ?? []).join(',') === (b ?? []).join(',')

/**
 * L457-459: the checked reply as ops (one `shape`, or none).
 *  - an unknown shape, a reply that is not an object, or a question that may not be asked about: nothing;
 *  - `split` with no idea on the failed side (struck, refuted, red-penned, or a counterexample naming no target)
 *    becomes `chain`;
 *  - `order` keeps only ids of the question's ideas, `against` only those that truly failed (trial 7: correct code
 *    put on the against side), and only for a split;
 *  - a reply that changes nothing the question already shows gives nothing.
 * (The prototype's `why` caption has no op to live in; it is not kept.)
 */
export function shapeOps(reply: unknown, st: BoardState, qid: string, t: number = Date.now()): Op[] {
  if (!reply || typeof reply !== 'object' || Array.isArray(reply) || !shapeEligible(st, qid)) return []
  const r = reply as { shape?: unknown; order?: unknown; against?: unknown }
  if (!isShape(r.shape)) return []
  const ks = ideasOf(st, qid)
  const ids = new Set(ks.map((k) => k.id))
  const fails = (k: BoardNode) => failed(k, st.links) || !!k.redpen
  const shape: Shape = r.shape === 'split' && !ks.some(fails) ? 'chain' : r.shape
  const clean = (a: unknown): string[] => (Array.isArray(a) ? a.map((x) => String(x).replace(/^#/, '')).filter((x) => ids.has(x)) : [])
  const order = clean(r.order)
  const against = shape === 'split' ? clean(r.against).filter((id) => fails(st.nodes.get(id)!)) : []
  const q = st.nodes.get(qid)!
  if (q.shape === shape && same(q.order, order) && same(q.against, against)) return []
  return [{ t, op: 'shape', q: qid, shape, order, against }]
}
