/**
 * The camera's move / no-move decision and its framing after a change (Task 0): use the space (centre what is framed),
 * never cut a card while there is room, stay close up on a big board, one correction while the layout settles.
 */
import { describe, it, expect } from 'vitest'
import { Camera, MARGIN, type Box, type FocusOpts, type KeepOut } from '../../src/renderer/motion/camera'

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
})

/**
 * Task 9, Eric's choice: Flutter's margin floats over the board's right edge. Only the subject (the newest card) is
 * kept clear of its 310 px; the rest of the board may run under it, so a big board keeps its close-up look. A board
 * that fits left of the notes is centred there.
 */
describe('Camera with the floating margin', () => {
  const KF: KeepOut = { top: 64, bottom: 140, right: 0, float: 310 }
  const FULL = { x: 0, y: KF.top, w: W, h: H - KF.top - KF.bottom }
  const big = () => {
    const cards: Box[] = []
    for (let y = 0; y < 2000; y += 160) cards.push(...row(11, 0, y))
    return cards
  }
  const fopts = (cards: Box[], subject: Box, extra: Partial<FocusOpts> = {}) => opts(cards, subject, { keepOut: KF, ...extra })

  it('a board that fits left of the notes is centred in the space left of them', () => {
    const cards = [{ x: -260, y: -60, w: 220, h: 120 }, ...row(3, 0, 0)]
    const board = union(cards)
    const c = cam(900, 0, 1)
    c.focus(cards[3], fopts(cards, cards[3]))
    settle(c)
    expect(inside(c, board)).toBe(true)
    const [cx, cy] = centre(c, board)
    expect(Math.abs(cx - AREA_C[0])).toBeLessThan(1)
    expect(Math.abs(cy - AREA_C[1])).toBeLessThan(1)
  })

  it('a big board stays close up and runs under the notes; the subject is clear of them', () => {
    const cards = big()
    const subject = cards[60]
    const group = [subject, cards[59], cards[61], cards[49]]
    const c = cam(0, 0, 0.6)
    c.focus(union(group), { ...fopts(cards, subject), group, around: [cards[0]] })
    settle(c)
    expect(c.s).toBeCloseTo(1, 6)
    expect(inside(c, subject, MARGIN - 1)).toBe(true)
    // the board fills the whole width: cards run on under the margin
    const rs = cards.map((b) => onScreen(c, b))
    expect(rs.some((r) => r.x + r.w > W - 310 + 60 && r.x < W)).toBe(true)
    expect(rs.some((r) => r.x < FULL.x + 60)).toBe(true)
  })

  it('a big board whose new card lands under the notes: one glide brings it clear of them', () => {
    const cards = big()
    const subject = cards[60]
    // the subject in the full width, but under the margin
    const c = new Camera(W, H, { x: W - 200 - (subject.x + subject.w) , y: AREA_C[1] - (subject.y + 45), s: 1 })
    expect(onScreen(c, subject).x + subject.w).toBeGreaterThan(W - 310)
    c.focus(subject, fopts(cards, subject))
    expect(c.step(1 / 120)).toBe(true)
    settle(c)
    expect(inside(c, subject, MARGIN - 1)).toBe(true)
    expect(c.s).toBeCloseTo(1, 6)
  })

  it('a big board with the subject clear of the notes (others under them) does not move', () => {
    const cards = big()
    const subject = cards[60]
    const c = cam(subject.x + 110, subject.y + 45, 1)
    c.focus(subject, fopts(cards, subject))
    expect(c.step(1 / 120)).toBe(false)
  })

  it('a big board: the subject clear of the notes and part of its group under them: no move', () => {
    const cards = big()
    const subject = cards[60]
    const group = [subject, cards[61]] // the next card, to the right, under the notes
    const c = new Camera(W, H, { x: W - 310 - 60 - (subject.x + subject.w), y: AREA_C[1] - (subject.y + 45), s: 1 })
    expect(onScreen(c, cards[61]).x + 220).toBeGreaterThan(W - 310)
    c.focus(union(group), { ...fopts(cards, subject), group })
    expect(c.step(1 / 120)).toBe(false)
  })

  it('a board too big for the space left of the notes leads with the problem and the subject\'s group there', () => {
    // a problem at the left and six cards in a row: 1820 px, wider than 1130 at 0.9; the subject is the last card
    const cards = [{ x: -260, y: -60, w: 220, h: 120 }, ...row(6, 0, 0)]
    const subject = cards[6]
    const c = cam(0, 0, 1)
    c.focus(subject, fopts(cards, subject, { around: [cards[0]], group: [subject, cards[5]] }))
    settle(c)
    expect(inside(c, subject, MARGIN - 1)).toBe(true)
    expect(c.s).toBeGreaterThanOrEqual(0.9 - 1e-9)
  })

  // the ruling on Task 9's concern 1: a board too wide for the space left of the notes but that fits the window at
  // the readable scale is framed whole across the window, running under the notes, its subject clear of them
  const inWindow = (c: Camera, b: Box, m = 0) => {
    const r = onScreen(c, b)
    return r.x >= m - 1e-6 && r.y >= FULL.y + m - 1e-6 && r.x + r.w <= W - m + 1e-6 && r.y + r.h <= FULL.y + FULL.h - m + 1e-6
  }
  it('a board that fits the window but not the space left of the notes: whole in the window, the subject clear', () => {
    // a problem and four cards: 1260 px at scale 1 (> 1130 − 80, < 1440 − 80); the subject the card before the last
    const cards = [{ x: -260, y: -60, w: 220, h: 120 }, ...row(4, 0, 0)]
    const board = union(cards)
    expect(board.w).toBe(1260)
    const subject = cards[3]
    const c = cam(0, 0, 1)
    c.focus(subject, fopts(cards, subject, { around: [cards[0]], group: [subject, cards[4]] }))
    settle(c)
    expect(c.s).toBeGreaterThanOrEqual(0.9 - 1e-9)
    for (const b of cards) expect(inWindow(c, b, 12)).toBe(true)
    expect(inside(c, subject, 12)).toBe(true)
    // nothing cut at the left while cards run under the notes on the right
    expect(onScreen(c, cards[0]).x).toBeGreaterThanOrEqual(12 - 1e-6)
  })

  it('… with the subject at the left: centred in the window, the right running under the notes', () => {
    const cards = [{ x: -260, y: -60, w: 220, h: 120 }, ...row(4, 0, 0)]
    const subject = cards[1]
    const c = cam(0, 0, 1)
    c.focus(subject, fopts(cards, subject, { around: [cards[0]], group: [subject] }))
    settle(c)
    for (const b of cards) expect(inWindow(c, b, 12)).toBe(true)
    expect(inside(c, subject, MARGIN - 1)).toBe(true)
    const r0 = onScreen(c, cards[0]), r4 = onScreen(c, cards[4])
    expect(Math.abs((r0.x + r4.x + r4.w) / 2 - W / 2)).toBeLessThan(1)
    expect(r4.x + r4.w).toBeGreaterThan(W - 310)
  })

  it('a board whole only with its subject in the margin\'s fade: whole, the subject short of the notes\' text', () => {
    // 1236 px wide, the subject the rightmost card: whole at 0.9 only if the subject reaches 28 px into the 40 px fade
    const cards = [{ x: -260, y: -60, w: 220, h: 120 }, { x: 0, y: 0, w: 220, h: 90 }, { x: 260, y: 0, w: 220, h: 90 }, { x: 756, y: 0, w: 220, h: 90 }]
    const KFF: KeepOut = { ...KF, fade: 40 }
    const subject = cards[3]
    const c = cam(0, 0, 1)
    c.focus(subject, fopts(cards, subject, { keepOut: KFF, around: [cards[0]], group: [subject] }))
    settle(c)
    expect(c.s).toBeGreaterThanOrEqual(0.9 - 1e-9)
    for (const b of cards) expect(inWindow(c, b, 12)).toBe(true)
    const r = onScreen(c, subject)
    expect(r.x + r.w).toBeGreaterThan(W - 310 - 12)
    expect(r.x + r.w).toBeLessThanOrEqual(W - 310 + 40 - 12 + 1e-6)
    // without the fade it cannot stay whole: the subject clear of the margin, the left cut
    const d = cam(0, 0, 1)
    d.focus(subject, fopts(cards, subject, { around: [cards[0]], group: [subject] }))
    settle(d)
    expect(inside(d, subject, 12 - 1e-6)).toBe(true)
  })

  it('a board that fits the window only if the subject sits under the notes: the subject clear, the left cut least', () => {
    // 1380 px wide at 1 (fits 1440 − 24 tightly), the subject the last card: clearing it needs a shift of ~280 px
    const cards = [{ x: -260, y: -60, w: 220, h: 120 }, ...row(5, -100, 0)]
    const subject = cards[5]
    const c = cam(0, 0, 1)
    c.focus(subject, fopts(cards, subject, { around: [cards[0]], group: [subject] }))
    settle(c)
    expect(inside(c, subject, 12 - 1e-6)).toBe(true)
    expect(c.s).toBeGreaterThanOrEqual(0.9 - 1e-9)
  })

  it('a held camera: the person\'s line under the notes takes it back (it is off-screen for them)', () => {
    const cards = big()
    const subject = cards[60]
    const c = new Camera(W, H, { x: W - 150 - (subject.x + subject.w), y: AREA_C[1] - (subject.y + 45), s: 1 })
    c.userPan(1, 0)
    c.focus(subject, fopts(cards, subject, { cause: 'auto' }))
    expect(c.step(1 / 120)).toBe(false)
    c.focus(subject, fopts(cards, subject, { cause: 'person' }))
    settle(c)
    expect(inside(c, subject, MARGIN - 1)).toBe(true)
  })

  it('home: world 0, 0 at the centre of the space left of the notes', () => {
    const c = cam(400, 300, 0.8)
    c.home(KF)
    settle(c)
    const p = c.worldToScreen(0, 0)
    expect(p.x).toBeCloseTo(AREA_C[0], 3)
    expect(p.y).toBeCloseTo(AREA_C[1], 3)
  })

  it('a click on a note: one glide centres its card left of the notes, at a readable scale, and holds there', () => {
    const cards = big()
    const c = cam(0, 0, 1)
    c.focus(cards[0], fopts(cards, cards[0]))
    settle(c)
    const card = cards[100]
    c.lookAt(card, KF, 0.9)
    settle(c)
    const [cx, cy] = centre(c, card)
    expect(Math.abs(cx - AREA_C[0])).toBeLessThan(1)
    expect(Math.abs(cy - AREA_C[1])).toBeLessThan(1)
    expect(c.userHold).toBe(true)
    // an agent change after it does not move the camera
    c.focus(cards[1], fopts(cards, cards[1], { cause: 'auto' }))
    expect(c.step(1 / 120)).toBe(false)
  })
})
