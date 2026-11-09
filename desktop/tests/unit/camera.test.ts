/**
 * The camera's move / no-move decision and its framing after a change (Task 0): use the space (centre what is framed),
 * never cut a card while there is room, stay close up on a big board, one correction while the layout settles.
 */
import { describe, it, expect } from 'vitest'
import { Camera, MARGIN, type Box, type FocusOpts, type KeepOut } from '../../src/renderer/motion/camera'
import { DOCK_GAP, keepOut } from '../../src/renderer/model/view'

const W = 1440
const H = 900
const KO: KeepOut = { top: 64, bottom: 140, right: 310 }
const AREA = { x: 0, y: KO.top, w: W - KO.right, h: H - KO.top - KO.bottom }
const AREA_C = [AREA.x + AREA.w / 2, AREA.y + AREA.h / 2]

const settle = (c: Camera) => { for (let i = 0; i < 1200 && c.step(1 / 120); i++); }
const union = (bs: Box[]): Box => {
  const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y))
  return { x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y }
}
/** the box on screen */
const onScreen = (c: Camera, b: Box) => {
  const p = c.worldToScreen(b.x, b.y)
  return { x: p.x, y: p.y, w: b.w * c.s, h: b.h * c.s }
}
const inside = (c: Camera, b: Box, m = 0) => {
  const r = onScreen(c, b)
  return r.x >= AREA.x + m - 1e-6 && r.y >= AREA.y + m - 1e-6 && r.x + r.w <= AREA.x + AREA.w - m + 1e-6 && r.y + r.h <= AREA.y + AREA.h - m + 1e-6
}
const centre = (c: Camera, b: Box) => {
  const r = onScreen(c, b)
  return [r.x + r.w / 2, r.y + r.h / 2]
}
/** a camera showing world (wx, wy) at the area centre at scale s */
const cam = (wx: number, wy: number, s = 1) => new Camera(W, H, { x: AREA_C[0] - wx * s, y: AREA_C[1] - wy * s, s })

/** a row of cards 220 × 90, 40 px apart, from x0 */
const row = (n: number, x0 = 0, y = 0): Box[] => Array.from({ length: n }, (_, i) => ({ x: x0 + i * 260, y, w: 220, h: 90 }))

function opts(cards: Box[], subject: Box, extra: Partial<FocusOpts> = {}): FocusOpts {
  return { minScale: 0.9, keepOut: KO, board: union(cards), subject, group: [subject], cards, cause: 'person', ...extra }
}

