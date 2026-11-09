/**
 * Esc on a board (Eric: "if I press escape I can go back to the home screen with all the problems"). Esc first closes
 * what is open, innermost first, and then goes to the board list (the board is already stored as it is; what the Pen
 * and the column hold unplaced, words and tucked code, is kept with it and comes back when it opens: ui/drafts.ts):
 *  1. an editor (the Pen's or the program column's) handles its own Esc while it has focus (CodeMirror's keymap:
 *     writing ends, one line of new code goes back to the Pen as words); open without focus, Esc tucks it away;
 *  2. anything that claimed Esc while open (`claimEsc`: the dock's sketch, its whole note, its earlier notes), the
 *     newest claim first;
 *  3. the overview: back to where the person was;
 *  4. words being typed (the caret in the Pen, words in it): the caret leaves the Pen, the words stay; the next Esc
 *     goes;
 *  5. words in the Pen of a new board not stored yet: Esc stays and says so. A safeguard only: a new board is stored
 *     with the first words typed in it (BoardSession.storeNow), so its words are kept with it however it is left;
 *  6. else the board list. On the demo (never the person's board) nothing of the Pen's is theirs: it goes.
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
  /** the caret is in the Pen and it holds words */
  typing: boolean
  /** the Pen holds words */
  words: boolean
  /** the board is new and not stored yet (nothing kept with it could be found again) */
  unsaved: boolean
}

export type EscAction = 'none' | 'editor' | 'claim' | 'overview' | 'blur' | 'stay-words' | 'list'

export function escAction(s: EscState): EscAction {
  if (!s.board) return 'none'
  if (s.editor) return 'editor'
  if (s.claimed) return 'claim'
  if (s.overview) return 'overview'
  if (!s.demo && s.typing) return 'blur'
  if (!s.demo && s.unsaved && s.words) return 'stay-words'
  return 'list'
}

/** the Pen's slim line when Esc stays */
export const ESC_BLUR = 'Your words stay in the Pen · Esc again goes to your boards'
export const ESC_WORDS = 'This new board is saved with its first line · Esc goes to your boards once the Pen is empty'
