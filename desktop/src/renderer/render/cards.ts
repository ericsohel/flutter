/**
 * The cards: one DOM element per visible node, with the prototype's markup (`problem`, `question`, `idea`).
 *
 * - Content (innerHTML) is rebuilt only when a node's content fields change; classes (struck, refuted, closed) are
 *   cheap and set on their own.
 * - Sizes come from a ResizeObserver (never read in the frame loop); a size change calls `onSize`, which asks for a
 *   layout.
 * - Motion: each card follows its layout target on a Spring2; `tick` writes `transform: translate3d() translate(-50%,-50%)` (the centre) only for cards
 *   whose drawn place changed, so an idle board writes nothing.
 * - A new card waits, hidden, until its first target, then appears there (spring initialised at the target) and
 *   fades in (the prototype's `ink` animation). A node that is hidden (folded) or gone fades out and is removed.
 */
import type { BoardNode, BoardState, Kind } from '../../shared/types'
import { isKind, isShape } from '../../shared/derive'
import { Spring2 } from '../motion/spring'
import { localShape } from '../layout/shapes'
import type { Box } from '../motion/camera'
import type { Placed } from './links'
import { esc, figHTML, rich } from './rich'
import { RUNNING, shownOut } from '../model/runs'
import { GLYPH } from './glyphs'
import { cardLine, codeName, programOf, type CardLine, type ProgramMode } from '../model/program'
import { redIndexes, redLines } from '../agents/redtest'

export { GLYPH }
const SHAPE_GLYPH = { fan: '⌒', chain: '⋯', stack: '≡', split: '∣' } as const
/** how long a hidden card takes to fade out before its element is removed (the prototype's .9 s) */
const FADE_MS = 900
/** a size change under this is rounding, not content: no new layout */
const SUBPX = 1
/**
 * The compositor hint (`will-change: transform`, from the stylesheet) while the board moves; none while it rests.
 * With the hint, Chromium keeps a card's raster through a zoom (and at a fractional place) and resamples it, so text
 * drawn at one camera scale went soft at another (Eric: "the code is a little blurry"). Without it a resting card is
 * drawn afresh at its final scale and place. Changing the hint repaints the card, so it changes a few cards a frame
 * (nearest the centre of the view first), never the whole board in one frame: with 101 cards, all at once cost a
 * dropped frame at the start of a glide (tests/e2e/crisp.spec.ts). At rest the cards in view lose it together, in
 * the first frame at rest: a few a frame, the text re-sharpened in a ripple from the centre out over up to 8 frames
 * (101 cards in the overview); together it is one quiet focus, and nothing moves in that frame
 * (tests/e2e/graphics.spec.ts). The cards out of view follow a few a frame.
 */
const HINTS_PER_FRAME = 12

interface Card {
  id: string
  el: HTMLElement
  /** the content fields last rendered (markup is rebuilt only when they change), the html and the class list */
  key: string
  html: string
  mcls: string
  cls: string
  /** measured border-box size (0 until the first ResizeObserver callback) */
  w: number
  h: number
  measured: boolean
  spring: Spring2 | null
  /** last written transform position (the card's centre), to skip unchanged writes */
  wx: number
  wy: number
  dirty: boolean
  /** whether the card has the compositor hint (the stylesheet's; none once `el.style.willChange` is 'auto') */
  hinted: boolean
}

/** the visible ideas of each question, in board order */
function ideasOf(st: BoardState): Map<string, BoardNode[]> {
  const m = new Map<string, BoardNode[]>()
  for (const id of st.order) {
    const n = st.nodes.get(id)
    if (!n || n.type !== 'i' || !n.vis || !n.parent) continue
    const a = m.get(n.parent)
    if (a) a.push(n)
    else m.set(n.parent, [n])
  }
  return m
}

