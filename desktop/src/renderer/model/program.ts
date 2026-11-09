/**
 * The program (Plan 3 Task 4b, app/living/DECISIONS.md "Code"): small problems keep code on the board; when the pieces
 * make a program, a column on the left holds every piece. All of it is derived from the board's code cards and their
 * versions: nothing here is stored.
 *  - A piece is a named piece of code (`def score`, `function valid`, `const play = (…) =>`): every code card with that
 *    name, and the earlier versions folded behind them, are its versions, oldest first. Code with no name (a loose
 *    `for` loop, a `print`) is not a piece: it stays a code card on the board.
 *  - Pieces run together: code that calls other pieces runs with their newest definitions before it (`withPieces`).
 *  - `makesProgram` is Eric's open question (a): "a third piece, or one piece calling another". It is the one place
 *    that rule lives.
 */
import type { BoardNode, BoardState } from '../../shared/types'
import { langOf } from '../../shared/derive'
import { pieceName } from '../pen/editor'

export interface PieceVersion { id: string; src: string; out?: string; err?: boolean; struck?: boolean }
export interface Piece {
  name: string
  /** the newest version's card (the newest not struck by the red pen, else the newest) */
  id: string
  /** its number (1-based, oldest first) */
  v: number
  /** every version, oldest first */
  versions: PieceVersion[]
  /** the other pieces its newest version calls */
  calls: string[]
}
export interface Program {
  pieces: Piece[]
  /** the piece that calls the others and is called by none, else the newest piece */
  name: string
  /** the latest run on the board among the pieces' cards */
  last: { id: string; name: string; v: number; out: string; err: boolean } | null
}
/** code about to be placed: its source, and the card it edits (null: a new card) */
export interface Pending { src: string; editing: string | null }

/** the piece's name, or null for code with no name */
export function codeName(src: string): string | null {
  const n = pieceName(src)
  return n === 'code' ? null : n
}

