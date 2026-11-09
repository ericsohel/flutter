/**
 * The code editor (Plan 3 Task 4a): CodeMirror 6, quiet. The same paper, ink and fonts as the board (JetBrains Mono
 * 14/1.55), faint line numbers and nothing else of an IDE: no gutter marks, no active line, no autocomplete, no lint.
 * Keywords, numbers and comments take the gallery mockups' colours (lantern.html L170 `c-kw/c-num/c-cm`) through the
 * `--c-kw`, `--c-num` and `--c-cm` tokens (styles.css), so a theme only changes the tokens.
 *
 * Keys (P1 L119-121, the prototype's Pen L778-781):
 *  - Tab inserts 4 spaces;
 *  - Enter keeps the line's indent, adding 4 spaces after a `:` (or a `{`);
 *  - Enter on an empty last line asks to place (`onPlace`: the host runs it first, and a clean run places the card);
 *  - ⌘↵ / Ctrl+↵ runs it in place (`onRun`); ⌘⇧↵ places it anyway (`onPlaceAnyway`); Esc leaves (`onLeave`).
 * Undo and Redo are not bound here: the app menu sends them and the Pen routes them (`undo` / `redo` below), as for
 * its text box. An error run underlines its line (`markError`) until the code changes.
 *
 * The editor is a plain object over a DOM parent, not a React component, so another host (Task 4b's program column)
 * can mount it the same way. The key commands are StateCommands: they are unit-tested on an EditorState without a DOM.
 */
import { Compartment, EditorSelection, EditorState, StateEffect, StateField, type StateCommand, type Extension } from '@codemirror/state'
import { Decoration, EditorView, keymap, lineNumbers, placeholder, type DecorationSet } from '@codemirror/view'
import { defaultKeymap, history, redo as cmRedo, redoDepth, undo as cmUndo, undoDepth } from '@codemirror/commands'
import { HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { python } from '@codemirror/lang-python'
import { javascript } from '@codemirror/lang-javascript'
import { tags } from '@lezer/highlight'
import { langOf } from '../../shared/derive'

export const IND = '    '

/** the indent of the line after `line`: its own, plus 4 spaces after a `:` (or a `{`) */
export function nextIndent(line: string): string {
  const lead = /^[ \t]*/.exec(line)![0]
  return lead + (/[:{]\s*$/.test(line) ? IND : '')
}

/** Tab: 4 spaces at every caret (replacing a selection) */
export const insertTab: StateCommand = ({ state, dispatch }) => {
  dispatch(state.update(state.changeByRange((r) => ({ changes: { from: r.from, to: r.to, insert: IND }, range: EditorSelection.cursor(r.from + IND.length) })), { scrollIntoView: true, userEvent: 'input' }))
  return true
}

/** Enter: a new line with the indent the line before the caret asks for */
export const newlineIndent: StateCommand = ({ state, dispatch }) => {
  dispatch(state.update(state.changeByRange((r) => {
    const line = state.doc.lineAt(r.from)
    const ins = '\n' + nextIndent(line.text.slice(0, r.from - line.from))
    return { changes: { from: r.from, to: r.to, insert: ins }, range: EditorSelection.cursor(r.from + ins.length) }
  }), { scrollIntoView: true, userEvent: 'input' }))
  return true
}

/** the caret is on the last line, that line is blank, and there is code above it: Enter places */
export function atEmptyLastLine(state: EditorState): boolean {
  const sel = state.selection.main
  if (!sel.empty) return false
  const line = state.doc.lineAt(sel.head)
  return line.number === state.doc.lines && line.number > 1 && !line.text.trim() && !!state.doc.toString().trim()
}

/** the code as it is placed: trailing blank space trimmed (the prototype's commit, L783) */
export const placedSource = (s: string): string => s.replace(/\s+$/, '')

/** a piece's name, from its first definition (`def score`, `function score`, `const score =`), else `code` */
export function pieceName(src: string): string {
  const m = /^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)/m.exec(src) ?? /\bfunction\s*\*?\s*([A-Za-z_$][\w$]*)/.exec(src) ??
    /^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function|\(|[A-Za-z_$][\w$]*\s*=>)/m.exec(src) ??
    /^\s*class\s+([A-Za-z_]\w*)/m.exec(src)
  return m ? m[1] : 'code'
}

// ---------- the error line ----------

const setError = StateEffect.define<number | null>()
const errLine = Decoration.line({ class: 'cm-errline' })
/** the underlined line (1-based), until the code changes */
const errorField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    for (const e of tr.effects) {
      if (!e.is(setError)) continue
      const n = e.value
      if (n == null || n < 1 || n > tr.state.doc.lines) return Decoration.none
      return Decoration.set([errLine.range(tr.state.doc.line(n).from)])
    }
    return tr.docChanged ? Decoration.none : deco.map(tr.changes)
  },
  provide: (f) => EditorView.decorations.from(f)
})

