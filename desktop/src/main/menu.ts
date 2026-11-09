/**
 * The application menu. Electron's default menu binds ⌘0 / ⌘+ / ⌘− (View › Actual Size, Zoom In, Zoom Out) to page
 * zoom, which would swallow the board's ⌘0 (recentre) and scale the whole window, chrome keep-outs included. This
 * menu keeps text editing (Edit) and Quit, and has no zoom roles, so those keys reach the board.
 * Undo and Redo are not roles: their click (the key or the mouse) calls `onEdit`, which main sends to the window as
 * `edit:undo` / `edit:redo`; the renderer undoes the Pen's text when the Pen has focus and text, else a board step.
 * View › Performance overlay (⌥⌘P) calls `onView('perf')`, which main sends as `view:perf`; the renderer toggles its
 * frame-time overlay (hidden by default). View › Overview (⌘\\) calls `onView('overview')`, sent as `view:overview`: the
 * board glides out to the whole board, and the same key glides back to where the person was. A menu accelerator only
 * (the page has no key handler of its own for it), so one press toggles once.
 * File › Open Recording… / Export Recording… call `onFile` (main reads or writes the file; see recordings.ts).
 * Plain data (no electron import), so it is unit-tested.
 */
import type { BaseWindow, MenuItemConstructorOptions } from 'electron'

export type EditCommand = 'undo' | 'redo'
export type OnEdit = (cmd: EditCommand, win: BaseWindow | undefined) => void
export type ViewCommand = 'perf' | 'overview'
export type OnView = (cmd: ViewCommand, win: BaseWindow | undefined) => void
export type FileCommand = 'export' | 'open'
export type OnFile = (cmd: FileCommand, win: BaseWindow | undefined) => void

/** File › Export Recording… (⇧⌘E: the open board as {title, ops}) and Open Recording… (⌘O: played onto a new board) */
const fileItems = (onFile: OnFile): MenuItemConstructorOptions[] => [
  { id: 'open-recording', label: 'Open Recording…', accelerator: 'CmdOrCtrl+O', click: (_i, win) => onFile('open', win) },
  { id: 'export-recording', label: 'Export Recording…', accelerator: 'Shift+CmdOrCtrl+E', click: (_i, win) => onFile('export', win) }
]

const view = (onView: OnView): MenuItemConstructorOptions => ({
  label: 'View',
  submenu: [
    { id: 'overview', label: 'Overview', accelerator: 'CmdOrCtrl+\\', click: (_i, win) => onView('overview', win) },
    { type: 'separator' },
    { id: 'perf', label: 'Performance Overlay', accelerator: 'Alt+CmdOrCtrl+P', click: (_i, win) => onView('perf', win) }
  ]
})

const edit = (onEdit: OnEdit): MenuItemConstructorOptions => ({
  label: 'Edit',
  submenu: [
    { id: 'undo', label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: (_i, win) => onEdit('undo', win) },
    { id: 'redo', label: 'Redo', accelerator: 'Shift+CmdOrCtrl+Z', click: (_i, win) => onEdit('redo', win) },
    { type: 'separator' },
    { role: 'cut' },
    { role: 'copy' },
    { role: 'paste' },
    { role: 'selectAll' }
  ]
})

export function appMenuTemplate(
  platform: NodeJS.Platform = process.platform, onEdit: OnEdit = () => {}, onView: OnView = () => {}, onFile: OnFile = () => {}
): MenuItemConstructorOptions[] {
  if (platform === 'darwin') {
    return [
      {
        label: 'Flutter',
        submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }]
      },
      { label: 'File', submenu: fileItems(onFile) },
      edit(onEdit),
      view(onView),
      { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'close' }] }
    ]
  }
  return [{ label: 'File', submenu: [...fileItems(onFile), { type: 'separator' }, { role: 'quit' }] }, edit(onEdit), view(onView)]
}