describe('Camera after a change: use the space', () => {
  it('Eric\'s first finding: the new card in view, the problem cut at the left while the board fits: one glide centres the whole board', () => {
    // a problem card at the left and three cards in a row: 1000 px wide, fits the 1130 px area at scale 1
    const cards = [{ x: -260, y: -60, w: 220, h: 120 }, ...row(3, 0, 0)]
    const board = union(cards)
    const subject = cards[3]
    // the camera sits so the newest card is in view but the problem is cut at the left
    const c = cam(subject.x - 200, 0, 1)
    expect(inside(c, subject)).toBe(true)
    expect(inside(c, cards[0])).toBe(false)
    c.focus(subject, opts(cards, subject))
    settle(c)
    for (const b of cards) expect(inside(c, b, MARGIN - 1)).toBe(true)
    const [cx, cy] = centre(c, board)
    expect(Math.abs(cx - AREA_C[0])).toBeLessThan(1)
    expect(Math.abs(cy - AREA_C[1])).toBeLessThan(1)
    expect(c.s).toBeLessThanOrEqual(1)
    expect(c.s).toBeGreaterThanOrEqual(0.9)
  })

  it('no move when the whole board (it fits) is already in view at a readable scale', () => {
    const cards = row(3)
    const c = cam(380, 45, 1)
    c.focus(cards[2], opts(cards, cards[2]))
    expect(c.step(1 / 120)).toBe(false)
  })

  it('Eric\'s second finding: a small board cut at the left with the right empty is centred, not zoomed', () => {
    const cards = [{ x: -400, y: -40, w: 260, h: 120 }, ...row(3, -100, 0)]
    const c = cam(400, 40, 1) // the left of the board is off-screen, a third of the right empty
    c.focus(cards[3], opts(cards, cards[3]))
    settle(c)
    expect(c.s).toBe(1)
    for (const b of cards) expect(inside(c, b, MARGIN - 1)).toBe(true)
    expect(Math.abs(centre(c, union(cards))[0] - AREA_C[0])).toBeLessThan(1)
  })

  it('a big board stays close up at scale 1 (never shrinks to fit more), the subject group in view, the view full', () => {
    // a 3000 × 2000 board of cards (Fermat's end)
    const cards: Box[] = []
    for (let y = 0; y < 2000; y += 160) cards.push(...row(11, 0, y))
    const subject = cards[60]
    const group = [subject, cards[59], cards[61], cards[49]]
    const c = cam(0, 0, 0.6)
    c.focus(union(group), { ...opts(cards, subject), group, around: [cards[0]] })
    settle(c)
    expect(c.s).toBeCloseTo(1, 6)
    for (const b of group) expect(inside(c, b)).toBe(true)
    // the view is full: cards reach every edge of the visible area (and run off it)
    const rs = cards.map((b) => onScreen(c, b))
    expect(rs.some((r) => r.x < AREA.x + 60)).toBe(true)
    expect(rs.some((r) => r.x + r.w > AREA.x + AREA.w - 60)).toBe(true)
    expect(rs.some((r) => r.y < AREA.y + 60)).toBe(true)
    expect(rs.some((r) => r.y + r.h > AREA.y + AREA.h - 60)).toBe(true)
  })

  it('a big board: the subject never ends under the top bar or the Pen', () => {
    const cards: Box[] = []
    for (let y = 0; y < 2000; y += 160) cards.push(...row(11, 0, y))
    const subject = cards[5] // the top row
    const c = cam(1500, 1000, 1)
    c.focus(subject, opts(cards, subject))
    settle(c)
    expect(inside(c, subject, MARGIN - 1)).toBe(true)
  })

  it('a big board with the subject group already in view does not move, though cards run off the edges', () => {
    const cards: Box[] = []
    for (let y = 0; y < 2000; y += 160) cards.push(...row(11, 0, y))
    const subject = cards[60]
    const c = cam(subject.x + 110, subject.y + 45, 1)
    c.focus(subject, opts(cards, subject))
    expect(c.step(1 / 120)).toBe(false)
  })

  it('a board that fits only with a narrower margin is still shown whole, at the readable scale', () => {
    // 1200 px wide: at 0.9 that is 1080 px, more than 1130 − 2·40 but inside 1130 − 2·12
    const cards = [{ x: 0, y: 0, w: 300, h: 120 }, { x: 900, y: 0, w: 300, h: 120 }]
    const c = cam(1500, 0, 1)
    c.focus(cards[1], opts(cards, cards[1]))
    settle(c)
    expect(c.s).toBeCloseTo(0.9, 6)
    for (const b of cards) expect(inside(c, b, 11)).toBe(true)
    expect(Math.abs(centre(c, union(cards))[0] - AREA_C[0])).toBeLessThan(1)
    // and it rests there: a later check finds it comfortable
    c.focus(cards[1], opts(cards, cards[1], { cause: 'settle' }))
    expect(c.step(1 / 120)).toBe(false)
  })

  it('a board too big to show whole: the problem and the subject\'s question come before the rest of its group', () => {
    // the subject between the problem and a nearer idea of the group: both together would not fit
    const P = { x: -600, y: 0, w: 300, h: 120 }
    const subject = { x: 0, y: 0, w: 220, h: 90 }
    const ideas = [subject, { x: 500, y: 0, w: 220, h: 90 }]
    const cards = [P, ...ideas]
    const c = cam(3000, 0, 1)
    c.focus(union([P, ...ideas]), { ...opts(cards, subject), group: [P, ...ideas], around: [P] })
    settle(c)
    expect(inside(c, P)).toBe(true)
    expect(inside(c, subject)).toBe(true)
  })

  it('a subject larger than the view shows its top-left part', () => {
    const subject: Box = { x: 0, y: 0, w: 3000, h: 2000 }
    const c = cam(5000, 5000, 1)
    c.focus(subject, opts([subject], subject))
    settle(c)
    const r = onScreen(c, subject)
    expect(r.x).toBeCloseTo(AREA.x + MARGIN, 3)
    expect(r.y).toBeCloseTo(AREA.y + MARGIN, 3)
  })
})