/** the error line underlined by `markError`, or null (a test hook and for the host) */
export function errorLineOf(state: EditorState): number | null {
  const it = state.field(errorField, false)?.iter()
  return it && it.value ? state.doc.lineAt(it.from).number : null
}

// ---------- look ----------

const highlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.definitionKeyword, tags.moduleKeyword, tags.operatorKeyword, tags.bool, tags.null, tags.self], color: 'var(--c-kw)', fontWeight: '500' },
  { tag: [tags.number, tags.integer, tags.float], color: 'var(--c-num)' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'var(--c-cm)' }
])

const theme = EditorView.theme({
  '&': { background: 'transparent', color: 'var(--ink)', fontSize: '14px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.55', overflow: 'auto' },
  '.cm-content': { padding: '10px 0', caretColor: 'var(--ink)' },
  '.cm-line': { padding: '0 14px 0 4px' },
  '.cm-gutters': { background: 'transparent', border: 'none', color: 'var(--ink3)' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 8px 0 14px', minWidth: '18px', fontSize: '13px' },
  '.cm-cursor': { borderLeftColor: 'var(--ink)' },
  // CodeMirror's own selection greys are made for a white page: a wash of the ink reads on either paper
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { background: 'color-mix(in srgb, var(--ink) 18%, transparent)' },
  '.cm-placeholder': { color: 'var(--ink3)' },
  '.cm-errline': { textDecoration: 'underline wavy var(--red) 1px', textUnderlineOffset: '4px' }
})

// ---------- the editor ----------

export interface EditorHooks {
  /** ⌘↵: run in place */
  onRun(): void
  /** Enter on an empty last line: run, and place on a clean run */
  onPlace(): void
  /** ⌘⇧↵: place it anyway */
  onPlaceAnyway(): void
  /** Esc */
  onLeave(): void
  /** the code changed (typed, pasted, undone or set) */
  onChange?(src: string): void
}

export interface CodeEditor {
  readonly view: EditorView
  readonly value: string
  set(src: string): void
  focus(): void
  readonly hasFocus: boolean
  /** underline line `n` (1-based), or none */
  markError(n: number | null): void
  undo(): boolean
  redo(): boolean
  readonly canUndo: boolean
  readonly canRedo: boolean
  destroy(): void
}

/** keys the editor or the Pen owns: CodeMirror's defaults for them are left out */
const OWN = new Set(['Mod-/', 'Mod-Enter', 'Enter', 'Shift-Enter', 'Mod-Shift-Enter', 'Escape', 'Tab', 'Shift-Tab', 'Mod-e', 'Alt-A', 'Shift-Alt-a'])

/** the language compartment: Python or JavaScript highlighting, by the code's shape (`langOf`) */
const langC = new Compartment()
const langExt = (lang: 'py' | 'js'): Extension => (lang === 'js' ? javascript() : python())

export function editorExtensions(h: EditorHooks, lang: 'py' | 'js' = 'py'): Extension[] {
  return [
    lineNumbers(),
    history(),
    indentUnit.of(IND),
    EditorState.tabSize.of(4),
    langC.of(langExt(lang)),
    syntaxHighlighting(highlight),
    errorField,
    theme,
    placeholder('def …  (⌘↵ runs it, Esc leaves)'),
    EditorView.contentAttributes.of({ 'aria-label': 'The code editor', spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off' }),
    keymap.of([
      { key: 'Tab', run: insertTab },
      { key: 'Mod-Shift-Enter', run: () => (h.onPlaceAnyway(), true) },
      { key: 'Mod-Enter', run: () => (h.onRun(), true) },
      { key: 'Enter', run: (v) => (atEmptyLastLine(v.state) ? (h.onPlace(), true) : newlineIndent(v)) },
      { key: 'Shift-Enter', run: newlineIndent },
      { key: 'Escape', run: () => (h.onLeave(), true) }
    ]),
    // moving, selecting and deleting as usual; never ⌘/ (the Pen's hint) or a binding the keys above own
    keymap.of(defaultKeymap.filter((b) => !OWN.has(b.key ?? '') && !OWN.has(b.mac ?? ''))),
    EditorView.updateListener.of((u) => { if (u.docChanged) h.onChange?.(u.state.doc.toString()) })
  ]
}

/** a quiet CodeMirror editor in `parent`, holding `doc` */
export function createEditor(parent: HTMLElement, doc: string, h: EditorHooks): CodeEditor {
  let lang = langOf(doc)
  let gone = false
  const hooks: EditorHooks = {
    ...h,
    onChange(src) {
      const l = langOf(src)
      // the highlighting follows the language the code is written in (after this update has finished)
      if (l !== lang) {
        lang = l
        queueMicrotask(() => { if (!gone) view.dispatch({ effects: langC.reconfigure(langExt(l)) }) })
      }
      h.onChange?.(src)
    }
  }
  const view = new EditorView({ parent, state: EditorState.create({ doc, extensions: editorExtensions(hooks, lang), selection: EditorSelection.cursor(doc.length) }) })
  return {
    view,
    get value() { return view.state.doc.toString() },
    set(src: string) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: src }, selection: EditorSelection.cursor(src.length), scrollIntoView: true })
    },
    focus() { view.focus() },
    get hasFocus() { return view.hasFocus },
    markError(n) { view.dispatch({ effects: setError.of(n) }) },
    undo: () => cmUndo(view),
    redo: () => cmRedo(view),
    get canUndo() { return undoDepth(view.state) > 0 },
    get canRedo() { return redoDepth(view.state) > 0 },
    destroy() { gone = true; view.destroy() }
  }
}

export { setError }

let warmed = false
/**
 * CodeMirror's first editor mounts its style modules into the document, which restyles the whole page once: done at
 * an idle moment after a board opens, off-screen, so the first real opening (the Pen's editor, the program column's
 * hand-off) never pays for it inside a glide (Plan 3 Task 4b fix round 1).
 */
export function prewarmEditor(): void {
  if (warmed || typeof document === 'undefined') return
  warmed = true
  const run = () => {
    const host = document.createElement('div')
    host.setAttribute('aria-hidden', 'true')
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:640px;height:200px;visibility:hidden;contain:strict'
    document.body.appendChild(host)
    const noop = () => {}
    const e = createEditor(host, 'def warm(n):\n    return n + 1  # 0', { onRun: noop, onPlace: noop, onPlaceAnyway: noop, onLeave: noop })
    e.set('const warm = (n) => n + 1 // 0')
    requestAnimationFrame(() => { e.destroy(); host.remove() })
  }
  const ric = (globalThis as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback
  if (ric) ric(run, { timeout: 2000 })
  else setTimeout(run, 300)
}