/** the source with comments and strings blanked (a call in either is not a call) */
function bare(src: string): string {
  return src
    .replace(/("""|''')[\s\S]*?\1/g, '""')
    .replace(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g, '""')
    .replace(/(#|\/\/).*$/gm, '')
}

const escRe = (s: string) => s.replace(/[$]/g, '\\$')

/** the names in `names` (other than `self`) that `src` calls: `name(` not after `def `, `function ` or a `.` */
export function callsIn(src: string, self: string | null, names: Iterable<string>): string[] {
  const b = bare(src)
  const out: string[] = []
  for (const n of names) {
    if (n === self) continue
    const re = new RegExp('(^|[^\\w$.])' + escRe(n) + '\\s*\\(', 'gm')
    let m: RegExpExecArray | null
    while ((m = re.exec(b))) {
      const before = b.slice(Math.max(0, m.index - 12), m.index + m[1].length)
      if (!/(def|function)\s+$/.test(before)) {
        out.push(n)
        break
      }
    }
  }
  return out
}

/** the rule (open question (a)): three pieces, or one calling another */
function isProgram(ps: ReadonlyArray<{ name: string; src: string }>): boolean {
  if (ps.length >= 3) return true
  const names = ps.map((p) => p.name)
  return ps.some((p) => callsIn(p.src, p.name, names).length > 0)
}

/** every piece on the board, in the order each first appeared */
export function piecesOf(st: BoardState): Piece[] {
  const at = new Map(st.order.map((id, i) => [id, i]))
  const groups = new Map<string, BoardNode[]>()
  for (const id of st.order) {
    const n = st.nodes.get(id)
    // a version folded behind a newer card belongs to that card's chain (named by its newest)
    if (!n || n.src == null || n.versionOf) continue
    const name = codeName(n.src)
    if (!name) continue
    const chain = [...(n.versions ?? []).map((v) => st.nodes.get(v)).filter((v): v is BoardNode => !!v && v.src != null), n]
    const g = groups.get(name)
    if (g) g.push(...chain)
    else groups.set(name, chain)
  }
  const pieces: Piece[] = []
  for (const [name, g0] of groups) {
    const g = [...new Set(g0)].sort((a, b) => at.get(a.id)! - at.get(b.id)!)
    const live = g.filter((n) => !n.struck)
    const newest = (live.length ? live : g)[(live.length ? live : g).length - 1]
    pieces.push({
      name,
      id: newest.id,
      v: g.indexOf(newest) + 1,
      versions: g.map((n) => ({ id: n.id, src: n.src!, out: n.out, err: n.err, struck: n.struck })),
      calls: []
    })
  }
  pieces.sort((a, b) => at.get(a.versions[0].id)! - at.get(b.versions[0].id)!)
  const names = pieces.map((p) => p.name)
  for (const p of pieces) p.calls = callsIn(p.versions[p.v - 1].src, p.name, names)
  return pieces
}

/** the board's program, or null while its code is still small (no column, no rail) */
export function programOf(st: BoardState): Program | null {
  const pieces = piecesOf(st)
  if (!isProgram(pieces.map((p) => ({ name: p.name, src: p.versions[p.v - 1].src })))) return null
  const called = new Set(pieces.flatMap((p) => p.calls))
  const top = pieces.filter((p) => p.calls.length && !called.has(p.name)).pop()
  let last: Program['last'] = null
  let lastAt = -Infinity
  for (const p of pieces) {
    p.versions.forEach((v, i) => {
      const n = st.nodes.get(v.id)!
      if (n.out == null) return
      const t = n.ranAt ?? -1
      if (t >= lastAt) {
        lastAt = t
        last = { id: v.id, name: p.name, v: i + 1, out: n.out, err: !!n.err }
      }
    })
  }
  return { pieces, name: (top ?? pieces[pieces.length - 1]).name, last }
}

/**
 * Placing `pending` turns the board's code into a program (it has none yet): the editor says so before it is placed,
 * and placing it slides the column in. A new name is a new piece; the same name is another try at that piece; an
 * edit replaces the card it edits.
 */
export function makesProgram(st: BoardState, pending: Pending): boolean {
  const pieces = piecesOf(st)
  const now = pieces.map((p) => ({ name: p.name, src: p.versions[p.v - 1].src }))
  if (isProgram(now)) return false
  const name = codeName(pending.src)
  if (!name) return false
  const ed = pending.editing ? st.nodes.get(pending.editing) : undefined
  const edName = ed?.src != null ? codeName(ed.src) : null
  const after = now.filter((p) => p.name !== name && p.name !== edName)
  after.push({ name, src: pending.src })
  return isProgram(after)
}

/** the piece a code card belongs to, and its version there */
export function pieceOf(prog: Program, id: string): { piece: Piece; v: number } | null {
  for (const p of prog.pieces) {
    const i = p.versions.findIndex((v) => v.id === id)
    if (i >= 0) return { piece: p, v: i + 1 }
  }
  return null
}

/** a board code card on one line: its piece's name, its version, and how its run ended */
export interface CardLine { name: string; v: number; status: string; err: boolean }
const LINE_OUT = 24

export function cardLine(prog: Program | null, n: BoardNode): CardLine | null {
  if (!prog || n.src == null) return null
  const at = pieceOf(prog, n.id)
  if (!at) return null
  let status = 'not run'
  if (n.out != null && n.err) status = 'an error'
  else if (n.out != null) {
    const first = n.out.split('\n').find((l) => l.trim()) ?? ''
    status = first && first !== '(no output)' ? 'runs → ' + (first.length > LINE_OUT ? first.slice(0, LINE_OUT - 1) + '…' : first) : 'runs clean'
  }
  return { name: at.piece.name, v: at.v, status, err: !!(n.out != null && n.err) }
}

/**
 * The last run drawn as the thing being built: lines that pair a word with its marks, one mark per letter (`SLATE
 * ..G.G`, the sheet's Wordle grid), become rows of squares; anything else stays text (null here).
 */
export function runGrid(out: string): Array<{ word: string; marks: string }> | null {
  const rows: Array<{ word: string; marks: string }> = []
  for (const l of out.split('\n')) {
    if (!l.trim()) continue
    const m = /^\s*([A-Za-z]{2,10})\s+([.GYX_-]{2,10})\s*$/.exec(l)
    if (!m || m[1].length !== m[2].length) continue
    rows.push({ word: m[1].toUpperCase(), marks: m[2] })
  }
  return rows.length ? rows : null
}

/** a top-level call statement (`print(…)`, `console.log(…)`, `main()`): a piece's own demo, not part of its definition */
const TOP_CALL = /^[A-Za-z_$][\w$.]*\s*\(.*\)\s*;?\s*$/

/**
 * The source a piece runs with: the newest definitions of the pieces it calls (and the ones they call), each without
 * its own top-level calls, then the code itself. `offset` is how many lines come before it (an error's line is given
 * back in the code's own numbering). Pieces in another language, and the piece being edited, are left out.
 */
export function withPieces(st: BoardState, src: string, editing: string | null = null): { src: string; offset: number } {
  const self = codeName(src)
  const ed = editing ? st.nodes.get(editing) : undefined
  const edName = ed?.src != null ? codeName(ed.src) : null
  const lang = langOf(src)
  const pool = new Map<string, string>()
  for (const p of piecesOf(st)) {
    const s = p.versions[p.v - 1].src
    if (p.name !== self && p.name !== edName && langOf(s) === lang) pool.set(p.name, s)
  }
  const need: string[] = []
  const seen = new Set<string>()
  const visit = (s: string, own: string | null) => {
    for (const n of callsIn(s, own, pool.keys())) {
      if (seen.has(n)) continue
      seen.add(n)
      visit(pool.get(n)!, n)
      need.push(n)
    }
  }
  visit(src, self)
  if (!need.length) return { src, offset: 0 }
  const prefix = need.map((n) => pool.get(n)!.split('\n').filter((l) => !TOP_CALL.test(l)).join('\n').replace(/\s+$/, '')).join('\n\n') + '\n\n'
  return { src: prefix + src, offset: prefix.split('\n').length - 1 }
}