describe('Camera after a change: causes', () => {
  const cards = [{ x: -260, y: -60, w: 220, h: 120 }, ...row(3, 0, 0)]

  it('layout (a reshape, no new subject) on a board too big to show whole: no move while the subject is in view', () => {
    const big: Box[] = []
    for (let y = 0; y < 2000; y += 160) big.push(...row(11, 0, y))
    const subject = big[60]
    const c = cam(subject.x - 300, subject.y, 1) // the subject in view, off to the side
    c.focus(subject, opts(big, subject, { cause: 'layout' }))
    expect(c.step(1 / 120)).toBe(false)
  })

  it('layout: a reshape that leaves a board shown whole > 24 px off-centre re-centres it in one glide', () => {
    const subject = cards[3]
    const c = cam(380, 0, 1)
    c.focus(subject, opts(cards, subject))
    settle(c)
    // the reshape narrows the board from the right: its centre moves 50 px left of the area's
    const narrower = [...cards.slice(0, 3), { ...cards[3], x: cards[3].x - 100 }]
    c.focus(narrower[3], opts(narrower, narrower[3], { cause: 'layout' }))
    let peaks = 0, prev = 0, rising = false
    for (let i = 0; i < 600; i++) {
      const x0 = c.x
      c.step(1 / 120)
      const v = Math.abs(c.x - x0)
      if (v > prev) rising = true
      else if (rising && v < prev) { if (prev > 0.5) peaks++; rising = false } // (not the ≤ 0.3 px snap)
      prev = v
    }
    expect(peaks).toBe(1)
    expect(Math.abs(centre(c, union(narrower))[0] - AREA_C[0])).toBeLessThan(1)
  })

  it('layout: a board shown whole up to 24 px off-centre, a held camera, or a board too big to show whole: no re-centre', () => {
    const subject = cards[3]
    const c = cam(380, 0, 1)
    c.focus(subject, opts(cards, subject))
    settle(c)
    const nudged = [...cards.slice(0, 3), { ...cards[3], x: cards[3].x - 40 }] // centre 20 px off
    c.focus(nudged[3], opts(nudged, nudged[3], { cause: 'layout' }))
    expect(c.step(1 / 120)).toBe(false)
    const narrower = [...cards.slice(0, 3), { ...cards[3], x: cards[3].x - 100 }]
    c.userZoom(1.02, 500, 400)
    c.focus(narrower[3], opts(narrower, narrower[3], { cause: 'layout' }))
    expect(c.step(1 / 120)).toBe(false)
    // a big board, the subject in view, the board's centre far off: the close-up stays
    const big: Box[] = []
    for (let y = 0; y < 2000; y += 160) big.push(...row(11, 0, y))
    const d = cam(big[60].x + 110, big[60].y + 45, 1)
    d.focus(big[60], opts(big, big[60], { cause: 'layout' }))
    expect(d.step(1 / 120)).toBe(false)
  })

  it('a manual zoom holds the camera through agent, layout and settle changes', () => {
    const subject = cards[3]
    const c = cam(380, 0, 1)
    c.userZoom(0.8, 300, 300)
    const at = [c.x, c.y, c.s]
    for (const cause of ['auto', 'layout', 'settle', 'resize'] as const) {
      c.focus(subject, opts([...cards, { x: 3000, y: 0, w: 200, h: 90 }], subject, { cause }))
      expect(c.step(1 / 120)).toBe(false)
      expect([c.x, c.y, c.s]).toEqual(at)
    }
  })

  it('layout: the subject left the view: one glide back to it', () => {
    const subject = cards[3]
    const c = cam(-3000, 0, 1)
    c.focus(subject, opts(cards, subject, { cause: 'layout' }))
    settle(c)
    expect(inside(c, subject)).toBe(true)
  })

  it('settle: one correction glide after a change, never a second', () => {
    const subject = cards[3]
    const c = cam(subject.x + 110, 0, 1) // the subject in view, the problem cut
    // the change itself: framed (one glide)
    c.focus(subject, opts(cards, subject, { cause: 'person' }))
    settle(c)
    // the board re-wraps: a card now pokes out at the left — one correction
    const moved = [{ ...cards[0], x: cards[0].x - 60 }, ...cards.slice(1)]
    c.focus(subject, opts(moved, subject, { cause: 'settle' }))
    expect(c.step(1 / 120)).toBe(true)
    settle(c)
    const after = c.targetView
    // and again: no second correction (the subject is in view)
    const again = [{ ...cards[0], x: cards[0].x - 400 }, ...cards.slice(1)]
    c.focus(subject, opts(again, subject, { cause: 'settle' }))
    expect(c.targetView).toEqual(after)
    // the next change frames its own subject
    const next = { x: 2400, y: 0, w: 220, h: 90 }
    c.focus(next, opts([...again, next], next, { cause: 'person' }))
    expect(c.step(1 / 120)).toBe(true)
  })

  it('a manual pan holds the camera through agent and layout changes; the person\'s line off-screen takes it back once', () => {
    const subject = cards[3]
    const c = cam(subject.x + 110, 0, 1)
    c.userPan(-900, 0) // the subject leaves the view
    const at = [c.x, c.y, c.s]
    for (const cause of ['auto', 'layout', 'settle', 'resize'] as const) {
      c.focus(subject, opts(cards, subject, { cause }))
      expect(c.step(1 / 120)).toBe(false)
      expect([c.x, c.y, c.s]).toEqual(at)
    }
    c.focus(subject, opts(cards, subject, { cause: 'person' }))
    expect(c.userHold).toBe(false)
    settle(c)
    expect(inside(c, subject)).toBe(true)
  })

  it('a manual pan, then the person\'s line lands in view: the hold stays, no move', () => {
    const subject = cards[3]
    const c = cam(subject.x + 110, 0, 1)
    c.userPan(-20, 0)
    c.focus(subject, opts(cards, subject, { cause: 'person' }))
    expect(c.userHold).toBe(true)
    expect(c.step(1 / 120)).toBe(false)
  })

  it('resize: the same subject re-framed in one glide (when not held)', () => {
    const subject = cards[3]
    const c = cam(380, 0, 1)
    c.focus(subject, opts(cards, subject))
    settle(c)
    c.resize(1000, 800, false) // the stage re-frames when the new layout is back
    expect(c.step(1 / 120)).toBe(false)
    const ko = { ...KO, right: 310 }
    c.focus(subject, { ...opts(cards, subject, { cause: 'resize' }), keepOut: ko })
    settle(c)
    const r = onScreen(c, subject)
    expect(r.x + r.w).toBeLessThanOrEqual(1000 - ko.right)
  })

  it('home (an empty board): world 0, 0 at the centre of the visible area at scale 1', () => {
    const c = cam(2000, 900, 0.8)
    c.userPan(5, 5)
    c.home(KO)
    settle(c)
    const p = c.worldToScreen(0, 0)
    expect(p.x).toBeCloseTo(AREA_C[0], 3)
    expect(p.y).toBeCloseTo(AREA_C[1], 3)
    expect(c.s).toBeCloseTo(1, 6)
  })

  it('overview on and off: the whole board, then back to the exact previous view', () => {
    const big: Box[] = []
    for (let y = 0; y < 2000; y += 160) big.push(...row(11, 0, y))
    const c = cam(500, 300, 1)
    c.focus(big[3], opts(big, big[3]))
    settle(c)
    const before = [c.x, c.y, c.s]
    c.overview(true)
    settle(c)
    expect(inside(c, union(big))).toBe(true)
    c.overview(false)
    settle(c)
    expect(c.x).toBeCloseTo(before[0], 3)
    expect(c.y).toBeCloseTo(before[1], 3)
    expect(c.s).toBeCloseTo(before[2], 6)
  })

  it('pinch out after the overview continues from the current scale (P1 L81: it stuck at the scale it was pinched in to)', () => {
    // a board tall enough that the overview sits well below the person's usual range (0.25)
    const big: Box[] = []
    for (let y = 0; y < 5000; y += 160) big.push(...row(11, 0, y))
    const c = cam(500, 300, 1)
    c.focus(big[3], opts(big, big[3]))
    settle(c)
    c.overview(true)
    settle(c)
    const ov = c.s
    expect(ov).toBeLessThan(0.2)
    // pinch in from the overview scale, then back out: the zoom follows the fingers both ways
    c.userZoom(1.5, 600, 400)
    const inS = c.s
    expect(inS).toBeCloseTo(ov * 1.5, 6)
    c.userZoom(1 / 1.2, 600, 400)
    expect(c.s).toBeCloseTo(inS / 1.2, 6)
    c.userZoom(1 / 1.2, 600, 400)
    expect(c.s).toBeLessThan(inS / 1.2)
    // and no further out than the whole board (the overview's scale)
    for (let i = 0; i < 10; i++) c.userZoom(0.8, 600, 400)
    expect(c.s).toBeCloseTo(ov, 6)
    // no jump on the next pinch in
    const s0 = c.s
    c.userZoom(1.1, 600, 400)
    expect(c.s).toBeCloseTo(s0 * 1.1, 6)
  })
})

