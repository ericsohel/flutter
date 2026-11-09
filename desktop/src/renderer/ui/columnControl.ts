/**
 * The program column's handle for the rest of the app (Plan 3 Task 4b): the Pen hands code off to it, a board card's
 * one line opens its piece there, and the Pen's Undo routing reads its editor. Set by the mounted column (ui/Column.tsx).
 */
import type { CodeEditor } from '../pen/editor'
import type { EditorRun } from '../pen/runcode'

export interface ColumnControl {
  /** write code in the column (the column widens to half the screen): its source, the card it edits, its last run */
  write(src: string, editing: string | null, run: { src: string; r: EditorRun } | null, cursor?: number): void
  /** open the column at the piece code card `id` belongs to */
  show(id: string): void
  /** the column's editor, while code is written there */
  editor(): CodeEditor | null
  /** code is being written in the column now */
  writing(): boolean
  /** ⌘E while writing in the column: tuck the code away there (kept, one click opens it again); false when nothing
   *  is being written */
  tuck(): boolean
  /** keep a draft among the column's tucked ones (code the Pen would otherwise drop) */
  keep(src: string, editing: string | null, run: { src: string; r: EditorRun } | null): void
  /** drafts tucked in the column, not placed */
  held(): boolean
  /** stop writing and drop the tucked drafts (the replay: a played line is placed, nothing of it stays open) */
  end(): void
}

let control: ColumnControl | null = null
/** the Pen keeps drafts on its shelf (the column's tucked drafts, when the code goes back to the board) */
let shelve: ((l: Array<{ src: string; editing: string | null; run: { src: string; r: EditorRun } | null }>) => void) | null = null
export function setPenShelve(fn: typeof shelve): void {
  shelve = fn
}
export function penShelve(l: Array<{ src: string; editing: string | null; run: { src: string; r: EditorRun } | null }>): void {
  shelve?.(l)
}
/** the Pen's own editor is open (the column then opens none: never an editor in both places) */
let penOpen = false

export function setPenEditorOpen(open: boolean): void {
  penOpen = open
}
export function penEditorOpen(): boolean {
  return penOpen
}

export function setColumnControl(c: ColumnControl | null): void {
  control = c
}
export function columnWrite(src: string, editing: string | null, run: { src: string; r: EditorRun } | null = null, cursor?: number): void {
  control?.write(src, editing, run, cursor)
}
export function columnShow(id: string): void {
  control?.show(id)
}
export function columnEditor(): CodeEditor | null {
  return control?.editor() ?? null
}
export function columnWriting(): boolean {
  return control?.writing() ?? false
}
export function columnTuck(): boolean {
  return control?.tuck() ?? false
}
export function columnKeep(src: string, editing: string | null, run: { src: string; r: EditorRun } | null): void {
  control?.keep(src, editing, run)
}
export function columnHeld(): boolean {
  return control?.held() ?? false
}
export function columnEnd(): void {
  control?.end()
}
