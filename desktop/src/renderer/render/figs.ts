/**
 * The built-in figure family: pictures the board draws without asking anyone. A port of the prototype's
 * (app/lantern/lantern.html) arrFig, gridFig, permFig, dictFig, autoFig (L298-321) and exampleData, mirrorFig,
 * shiftEls, memoFig, sortedFig, pairsFig, ideaFig (L793-830), checked against the prototype's own output on the Two Sum
 * example (tests/fixtures/figs-golden.json, made by scripts/gen-fig-golden.mjs). Pure: what one of them cannot draw
 * is null (no figure, never a crash).
 *
 * Plan 3 Task 2: these feed diagram cards (render/figof.ts picks one before Claude is asked); no picture is shown under
 * an idea any more.
 */
import type { BoardNode, BoardState, Fig, FigEl } from '../../shared/types'
import { plainText, problemText } from '../agents/board'

export interface ArrOpts { hl?: number[]; red?: number[]; arc?: string; ptr?: Array<[number, string]>; note?: string; caption?: string }

/** L298-306: an array as a row of cells with their indices; highlighted cells are inset (their thicker stroke stays
 *  inside the cell), `arc` joins the first two highlighted cells, `ptr` points at cells from below, `note` under it */
export function arrFig(v: Array<string | number>, o: ArrOpts = {}): Fig {
  const w = Math.min(32, Math.floor(214 / Math.max(1, v.length)))
  const h = 26, pad = 6, top = o.arc ? 40 : 6
  const els: FigEl[] = []
  v.forEach((x, i) => {
    // as the prototype: no `hl` / `red` at all without the option, else true or false
    const hl = o.hl ? o.hl.includes(i) : undefined, k = hl ? 1.6 : 0
    const r: FigEl = { t: 'rect', x: pad + i * w + k, y: top + k, w: w - 2 * k, h: h - 2 * k }
    if (hl !== undefined) r.hl = hl
    if (o.red) r.red = o.red.includes(i)
    els.push(r)
    const X = pad + i * w
    els.push({ t: 'text', x: X + w / 2, y: top + h / 2 + 4, s: x, anchor: 'middle', mono: 1 })
    els.push({ t: 'text', x: X + w / 2, y: top + h + 12, s: i, anchor: 'middle', dim: 1 })
  })
  let H = top + h + 16
  let W = pad * 2 + v.length * w
  if (o.arc && o.hl) {
    const [a, b] = o.hl
    const xa = pad + a * w + w / 2, xb = pad + b * w + w / 2
    els.push({ t: 'path', d: 'M' + xa + ' ' + (top - 6) + ' C' + xa + ' ' + (top - 28) + ' ' + xb + ' ' + (top - 28) + ' ' + xb + ' ' + (top - 6) })
    els.push({ t: 'text', x: (xa + xb) / 2, y: 11, s: o.arc, anchor: 'middle', italic: 1 })
  }
  if (o.ptr) {
    for (const [i, l] of o.ptr) {
      const X = pad + i * w + w / 2
      els.push({ t: 'arrow', x1: X, y1: H + 20, x2: X, y2: H + 2 })
      els.push({ t: 'text', x: X, y: H + 33, s: l, anchor: 'middle', italic: 1 })
    }
    H += 38
  }
  if (o.note) {
    els.push({ t: 'text', x: pad, y: H + 12, s: o.note, italic: 1 })
    H += 18
    W = Math.max(W, pad + o.note.length * 6.4)
  }
  const f: Fig = { w: W, h: H, els }
  if (o.caption !== undefined) f.caption = o.caption
  return f
}