/**
 * Plan 3 Task 0: Flutter by the Pen (the dock). Nothing sits on the right any more: the board has the full width.
 * The bottom keep-out is the Pen plus the note line, and the open fold while earlier notes are open (the same for a
 * change and its settle pass, so a change with the fold open frames once; the dock only stores what it measures, so
 * opening the fold never moves the camera by itself).
 */
describe('Camera with the dock', () => {
  const FULL = { x: 0, y: 64, w: W, h: H - 64 - 140 }
  const fullInside = (c: Camera, b: Box, ko: KeepOut, m = 0) => {
    const r = onScreen(c, b)
    return r.x >= m - 1e-6 && r.y >= ko.top + m - 1e-6 && r.x + r.w <= W - m + 1e-6 && r.y + r.h <= H - ko.bottom - m + 1e-6
  }

  it('keepOut: no right keep-out; the bottom is the Pen plus the note line, and the open fold', () => {
    expect(keepOut(1440)).toEqual({ top: 64, bottom: 140, right: 0 })
    // a note line that reaches no higher than the old Pen keep-out: unchanged
    expect(keepOut(1440, { line: 112, open: 112 }).bottom).toBe(140)
    // a two-line note over a grown Pen (code): the line's top plus a small gap
    expect(keepOut(1440, { line: 180, open: 180 }).bottom).toBe(180 + DOCK_GAP)
    // the fold open: counted
    expect(keepOut(1440, { line: 112, open: 420 }).bottom).toBe(420 + DOCK_GAP)
    // narrow windows: the same
    expect(keepOut(700, { line: 150, open: 150 })).toEqual({ top: 64, bottom: 150 + DOCK_GAP, right: 0 })
  })

  it('a board as wide as the window (not left of 310 px any more) is shown whole and centred across the full width', () => {
    // a problem and four cards: 1260 px at scale 1 (> 1130 − 80, < 1440 − 80)
    const ko = keepOut(W)
    const cards = [{ x: -260, y: -60, w: 220, h: 120 }, ...row(4, 0, 0)]
    const board = union(cards)
    const c = cam(0, 0, 1)
    c.focus(cards[3], opts(cards, cards[3], { keepOut: ko }))
    settle(c)
    expect(c.s).toBeCloseTo(1, 6)
    for (const b of cards) expect(fullInside(c, b, ko, MARGIN - 1)).toBe(true)
    const [cx, cy] = centre(c, board)
    expect(Math.abs(cx - (FULL.x + FULL.w / 2))).toBeLessThan(1)
    expect(Math.abs(cy - (FULL.y + FULL.h / 2))).toBeLessThan(1)
  })

  it('a new card that would land under the note line or the Pen: one glide brings it clear of them', () => {
    const ko = keepOut(W, { line: 200, open: 200 })
    const cards: Box[] = []
    for (let y = 0; y < 2000; y += 160) cards.push(...row(11, 0, y))
    const subject = cards[60]
    // the subject's bottom 20 px into the dock
    const c = new Camera(W, H, { x: W / 2 - (subject.x + 110), y: H - 200 + 20 - (subject.y + subject.h), s: 1 })
    c.focus(subject, opts(cards, subject, { keepOut: ko }))
    expect(c.step(1 / 120)).toBe(true)
    settle(c)
    expect(fullInside(c, subject, ko, MARGIN - 1)).toBe(true)
    const r = onScreen(c, subject)
    expect(r.y + r.h).toBeLessThanOrEqual(H - 200 - DOCK_GAP + 1e-6)
  })

  it('a click on a note: one glide centres its card in the space above the dock, and holds there', () => {
    const ko = keepOut(W, { line: 120, open: 120 })
    const cards: Box[] = []
    for (let y = 0; y < 2000; y += 160) cards.push(...row(11, 0, y))
    const c = cam(0, 0, 1)
    c.focus(cards[0], opts(cards, cards[0], { keepOut: ko }))
    settle(c)
    c.lookAt(cards[100], ko, 0.9)
    settle(c)
    const [cx, cy] = centre(c, cards[100])
    expect(Math.abs(cx - W / 2)).toBeLessThan(1)
    expect(Math.abs(cy - (64 + (H - 64 - ko.bottom) / 2))).toBeLessThan(1)
    expect(c.userHold).toBe(true)
  })

  it('a change made with the fold open: one glide above the fold, and its settle pass does not move it again', () => {
    // a board shown whole; the fold is open (420 px from the bottom): the change frames it above the fold, and the
    // settle and reshape passes after it use the same area, so no second glide pulls it back under the fold
    const ko = keepOut(W, { line: 112, open: 420 })
    const cards = [{ x: -260, y: -60, w: 220, h: 120 }, ...row(3, 0, 0)]
    const c = cam(0, 300, 1)
    c.focus(cards[3], opts(cards, cards[3], { keepOut: ko }))
    let peaks = 0, moving = false
    for (let i = 0; i < 1200; i++) {
      const m = c.step(1 / 120)
      if (m && !moving) peaks++
      moving = m
      if (i === 400) {
        c.focus(cards[3], opts(cards, cards[3], { keepOut: ko, cause: 'settle' }))
        c.focus(cards[3], opts(cards, cards[3], { keepOut: ko, cause: 'layout' }))
      }
    }
    expect(peaks).toBe(1)
    const r = onScreen(c, union(cards))
    expect(r.y + r.h).toBeLessThanOrEqual(H - 420 - DOCK_GAP + 1e-6)
  })

  it('home: world 0, 0 at the centre of the full width above the dock', () => {
    const c = cam(400, 300, 0.8)
    c.home(keepOut(W))
    settle(c)
    const p = c.worldToScreen(0, 0)
    expect(p.x).toBeCloseTo(W / 2, 3)
    expect(p.y).toBeCloseTo(FULL.y + FULL.h / 2, 3)
  })
})

