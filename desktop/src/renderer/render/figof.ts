/**
 * The board's own picture for a card, before anyone is asked (Plan 3 Task 2, "drawings are cards"). The prototype's
 * figOf (lantern.html L857) was `worthDrawing ? ideaFig || liveFig[key] : null` and drew it under the idea; here the
 * picture goes on a ◫ diagram card of its own, so a live picture is never looked up (old recordings keep their
 * `livefig` ops; they are not shown).
 *
 * - `figOf(st, n)`: for a line, the prototype's rule: worth drawing (Plan 2's guard) and a built-in from the family
 *   (`ideaFig`); for a diagram card, `diagramFig` (the fallback when Claude cannot draw it). Null otherwise.
 * - `placedFig(st, desc)`: the figure a "draw …" card gets at once, only when it asks for nothing but data (an array);
 *   any more words ("as heights", "with pointers") go to Claude first, the built-in its fallback (taste sheet row 9;
 *   the prototype's drawDiagram, L909-913).
 * - Every built-in says what it is (`about`): its kind of figure and the data it is drawn on, e.g.
 *   `memo array 3 2 4`. Two pictures with the same `about` are the same picture (agents/visual.ts redraws it in
 *   place); a memo after the example's own array is another picture, so another card.
 * - Every built-in passes the same no-reveal guard as Claude's figures (`guardBuiltin`): labels and caption
 *   sentences with a number the board does not have go (an index label of the array drawn is allowed), and a picture
 *   never highlights, joins or names the answer pair of the learner's example unless the learner wrote it (`pairWritten`).
 */
import type { BoardNode, BoardState, Fig } from '../../shared/types'
import { boardNumbers, captionFree, figIssues, worthDrawing } from '../agents/guards'
import { autoFig, exampleData, ideaFig, memoFig, type ExampleData } from './figs'

/** L974: what a "draw …" line asks for */
export const diagramDesc = (text: string): string => String(text).replace(/^(draw|sketch|diagram|picture)\s*(me|a|an|the)?\s*/i, '')

/** what a built-in picture is: its kind of figure and the numbers it is drawn on */
export const aboutOf = (kind: string, nums: ReadonlyArray<string | number>): string =>
  (kind === 'array' ? '' : kind + ' ') + 'array ' + nums.map((x) => String(x).trim()).join(' ')

/** two `about`s name the same picture when they read the same, case and spacing aside */
export const sameAbout = (a: string | undefined, b: string | undefined): boolean =>
  !!a && !!b && a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ')

const ARRAY = /\[([-\d\s,]+)\]/

/** the numbers of the first array a text names (autoFig's reading) */
function firstArray(text: string): string[] | null {
  const m = String(text).match(ARRAY)
  return m ? m[1].split(',').map((s) => s.trim()).filter(Boolean) : null
}

/** a "draw …" that asks for nothing but data: an array, with at most the target, an answer pair (`→ [i, j]`) and a few
 *  plain words (the, array, list, nums, numbers, of, with, and, target) */
export function justData(desc: string): boolean {
  if (!ARRAY.test(desc)) return false
  const rest = String(desc)
    .replace(/\[[-\d\s,]*\]/g, ' ')
    .replace(/→|->/g, ' ')
    .replace(/\b(the|a|an|me|my|this|array|list|nums|numbers|of|with|and|target)\b/gi, ' ')
    .replace(/[-\d\s,.=:;]+/g, ' ')
    .trim()
  return rest === ''
}

/** values or indices of a pair, as the learner might write them */
const pairIn = (text: string, a: number, b: number): boolean => {
  const re = /\[\s*(-?\d+)\s*,\s*(-?\d+)\s*\]/g
  for (let m = re.exec(text); m; m = re.exec(text)) if ((+m[1] === a && +m[2] === b) || (+m[1] === b && +m[2] === a)) return true
  return false
}

/**
 * The learner has written the answer pair of their example (indices `i`, `j`, values `x`, `y`): an example, check or
 * answer card (shown, not struck) that gives `[i, j]` after an arrow (`→ [0, 1]`), or an answer card that names both
 * values or the indices. Until then a picture never shows which pair it is.
 */