/** L307-311: an n × n grid of pairs (i, j); the cells with j > i are ticked */
export function gridFig(n: number): Fig {
  const c = 15, o = 18
  const els: FigEl[] = []
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    els.push({ t: 'rect', x: o + j * c, y: o + i * c, w: c, h: c, dim: j <= i })
    if (j > i) els.push({ t: 'line', x1: o + j * c + 3, y1: o + i * c + c - 3, x2: o + j * c + c - 3, y2: o + i * c + 3 })
  }
  els.push({ t: 'text', x: o + (n * c) / 2, y: 11, s: 'j', anchor: 'middle', italic: 1 })
  els.push({ t: 'text', x: 7, y: o + (n * c) / 2 + 4, s: 'i', anchor: 'middle', italic: 1 })
  els.push({ t: 'text', x: o + n * c + 12, y: o + (n * c) / 2, s: (n * (n - 1)) / 2 + ' pairs', italic: 1 })
  els.push({ t: 'text', x: o + n * c + 12, y: o + (n * c) / 2 + 16, s: 'with i < j', dim: 1 })
  return { w: o + n * c + 90, h: o + n * c + 6, els }
}

/** L312-317: an array before and after sorting, each value's arrow to where it went (red: it moved) */
export function permFig(a: Array<string | number>, b: Array<string | number>): Fig {
  const w = 30, h = 24, pad = 44, y1 = 6, y2 = 74
  const els: FigEl[] = []
  a.forEach((x, i) => {
    els.push({ t: 'rect', x: pad + i * w, y: y1, w, h })
    els.push({ t: 'text', x: pad + i * w + w / 2, y: y1 + 16, s: x, anchor: 'middle', mono: 1 })
  })
  b.forEach((x, i) => {
    els.push({ t: 'rect', x: pad + i * w, y: y2, w, h })
    els.push({ t: 'text', x: pad + i * w + w / 2, y: y2 + 16, s: x, anchor: 'middle', mono: 1 })
  })
  a.forEach((x, i) => {
    const k = b.indexOf(x)
    els.push({ t: 'arrow', x1: pad + i * w + w / 2, y1: y1 + h + 3, x2: pad + k * w + w / 2, y2: y2 - 3, red: i !== k })
  })
  els.push({ t: 'text', x: 0, y: y1 + 16, s: 'before', dim: 1 })
  els.push({ t: 'text', x: 0, y: y2 + 16, s: 'sorted', dim: 1 })
  return { w: pad + a.length * w + 8, h: y2 + h + 4, els }
}

/** L318 */
export function dictFig(): Fig {
  return { ...memoFig({ nums: [2, 7, 11, 15], t: 9 }), caption: 'Each step asks the table, then writes itself in.' }
}

/** L319-321: the first array of 2–10 numbers in the text, drawn; "→ [i, j]" (and "target = t") marks the answer pair */
export function autoFig(text: string): Fig | null {
  const m = String(text).match(/\[([-\d\s,]+)\]/)
  if (!m) return null
  const v = m[1].split(',').map((s) => s.trim()).filter(Boolean)
  if (v.length < 2 || v.length > 10) return null
  const ans = String(text).match(/→\s*\[(\d+)\s*,\s*(\d+)\]/)
  const t = String(text).match(/target\s*=?\s*(-?\d+)/)
  return arrFig(v, ans ? { hl: [+ans[1], +ans[2]], arc: t ? v[+ans[1]] + ' + ' + v[+ans[2]] + ' = ' + t[1] : '' } : {})
}

/** the learner's example: the numbers every picture is drawn on */
export interface ExampleData { nums: number[]; t: number }

/** L793-796: the newest example card that is not struck (then the problem) with an array and `target = t` */
export function exampleData(st: BoardState): ExampleData | null {
  const src = st.order.map((id) => st.nodes.get(id)).filter((n): n is BoardNode => !!n && n.type === 'i' && n.kind === 'example' && !n.struck)
    .reverse().map((n) => n.text).concat([problemText(st)])
  for (const t of src) {
    const m = String(t).match(/\[([-\d\s,]+)\]/), g = String(t).match(/target\s*=\s*(-?\d+)/)
    if (m && g) {
      const nums = m[1].split(',').map((x) => +x.trim()).filter((x) => !isNaN(x))
      if (nums.length >= 2) return { nums: nums.slice(0, 7), t: +g[1] }
    }
  }
  return null
}