describe('the program column on the left (Plan 3 Task 4b): chrome, not a change', () => {
  const ko = (left: number): KeepOut => ({ top: 64, bottom: 140, right: 0, left })
  it('the keep-out takes the column: 320 open, 48 the rail, half the screen while writing, none without code', () => {
    expect(keepOut(W, null, 320).left).toBe(320)
    expect(keepOut(W, null, 48).left).toBe(48)
    expect(keepOut(W, null, W / 2).left).toBe(720)
    expect(keepOut(W).left ?? 0).toBe(0)
  })
  it('no move while the subject stays clear of the column; one glide that frames it when the column would cover it', () => {
    // a wide board, the subject at the right: opening the column leaves it in view, no move
    const cards = [...row(5, -900, 0)]
    const right = cards[4]
    const c = cam(right.x - 100, 0, 1)
    c.focus(right, { ...opts(cards, right, { keepOut: ko(0) }), board: undefined })
    settle(c)
    const before = { x: c.x, y: c.y, s: c.s }
    c.chromeChanged(ko(320))
    expect(c.step(1 / 120)).toBe(false)
    expect({ x: c.x, y: c.y, s: c.s }).toEqual(before)
    // the subject at the left edge: the column would cover it, one glide brings it out, clear of the column
    const leftCard = cards[0]
    const d = cam(leftCard.x + 300, 0, 1)
    d.focus(leftCard, { ...opts(cards, leftCard, { keepOut: ko(0) }), board: undefined, cause: 'auto' })
    settle(d)
    expect(d.worldToScreen(leftCard.x, 0).x).toBeLessThan(320)
    d.chromeChanged(ko(720))
    settle(d)
    expect(d.worldToScreen(leftCard.x, 0).x).toBeGreaterThanOrEqual(720)
  })
  it('never against the person\'s hold', () => {
    const cards = row(3, 0, 0)
    const c = cam(cards[0].x + 300, 0, 1)
    c.focus(cards[0], { ...opts(cards, cards[0], { keepOut: ko(0) }), board: undefined })
    settle(c)
    c.userPan(5, 0)
    const before = { x: c.x, y: c.y }
    c.chromeChanged(ko(720))
    expect(c.step(1 / 120)).toBe(false)
    expect({ x: c.x, y: c.y }).toEqual(before)
  })
})