/** everything markup() reads from a node (and its question's ideas) */
function contentKey(n: BoardNode, st: BoardState, ideas: BoardNode[], running: boolean, versOpen: boolean, line: CardLine | null, toLeft: boolean): string {
  const shape = n.type === 'q' && n.open !== false && ideas.length >= 2 ? n.shape ?? localShape(n, ideas, st.links) : ''
  return JSON.stringify([
    n.type, n.kind, n.text, n.src, n.out, n.err, n.open, n.claim, n.folded?.length, n.sig, n.struck, n.refuted, n.corrected, n.fig,
    n.shapeMine, shape, n.type === 'q' && st.phase === 'back', running, n.versions, versOpen && n.versions?.length, line,
    n.src != null ? redLines(st, n) : null, toLeft
  ])
}

const KW = new Set((
  'def return if elif else for while in not and or is None True False class import from as with try except finally raise ' +
  'lambda yield pass break continue global nonlocal assert del async await function const let var new this typeof ' +
  'instanceof null undefined true false of switch case default do'
).split(' '))

/** one line of code, highlighted as the gallery mockups do (lantern.html L1150, c-kw / c-num / c-cm): keywords,
 *  numbers and a trailing comment; strings stay plain ink */
export function hlLine(line: string): string {
  let out = ''
  let i = 0
  while (i < line.length) {
    const c = line[i]
    if (c === '#' || (c === '/' && line[i + 1] === '/')) {
      out += '<i class="c-cm">' + esc(line.slice(i)) + '</i>'
      break
    }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1
      while (j < line.length && line[j] !== c) j += line[j] === '\\' ? 2 : 1
      out += esc(line.slice(i, j + 1))
      i = j + 1
      continue
    }
    const m = /^[A-Za-z_$][\w$]*|^\d+(?:\.\d+)?/.exec(line.slice(i))
    if (m) {
      const w = m[0]
      out += /^\d/.test(w) ? '<b class="c-num">' + w + '</b>' : KW.has(w) ? '<b class="c-kw">' + w + '</b>' : esc(w)
      i += w.length
      continue
    }
    out += esc(c)
    i++
  }
  return out
}

/** `1 earlier version`, `N earlier versions` */
export const versionsLabel = (n: number): string => n + (n === 1 ? ' earlier version' : ' earlier versions')

/** a code card's earlier versions, opened inside it: each one's number, first line and how its run ended */
function versionsHTML(n: BoardNode, st: BoardState): string {
  return '<div class="vlist">' + (n.versions ?? []).map((id, i) => {
    const v = st.nodes.get(id)
    if (!v || v.src == null) return ''
    const first = v.src.split('\n').find((l) => l.trim()) ?? ''
    const out = v.out == null ? 'not run' : (v.out.split('\n').filter(Boolean).pop() ?? '')
    return '<div class="v"><span class="vn">v' + (i + 1) + '</span><code>' + hlLine(first) + '</code><span class="vo' + (v.err ? ' err' : '') + '">' + esc(out) + '</span></div>'
  }).join('') + '</div>'
}

/** a code card's lines, one span each; the red pen's lines underlined in red (`redl`, the prototype's L512) */
function codePre(src: string, red: string[]): string {
  const lines = src.split('\n')
  const at = redIndexes(lines, red)
  return '<pre>' + lines.map((l, i) => '<span' + (at.has(i) ? ' class="redl"' : '') + '>' + (hlLine(l) || ' ') + '</span>').join('') + '</pre>'
}

function sigHTML(ch: string | undefined): string {
  return ch ? '<i class="sig">' + esc(ch) + '</i>' : ''
}

/** the element's markup and classes (a port of the prototype's problem / question / idea). A code card has its
 *  `▶ run` link and its output line (empty until it ran; `running…` while it runs, the link waiting). Once the board's
 *  code is a program (Plan 3 Task 4b) a piece's card folds to one line (`line`): its name, its version and how its
 *  run ended; a click opens it in the program column. With no program, a piece's card has a quiet "move code to the
 *  left" (`toLeft`, shown on hover): the column opens anyway, the person's call */