export function pairWritten(st: BoardState, i: number, j: number, x: number, y: number): boolean {
  for (const n of st.nodes.values()) {
    if (n.type !== 'i' || !n.vis || n.struck || n.src != null) continue
    const t = String(n.text ?? '')
    if ((n.kind === 'example' || n.kind === 'check' || n.kind === 'answer') && /(→|->)\s*\[/.test(t) && pairIn(t.slice(t.search(/→|->/)), i, j)) return true
    if (n.kind === 'answer') {
      const nums = (t.match(/-?\d+/g) ?? []).map(Number)
      if ((nums.includes(x) && nums.includes(y) && (x !== y || nums.filter((v) => v === x).length > 1)) || pairIn(t, i, j)) return true
    }
  }
  return false
}

/** the first pair of the example that adds up to its target (indices and values), or null */
function answerPair(d: ExampleData): { i: number; j: number; x: number; y: number } | null {
  const seen = new Map<number, number>()
  for (let k = 0; k < d.nums.length; k++) {
    const want = d.t - d.nums[k]
    if (seen.has(want)) return { i: seen.get(want)!, j: k, x: want, y: d.nums[k] }
    seen.set(d.nums[k], k)
  }
  return null
}

/** the memo and mirror pictures with the answer pair taken out, when the learner has not written it */
function withoutAnswer(st: BoardState, f: Fig, d: ExampleData): Fig {
  const p = answerPair(d)
  if (!p || pairWritten(st, p.i, p.j, p.x, p.y)) return f
  if (f.kind === 'memo') {
    // the walk with nothing found: the pointer at the end, every value in the table, no pair, no target − x
    const m = memoFig({ nums: d.nums, t: NaN })
    return { ...m, caption: 'One walk, remembering where each value was.' }
  }
  if (f.kind === 'mirror') {
    // no arcs joining partners, no "Here x and y meet", and no dashed rings for missing partners either: which
    // numbers lack a ring would name the pair
    const els = f.els.filter((e) => !(e.t === 'path' && e.hl) && !(e.t === 'circle' && e.dash))
    const caption = (f.caption ?? '').replace(/\s*Here [^.]* meet\./, '').replace(/\s*Dashed rings are [^.]*\./, '')
    return { ...f, els, caption }
  }
  return f
}

/** how many cells the figure's array has: the most boxes on one row (a highlighted cell is inset by 1.6 px, so a row
 *  is boxes whose tops are within 2 px) */
function arrayCells(f: Fig): number {
  const ys = f.els.flatMap((e) => (e.t === 'rect' ? [e.y] : []))
  let best = 0
  for (const y of ys) best = Math.max(best, ys.filter((v) => Math.abs(v - y) <= 2).length)
  return best
}

/**
 * The no-reveal guard every built-in passes, as Claude's figures do (agents/visual.ts checkFig): a label with a
 * number the board does not have is left out (leakFree, except that an index into the figure's own cells is allowed), a
 * caption sentence with one goes, and a figure whose labels still touch is not drawn. `also`: words the learner is
 * writing that are not on the board yet (a "draw …" being typed or placed): their numbers count as written.
 */
export function guardBuiltin(f: Fig, st: BoardState, also = ''): Fig | null {
  const have = boardNumbers(st)
  for (const x of also.match(/\d+/g) ?? []) have.add(x)
  // an index into the figure's own array cells (0 … cells − 1: the array's index labels, the memo table's
  // `value → index`): the longest row of boxes, so a table box or a second row never counts as more cells
  const cells = arrayCells(f)
  const ok = (x: string) => have.has(x) || +x < cells
  const els = f.els.filter((e) => e.t !== 'text' || (String(e.s).match(/\d+/g) || []).every(ok))
  let g: Fig = { ...f, els }
  if (g.caption !== undefined) {
    const c = captionFree(g.caption, have)
    g = { ...g, caption: c }
    if (!c) delete g.caption
  }
  if (!g.els.length || figIssues(g)) return null
  return g
}

/**
 * The built-in for a "draw …" card asking for `desc`: the array it names (autoFig), else the family figure its words
 * name, drawn on the learner's example (ideaFig's word rules: a table, every pair, partners, sorting). Captioned with
 * what was asked, unless that was only the data. Guarded. Null when none fits.
 */
export function diagramFig(st: BoardState, desc: string): Fig | null {
  const a = autoFig(desc + ' ')
  if (a) {
    const f: Fig = { ...a, about: aboutOf('array', firstArray(desc + ' ')!) }
    if (justData(desc)) delete f.caption
    else f.caption = a.caption || desc
    return guardBuiltin(f, st, desc)
  }
  const d = exampleData(st)
  const f = ideaFig(st, { id: '', type: 'i', kind: 'observation', text: desc, vis: true })
  return f && d ? guardBuiltin({ ...withoutAnswer(st, f, d), about: aboutOf(f.kind ?? 'figure', d.nums) }, st, desc) : null
}

/** what a "draw …" card gets the moment it is placed (and the Pen's side panel shows): the built-in only when the
 *  learner asked for nothing but data; else nothing yet (Claude draws it, the built-in is the fallback) */
export function placedFig(st: BoardState, desc: string): Fig | null {
  return justData(desc) ? diagramFig(st, desc) : null
}

/** the board's own picture for card `n` (see the header), or null */
export function figOf(st: BoardState, n: BoardNode | null | undefined): Fig | null {
  if (!n || n.type !== 'i') return null
  if (n.kind === 'diagram') return diagramFig(st, diagramDesc(n.text))
  if (!worthDrawing(n)) return null
  const f = ideaFig(st, n)
  if (!f) return null
  if (f.kind === 'example') {
    const v = firstArray(n.text)
    return guardBuiltin(v ? { ...f, about: aboutOf('example', v) } : f, st)
  }
  const d = exampleData(st)
  if (!d) return null
  return guardBuiltin({ ...withoutAnswer(st, f, d), about: aboutOf(f.kind ?? 'figure', d.nums) }, st)
}
