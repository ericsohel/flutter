import type { Kind, Link, Shape } from '../../shared/types'

/** What `localShape` and `against` need to know about an idea. */
export interface ShapeIdea { id: string; kind?: Kind; struck?: boolean; refuted?: boolean }

/** How far along a kind sits in a line of reasoning (prototype RANK). */
export const RANK: Partial<Record<Kind, number>> = {
  answer: 5, example: 0, observation: 1, diagram: 1, conjecture: 2, reframing: 2, attempt: 3, check: 4
}

/**
 * An idea on the failed side: struck, refuted, or a counterexample that names no target.
 * A counterexample that names its target is evidence; the target is what broke (prototype `against`).
 */
export function against(k: ShapeIdea, links: readonly Link[]): boolean {
  return !!k.struck || !!k.refuted || (k.kind === 'counter' && !links.some((l) => l.a === k.id && l.t === 'refutes'))
}

/**
 * The shape a question's ideas take when nobody chose one (port of the prototype's `localShape`).
 * `ideas` are the question's visible ideas, in the order written. `_q` is unused (the prototype read its ideas from it).
 */
export function localShape(_q: { id: string }, ks: readonly ShapeIdea[], links: readonly Link[]): Shape {
  const n = ks.length
  const ids = new Set(ks.map((k) => k.id))
  if (n < 2) return 'fan'
  if (ks.some((k) => against(k, links)) && ks.some((k) => !against(k, links))) return 'split'
  const kinds = new Set(ks.map((k) => k.kind))
  if (kinds.size === 1 || ks.filter((k) => k.kind === 'example').length >= Math.max(3, n * 0.6)) return 'stack'
  const rank = (k: ShapeIdea) => (k.kind ? RANK[k.kind] : undefined) ?? 2
  const inc = ks.every((k, i) => !i || rank(k) > rank(ks[i - 1]))
  if (inc || links.some((l) => ids.has(l.a) && ids.has(l.b) && (l.t === 'uses' || l.t === 'corrects'))) return 'chain'
  return 'fan'
}

/** What `sizeOf` reads from a node (a BoardNode fits). */
export interface SizedNode { type: 'P' | 'q' | 'i'; text: string; src?: string; open?: boolean; claim?: string }

/**
 * A DOM-free estimate of a card's size, so layout runs (and is tested) without measuring.
 * Text: w = min(262, 7.4·chars + 24), h = 23·ceil(7.4·chars/238) + 30.
 * Code: 19 px per line + 40, as wide as its longest line.
 */
export function sizeOf(n: SizedNode): { w: number; h: number } {
  if (n.src != null) {
    const lines = n.src.split('\n')
    const longest = Math.max(0, ...lines.map((l) => l.length))
    return { w: Math.min(262, 7.4 * longest + 24), h: 19 * lines.length + 40 }
  }
  const text = n.type === 'q' && n.open === false && n.claim ? n.claim : n.text
  const chars = text.length
  return { w: Math.min(262, 7.4 * chars + 24), h: 23 * Math.ceil((7.4 * chars) / 238) + 30 }
}