export function markup(n: BoardNode, st: BoardState, ideas: BoardNode[], running = false, versOpen = false, line: CardLine | null = null, toLeft = false): { cls: string; html: string } {
  if (n.type === 'P') {
    return {
      cls: 'problem',
      html: '<span class="k"><span>The problem</span><span class="rs"></span></span><div class="tx" dir="auto">' + rich(n.text ?? '') + '</div>'
    }
  }
  if (n.type === 'q') {
    const open = n.open !== false
    const back = open && st.phase === 'back'
    let sub = ''
    if (!open) sub = 'claim · ' + (n.folded?.length ?? 0) + ' ideas folded'
    else if (back) sub = 'carried forward'
    let shp = ''
    if (open && ideas.length >= 2) {
      // derive drops unknown shapes; a value that got here another way shows no tag rather than markup
      const shape = n.shape ?? localShape(n, ideas, st.links)
      if (isShape(shape)) shp = '<span class="shp">' + SHAPE_GLYPH[shape] + ' ' + esc(shape) + (n.shapeMine ? ' · yours' : '') + '</span>'
    }
    return {
      cls: 'q' + (open ? '' : ' closed'),
      html:
        '<span class="ring"></span><span class="tx"><span class="qt" dir="auto">' + rich((open ? n.text : n.claim ?? n.text) ?? '') +
        '</span><span class="sub">' + esc(sub) + '</span>' + shp + '</span>' + sigHTML(back ? '>' : n.sig)
    }
  }
  const kind: Kind = isKind(n.kind) ? n.kind : 'observation'
  const text = n.text ?? ''
  const code = n.src != null
  const body = code && line
    ? '<button type="button" class="piece"><code>' + esc(line.name) + '</code> <i class="pv">v' + line.v + '</i>: <span class="st' +
      (line.err && !running ? ' err' : '') + '">' + esc(running ? RUNNING : line.status) + '</span></button>'
    : code
    ? codePre(n.src!, redLines(st, n)) +
      '<div class="acts"><button type="button" class="run"' + (running ? ' disabled' : '') + '>▶ run</button>' +
      '<button type="button" class="edit">edit</button>' +
      (n.versions?.length ? '<button type="button" class="vers' + (versOpen ? ' open' : '') + '">' + versionsLabel(n.versions.length) + '</button>' : '') +
      '</div>' + (versOpen && n.versions?.length ? versionsHTML(n, st) : '') +
      '<div class="out' + (n.err && !running ? ' err' : '') + '">' + esc(running ? RUNNING : n.out != null ? shownOut(n.out) : '') + '</div>' +
      (toLeft ? '<button type="button" class="toleft">move code to the left</button>' : '')
    : kind === 'diagram' ? '' : '<div class="tx" dir="auto">' + rich(text) + '</div>'
  const fig = n.fig
    ? figHTML(kind === 'diagram' ? { ...n.fig, caption: n.fig.caption || text } : n.fig, kind === 'counter', true)
    : kind === 'diagram' ? '<div class="dg"><div class="cap" dir="auto">' + rich(text) + '</div></div>' : ''
  return {
    cls: 'card ' + kind + (code ? ' code' : '') + (code && line ? ' line' : '') + (n.struck ? ' struck' : '') + (n.refuted ? ' refuted' : '') + (n.corrected ? ' corrected' : ''),
    html: '<span class="k"><i class="g">' + GLYPH[kind] + '</i>' + esc(kind) + '</span>' + body + fig + sigHTML(n.sig)
  }
}

