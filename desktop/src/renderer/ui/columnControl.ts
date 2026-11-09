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
}

let control: ColumnControl | null = null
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