describe('writing at half the screen (fix round 1): the subject framed in the right half, then one glide back', () => {
  const ko = (left: number): KeepOut => ({ top: 64, bottom: 140, right: 0, left })
  it('a board shown whole is framed again in the right half (one glide), and writing\'s end glides back to the view from before', () => {
    const cards = row(4, 0, 0)
    const sub = cards[3]
    const c = cam(500, 45, 1)
    c.focus(sub, { ...opts(cards, sub, { keepOut: ko(320) }) })
    settle(c)
    const before = { x: c.x, y: c.y, s: c.s }
    c.chromeFrame(ko(720))
    settle(c)
    // the subject (and as much of its group as fits) in the right half, readable: the board (1000 px) does not fit
    const r = onScreen(c, sub)
    expect(r.x).toBeGreaterThanOrEqual(720 + 30)
    expect(r.x + r.w).toBeLessThanOrEqual(W)
    expect(c.x).not.toBeCloseTo(before.x, 0)
    expect(c.s).toBeGreaterThanOrEqual(0.9 - 1e-9)
    c.chromeBack(ko(320))
    settle(c)
    expect(c.x).toBeCloseTo(before.x, 6)
    expect(c.y).toBeCloseTo(before.y, 6)
    expect(c.s).toBeCloseTo(before.s, 9)
  })
  it('no glide back after the person moved the camera or a new change framed', () => {
    const cards = row(4, 0, 0)
    const sub = cards[3]
    const c = cam(500, 45, 1)
    c.focus(sub, opts(cards, sub, { keepOut: ko(320) }))
    settle(c)
    c.chromeFrame(ko(720))
    settle(c)
    c.userPan(30, 0)
    const held = { x: c.x, y: c.y }
    c.chromeBack(ko(320))
    expect(c.step(1 / 120)).toBe(false)
    expect({ x: c.x, y: c.y }).toEqual(held)
  })
})