export class BoardView {
  /** drawn places (spring positions, centres) and measured sizes of the placed cards, for the links */
  readonly positions = new Map<string, Placed>()
  /** a card's measured size changed (or a new card was measured): the layout must be asked again */
  onSize: (() => void) | null = null
  /** how often each card's layout target moved (≥ 0.5 px) after its first place: a test hook for the motion checks */
  readonly retargets = new Map<string, number>()
  /** true when the last tick wrote anything (the links must be redrawn) */
  drew = false
  private cards = new Map<string, Card>()
  /** the compositor hints: wanted on or off, and the cards still to change, nearest the view's centre first */
  private hintsOn = true
  private hintQueue: Card[] = []
  private hintAt = 0
  /** cards to change in the next step regardless of HINTS_PER_FRAME (the cards in view, at rest) */
  private hintBurst = 0
  private ro: ResizeObserver
  private byEl = new WeakMap<Element, Card>()
  /** the Pen's target question (drawn with a ring) */
  private selected: string | null = null
  /** the cards waiting on the Scribe (marked `tidying…`) */
  private tidy: ReadonlySet<string> = new Set()
  /** the diagram cards waiting on their drawing (marked `drawing…`) */
  private drawingIds: ReadonlySet<string> = new Set()
  /** the code cards running (their output line says `running…`) */
  private runningIds: ReadonlySet<string> = new Set()
  /** the state last rendered (a run's mark re-renders from it) */
  private last: BoardState | null = null
  /** cards offer no "move code to the left" (the demo) */
  noLeft = false
  /** where the board's code lives (the person's choice, else the rule) */
  private mode: ProgramMode = 'auto'
  /** the code cards whose earlier versions are open */
  private versOpen = new Set<string>()

  constructor(private root: HTMLElement) {
    this.ro = new ResizeObserver((entries) => {
      let changed = false
      for (const e of entries) {
        const c = this.byEl.get(e.target)
        if (!c) continue
        const b = e.borderBoxSize?.[0]
        const w = b ? b.inlineSize : e.contentRect.width
        const h = b ? b.blockSize : e.contentRect.height
        if (c.measured && Math.abs(w - c.w) < SUBPX && Math.abs(h - c.h) < SUBPX) continue
        this.setSize(c, w, h)
        changed = true
      }
      if (changed) this.onSize?.()
    })
  }

  render(st: BoardState, mode: ProgramMode = this.mode): void {
    this.last = st
    this.mode = mode
    const ideas = ideasOf(st)
    // the board's code is a program: its pieces' cards fold to one line each (their code is in the column)
    const prog = programOf(st, mode)
    const seen = new Set<string>()
    const touched: Card[] = []
    for (const id of st.order) {
      const n = st.nodes.get(id)
      if (!n || !n.vis) continue
      seen.add(id)
      let c = this.cards.get(id)
      if (!c) {
        const el = document.createElement('div')
        el.dataset.id = id
        c = { id, el, key: '', html: '', mcls: '', cls: '', w: 0, h: 0, measured: false, spring: null, wx: NaN, wy: NaN, dirty: true, hinted: true }
        this.cards.set(id, c)
        this.byEl.set(el, c)
        this.root.appendChild(el)
        this.ro.observe(el, { box: 'border-box' })
        touched.push(c)
        // made while the board rests: it loses the hint too, once drawn
        if (!this.hintsOn) this.hintQueue.push(c)
      }
      const ks = ideas.get(id) ?? []
      const run = this.runningIds.has(id)
      const vo = this.versOpen.has(id)
      const line = prog && n.src != null ? cardLine(prog, n) : null
      // no program: a piece's card can send its code to the left anyway (not on the demo or while a replay plays)
      const toLeft = !prog && !this.noLeft && n.src != null && !n.struck && codeName(n.src) !== null
      const key = contentKey(n, st, ks, run, vo, line, toLeft)
      if (key !== c.key) {
        c.key = key
        touched.push(c)
        const m = markup(n, st, ks, run, vo, line, toLeft)
        c.mcls = m.cls
        if (m.html !== c.html) {
          c.el.innerHTML = m.html
          c.html = m.html
        }
      }
      this.restyle(c)
    }
    for (const [id, c] of this.cards) if (!seen.has(id)) this.retire(c)
    // measure what was just written now (one read after all the writes), so the next layout never works from a size
    // the content has already outgrown: a card is not sent somewhere and then corrected a frame later
    for (const c of touched) this.measure(c)
  }