/** L797-805: the numbers on a line, mirrored around target / 2: each partner pair joined by an arc, a missing partner a dashed ring */
export function mirrorFig(d: ExampleData): Fig {
  const { nums, t } = d
  const parts = nums.map((x) => t - x), all = nums.concat(parts)
  const lo = Math.min(...all) - 1, hi = Math.max(...all) + 1
  const X = (v: number) => 12 + ((v - lo) / (hi - lo)) * 206
  const Y = 46
  const els: FigEl[] = []
  els.push({ t: 'line', x1: 6, y1: Y, x2: 224, y2: Y })
  const c = X(t / 2)
  els.push({ t: 'line', x1: c, y1: Y - 34, x2: c, y2: Y + 52, dash: 1, dim: 1 })
  els.push({ t: 'text', x: c, y: Y + 66, s: 'target / 2', anchor: 'middle', dim: 1 })
  const has = new Set(nums), drawn = new Set<string>()
  let lastX = -99, lift = 0
  nums.slice().sort((a, b) => a - b).forEach((x) => {
    const px = X(x)
    lift = px - lastX < 20 ? (lift ? 0 : 12) : 0
    lastX = px
    els.push({ t: 'dot', cx: px, cy: Y })
    els.push({ t: 'text', x: px, y: Y + 16 + lift, s: x, anchor: 'middle', mono: 1 })
  })
  nums.forEach((x) => {
    const p = t - x, k = Math.min(x, p) + '|' + Math.max(x, p)
    if (drawn.has(k)) return
    drawn.add(k)
    const a = X(x), b = X(p), m = (a + b) / 2
    if (has.has(p) && p !== x) els.push({ t: 'path', d: 'M' + a + ' ' + (Y - 5) + ' Q' + m + ' ' + Math.max(4, Y - 5 - Math.abs(a - b) * 0.5) + ' ' + b + ' ' + (Y - 5), hl: 1 })
    else if (p !== x) els.push({ t: 'circle', cx: b, cy: Y, r: 3.5, dash: 1, dim: 1 })
  })
  const pair = nums.find((x) => has.has(t - x) && t - x !== x)
  return {
    kind: 'mirror', w: 230, h: Y + 72, els,
    caption: 'Every $x$ has one partner, $target - x$, mirrored around ' + t + '/2.' + (pair != null ? ' Here ' + pair + ' and ' + (t - pair) + ' meet.' : '') +
      (nums.some((x) => !has.has(t - x)) ? ' Dashed rings are partners that aren’t there.' : '')
  }
}

/** L806-807: the elements moved right by dx (a path's every "x y" pair too) */
export function shiftEls(els: FigEl[], dx: number): FigEl[] {
  return els.map((e) => {
    const o = { ...e } as Record<string, unknown>
    for (const k of ['x', 'x1', 'x2', 'cx']) if (o[k] != null) o[k] = +(o[k] as number) + dx
    if (o.t === 'path' && o.d) o.d = String(o.d).replace(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g, (_m, x: string, y: string) => +x + dx + ' ' + y)
    return o as unknown as FigEl
  })
}

/** L809-816: one walk over the array remembering where each value was; the array, its pointer and the "seen" table
 *  (its last 3 entries) share one centre line, with the `seen` label hanging to the left of the box */
