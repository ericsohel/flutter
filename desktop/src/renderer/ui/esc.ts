/**
 * Esc on a board (Eric: "if I press escape I can go back to the home screen with all the problems"). Esc first closes
 * what is open, innermost first, and only with nothing open and nothing unplaced in the Pen does it go to the board
 * list (the board is already stored as it is):
 *  1. an editor (the Pen's or the program column's) handles its own Esc while it has focus (CodeMirror's keymap:
 *     writing ends, one line of new code goes back to the Pen as words); open without focus, Esc tucks it away;
 *  2. anything that claimed Esc while open (`claimEsc`: the dock's sketch, its whole note, its earlier notes), the
 *     newest claim first;
 *  3. the overview: back to where the person was;
 *  4. words in the Pen, or code tucked under it or in the column: Esc stays (leaving would drop them) and says so;
 *  5. else the board list. On the demo (never the person's board) nothing of the Pen's is theirs: it goes.
 * The decision is `escAction` (plain data, unit-tested); App.tsx carries it out.
 */

const claims: Array<() => void> = []

/** `close` takes the next Esc while it is claimed (newest claim first); returns the release */
export function claimEsc(close: () => void): () => void {
  claims.push(close)
  return () => {
    const i = claims.lastIndexOf(close)
    if (i >= 0) claims.splice(i, 1)
  }
}
/** something claimed Esc */
export const escClaimed = (): boolean => claims.length > 0
/** close the newest claim; false when there is none */
export function closeClaim(): boolean {
  const f = claims[claims.length - 1]
  if (!f) return false
  f()
  return true
}

export interface EscState {
  /** a board is open */
  board: boolean
  /** the demo (or a played recording) is on the board, not the person's own writing */
  demo: boolean
  /** an editor is open (the Pen's or the column's), without focus (with focus it took the Esc itself) */
  editor: boolean
  /** something claimed Esc */
  claimed: boolean
  /** the overview is on */
  overview: boolean
  /** the Pen holds words */
  words: boolean
  /** code tucked under the Pen or in the column, not placed */
  tucked: boolean
}

export type EscAction = 'none' | 'editor' | 'claim' | 'overview' | 'stay-words' | 'stay-code' | 'list'

export function escAction(s: EscState): EscAction {
  if (!s.board) return 'none'
  if (s.editor) return 'editor'
  if (s.claimed) return 'claim'
  if (s.overview) return 'overview'
  if (!s.demo && s.words) return 'stay-words'
  if (!s.demo && s.tucked) return 'stay-code'
  return 'list'
}

/** the Pen's slim line when Esc stays */
export const ESC_WORDS = 'Esc goes to your boards once the Pen is empty'
export const ESC_CODE = 'Esc keeps the board open: tucked code is not placed yet (⇧⌘B leaves anyway)'