  private measure(c: Card): void {
    const w = c.el.offsetWidth
    const h = c.el.offsetHeight
    if (!w || !h) return
    if (c.measured && Math.abs(w - c.w) < SUBPX && Math.abs(h - c.h) < SUBPX) return
    this.setSize(c, w, h)
  }

  private setSize(c: Card, w: number, h: number): void {
    c.w = w
    c.h = h
    c.measured = true
    c.dirty = true
    const p = this.positions.get(c.id)
    if (p) { p.w = w; p.h = h }
  }

  /** mark the Pen's target (null: none) */
  select(id: string | null): void {
    if (id === this.selected) return
    const was = this.selected
    this.selected = id
    for (const x of [was, id]) {
      const c = x ? this.cards.get(x) : undefined
      if (c) this.restyle(c)
    }
  }

  /** mark the cards waiting on the Scribe: a quiet `tidying…` under each (drawn by CSS, outside the card's box, so
   *  its size and the layout never change) */
  setTidying(ids: ReadonlySet<string>): void {
    const was = this.tidy
    this.tidy = new Set(ids)
    for (const id of new Set([...was, ...ids])) {
      const c = this.cards.get(id)
      if (c) this.restyle(c)
    }
  }

  /** mark the diagram cards waiting on their drawing: a quiet `drawing…` under each (as `tidying…`) */
  setDrawing(ids: ReadonlySet<string>): void {
    const was = this.drawingIds
    this.drawingIds = new Set(ids)
    for (const id of new Set([...was, ...ids])) {
      const c = this.cards.get(id)
      if (c) this.restyle(c)
    }
  }

  /** mark the code cards running: their output line says `running…` (content: the card is measured again, as
   *  when the output lands) */
  setRunning(ids: ReadonlySet<string>): void {
    this.runningIds = new Set(ids)
    if (this.last) this.render(this.last)
  }

  /** open a code card's earlier versions inside it, or fold them again (content: the card is measured again) */
  toggleVersions(id: string): void {
    if (this.versOpen.has(id)) this.versOpen.delete(id)
    else this.versOpen.add(id)
    if (this.last) this.render(this.last)
  }

  private restyle(c: Card): void {
    const cls = 'n ' + c.mcls + (c.id === this.selected ? ' sel' : '') + (this.tidy.has(c.id) ? ' tidying' : '') + (this.drawingIds.has(c.id) ? ' drawing' : '') + (c.spring ? '' : ' wait')
    if (cls !== c.cls) {
      c.el.className = cls
      c.cls = cls
    }
  }

  /** layout targets (card centres, world px) */
  setTargets(t: ReadonlyMap<string, { x: number; y: number }>): void {
    for (const [id, p] of t) {
      const c = this.cards.get(id)
      if (!c || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue
      if (!c.spring) {
        c.spring = new Spring2(p.x, p.y)
        c.dirty = true
        this.restyle(c)
        this.positions.set(id, { x: p.x, y: p.y, w: c.w, h: c.h })
      } else {
        if (Math.hypot(p.x - c.spring.tx, p.y - c.spring.ty) >= 0.5) this.retargets.set(id, (this.retargets.get(id) ?? 0) + 1)
        c.spring.setTarget(p.x, p.y)
      }
    }
  }

  /** advance every card's spring; writes transforms only where the drawn place changed. True while any card moves */
  tick(dt: number): boolean {
    let moving = false
    this.drew = false
    for (const c of this.cards.values()) {
      const s = c.spring
      if (!s) continue
      if (s.step(dt)) moving = true
      // the card is anchored by its centre in CSS, so a size change moves nothing on screen
      const x = s.x
      const y = s.y
      if (!c.dirty && x === c.wx && y === c.wy) continue
      if (x !== c.wx || y !== c.wy) {
        c.el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%)'
        c.wx = x
        c.wy = y
      }
      c.dirty = false
      this.drew = true
      const p = this.positions.get(c.id)
      if (p) { p.x = s.x; p.y = s.y; p.w = c.w; p.h = c.h }
    }
    return moving
  }

