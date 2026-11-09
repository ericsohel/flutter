/**
 * The board's own picture for a card, before anyone is asked (Plan 3 Task 2, "drawings are cards"). The prototype's
 * figOf (lantern.html L857) was `worthDrawing ? ideaFig || liveFig[key] : null` and drew it under the idea; here the
 * picture goes on a ◫ diagram card of its own, so a live picture is never looked up (old recordings keep their
 * `livefig` ops; they are not shown).
 *
 * - `figOf(st, n)`: for a diagram card, the built-in for what it asks to draw (`diagramFig`); for any other card, the
 *   prototype's rule: worth drawing (Plan 2's guard) and a built-in from the family (`ideaFig`). Null otherwise:
 *   then Claude may be asked (the Visualizer, or the drawing).
 * - Every built-in says what it is of (`about`): the array it draws, e.g. `array 2 7 11 15`. Two pictures with the
 *   same `about` are the same picture (agents/visual.ts updates it in place).
 */
import type { BoardNode, BoardState, Fig } from '../../shared/types'
import { worthDrawing } from '../agents/guards'
import { autoFig, exampleData, ideaFig } from './figs'

/** L974: what a "draw …" line asks for */
export const diagramDesc = (text: string): string => String(text).replace(/^(draw|sketch|diagram|picture)\s*(me|a|an|the)?\s*/i, '')

/** what a built-in picture of numbers is about */
export const arrayAbout = (nums: ReadonlyArray<string | number>): string => 'array ' + nums.map((x) => String(x).trim()).join(' ')

/** two `about`s name the same picture when they read the same, case and spacing aside */
export const sameAbout = (a: string | undefined, b: string | undefined): boolean =>
  !!a && !!b && a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ')

/** the numbers of the first array a text names (autoFig's reading) */
function firstArray(text: string): string[] | null {
  const m = String(text).match(/\[([-\d\s,]+)\]/)
  return m ? m[1].split(',').map((s) => s.trim()).filter(Boolean) : null
}

/** a family figure drawn on the example's numbers is about that array */
function onExample(st: BoardState, f: Fig): Fig {
  const d = exampleData(st)
  return d ? { ...f, about: arrayAbout(d.nums) } : f
}

/**
 * The built-in for a "draw …" card asking for `desc`: the array it names (autoFig, its caption what was asked for),
 * else the family figure its words name, drawn on the learner's example (ideaFig's word rules: a table, every pair,
 * partners, sorting). Null when none fits: then Claude draws it.
 */
export function diagramFig(st: BoardState, desc: string): Fig | null {
  const a = autoFig(desc + ' ')
  if (a) return { ...a, caption: a.caption || desc, about: arrayAbout(firstArray(desc + ' ')!) }
  const f = ideaFig(st, { id: '', type: 'i', kind: 'observation', text: desc, vis: true })
  return f ? onExample(st, f) : null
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
    return v ? { ...f, about: arrayAbout(v) } : f
  }
  return onExample(st, f)
}
