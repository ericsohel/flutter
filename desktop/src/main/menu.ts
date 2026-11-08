/**
 * The application menu. Electron's default menu binds ⌘0 / ⌘+ / ⌘− (View › Actual Size, Zoom In, Zoom Out) to page
 * zoom, which would swallow the board's ⌘0 (recentre) and scale the whole window, chrome keep-outs included. This
 * menu keeps text editing (Edit) and Quit, and has no zoom roles, so those keys reach the board.
 * Undo and Redo are not roles: their click (the key or the mouse) calls `onEdit`, which main sends to the window as
 * `edit:undo` / `edit:redo`; the renderer undoes the Pen's text when the Pen has focus and text, else a board step.
 * Plain data (no electron import), so it is unit-tested.
 */
import type { BaseWindow, MenuItemConstructorOptions } from 'electron'

export type EditCommand = 'undo' | 'redo'
export type OnEdit = (cmd: EditCommand, win: BaseWindow | undefined) => void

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

export function appMenuTemplate(platform: NodeJS.Platform = process.platform, onEdit: OnEdit = () => {}): MenuItemConstructorOptions[] {
  if (platform === 'darwin') {
    return [
      {
        label: 'Flutter',
        submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }]
      },
      edit(onEdit),
      { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'close' }] }
    ]
  }
  return [{ label: 'File', submenu: [{ role: 'quit' }] }, edit(onEdit)]
}