  /** a test hook: where each placed card is heading (its layout target, world px) */
  targets(): Record<string, [number, number]> {
    const o: Record<string, [number, number]> = {}
    for (const [id, c] of this.cards) if (c.spring) o[id] = [c.spring.tx, c.spring.ty]
    return o
  }

  /** where each placed card is heading: its target centre and measured size (world px), for routing the links */
  targetPlaces(): Map<string, Placed> {
    const out = new Map<string, Placed>()
    for (const [id, c] of this.cards) if (c.spring) out.set(id, { x: c.spring.tx, y: c.spring.ty, w: c.w, h: c.h })
    return out
  }

  /** where a card is heading (its target box, world px), or null if it has no place yet */
  cardBox(id: string): Box | null {
    const c = this.cards.get(id)
    if (!c || !c.spring) return null
    return { x: c.spring.tx - c.w / 2, y: c.spring.ty - c.h / 2, w: c.w, h: c.h }
  }

  /** the measured size of a shown card, or null before it is measured */
  size(id: string): { w: number; h: number } | null {
    const c = this.cards.get(id)
    return c && c.measured ? { w: c.w, h: c.h } : null
  }

  /** retire every card (another board is shown) */
  clear(): void {
    for (const c of [...this.cards.values()]) this.retire(c)
    this.retargets.clear()
  }

  dispose(): void {
    this.ro.disconnect()
    for (const c of this.cards.values()) c.el.remove()
    this.cards.clear()
    this.positions.clear()
  }

  /**
   * The hint the cards should have: on while the board moves, off at rest. Changed a few cards a frame by `stepHints`,
   * those nearest world (cx, cy) (the centre of the view) first; at rest (off) the cards within (hw, hh) of it (the
   * view, in world px) all in the first step.
   */
  wantHints(on: boolean, cx: number, cy: number, hw = 0, hh = 0): void {
    if (on === this.hintsOn) return
    this.hintsOn = on
    const q: Array<[number, Card]> = []
    let burst = 0
    for (const c of this.cards.values()) {
      if (c.hinted === on) continue
      const d = c.spring ? Math.hypot(c.spring.x - cx, c.spring.y - cy) : Infinity
      if (!on && c.spring && Math.abs(c.spring.x - cx) < hw + c.w / 2 && Math.abs(c.spring.y - cy) < hh + c.h / 2) burst++
      q.push([d, c])
    }
    q.sort((a, b) => a[0] - b[0])
    this.hintQueue = q.map((e) => e[1])
    this.hintAt = 0
    this.hintBurst = burst
  }

  /** change the hint on up to HINTS_PER_FRAME cards; true while some are still waiting */
  stepHints(): boolean {
    const q = this.hintQueue
    let n = 0
    const most = Math.max(HINTS_PER_FRAME, this.hintBurst)
    this.hintBurst = 0
    while (this.hintAt < q.length && n < most) {
      const c = q[this.hintAt++]
      // gone since, or already right (a card made while the hints were off starts with the hint)
      if (this.cards.get(c.id) !== c || c.hinted === this.hintsOn) continue
      c.el.style.willChange = this.hintsOn ? '' : 'auto'
      c.hinted = this.hintsOn
      n++
    }
    if (this.hintAt >= q.length && q.length) { this.hintQueue = []; this.hintAt = 0 }
    return this.hintAt < this.hintQueue.length
  }

  private retire(c: Card): void {
    this.cards.delete(c.id)
    // a fading card keeps the stylesheet's hint
    c.el.style.willChange = ''
    this.positions.delete(c.id)
    this.ro.unobserve(c.el)
    // no longer a card (`.n`): it fades where it is, then goes
    c.el.className = c.cls.replace(/^n /, 'gone ')
    c.el.removeAttribute('data-id')
    setTimeout(() => c.el.remove(), FADE_MS)
  }
}