export function memoFig(d: ExampleData): Fig {
  const { nums, t } = d
  const seen: Array<[number, number]> = []
  let hit: [number, number] | null = null
  for (let i = 0; i < nums.length; i++) {
    const x = nums[i], j = seen.findIndex((e) => e[0] === t - x)
    if (j >= 0) { hit = [seen[j][1], i]; break }
    seen.push([x, i])
  }
  const i = hit ? hit[1] : nums.length - 1
  const f = arrFig(nums, { hl: hit || [], ptr: [[i, 'x = ' + nums[i]]] })
  const H = f.h + 10, rows = seen.slice(-3)
  const boxW = Math.max(60, rows.length * 58 + 8)
  const cells = nums.length * Math.min(32, Math.floor(214 / Math.max(1, nums.length)))
  const W = Math.max(cells + 12, boxW + 2 * 44), C = W / 2
  const els = shiftEls(f.els, C - (6 + cells / 2)), bx = C - boxW / 2
  els.push({ t: 'text', x: bx - 8, y: H + 16, s: 'seen', italic: 1, anchor: 'end' })
  els.push({ t: 'rect', x: bx, y: H + 1, w: boxW, h: 22 })
  rows.forEach((e, k) => els.push({ t: 'text', x: bx + 4 + k * 58 + 29, y: H + 16, s: e[0] + ' → ' + e[1], anchor: 'middle', mono: 1 }))
  return { kind: 'memo', w: W, h: H + 28, els, caption: 'One walk, remembering where each value was. At $x$ = ' + nums[i] + ' it asks the table for ' + (t - nums[i]) + (hit ? ', and finds it.' : '.') }
}

/** L817-818: the array sorted, L and R pointers at its ends, and how their sum compares with the target */
export function sortedFig(d: ExampleData): Fig {
  const s = d.nums.slice().sort((a, b) => a - b), L = s[0], R = s[s.length - 1], sum = L + R
  const { caption: _c, ...a } = arrFig(s, { ptr: [[0, 'L'], [s.length - 1, 'R']], note: L + ' + ' + R + (sum > d.t ? ' > ' : sum < d.t ? ' < ' : ' = ') + d.t })
  return { kind: 'sorted', ...a, caption: 'Sorted, two pointers squeeze in from both ends. (The positions move, though.)' }
}

/** L819: every pair i < j of (up to 5 of) the example's numbers */
export function pairsFig(d: ExampleData | null): Fig {
  const n = Math.min(5, d ? d.nums.length : 4)
  return { kind: 'pairs', ...gridFig(n), caption: 'Every pair $i < j$ once: ' + (n * (n - 1)) / 2 + ' checks here, about $n^2/2$ in general.' }
}

/**
 * L820-830: the built-in picture for a card, in the prototype's order: an example's own array ("Your example,
 * drawn."); a diagram that already has its figure: none; then, on the learner's example data only, code that keeps a
 * table (memo), nested loops or "every pair" (pairs), the words dict/hash/set/table/map (memo), "target − x",
 * complement or partner (mirror), sort (sorted). Anything else: null.
 */
export function ideaFig(st: BoardState, n: BoardNode | null | undefined): Fig | null {
  if (!n) return null
  const d = exampleData(st)
  const txt = String(n.type === 'q' ? n.claim || n.text : n.src || n.text)
  const low = plainText(txt).toLowerCase()
  if (n.type === 'i' && n.kind === 'example') {
    const f = autoFig(n.text)
    if (f) return { kind: 'example', ...f, caption: 'Your example, drawn.' }
  }
  if (n.type === 'i' && n.kind === 'diagram' && n.fig) return null
  if (!d) return null
  const code = n.type === 'i' && n.src
  const nested = !!code && /for[^\n]*\n(\s+)[^\n]*\n?[\s\S]*?\n\1\s+for\b|for[^\n]*:\s*\n\s+for\b/.test(n.src!)
  if (code && /\{\}|dict\(|set\(|seen|\bin\s+\w+\s*:/.test(n.src!) && !nested) return memoFig(d)
  if (nested || /every pair|all pairs|\bbinom\b|n\(n\s*-\s*1\)/.test(low)) return pairsFig(d)
  if (/\b(dict|hash|set|table|map)\b/.test(low)) return memoFig(d)
  if (/target\s*[-−]\s*x|complement|partner/.test(low)) return mirrorFig(d)
  if (/\bsort/.test(low)) return sortedFig(d)
  return null
}
