/**
 * The application menu. Electron's default menu binds ⌘0 / ⌘+ / ⌘− (View › Actual Size, Zoom In, Zoom Out) to page
 * zoom, which would swallow the board's ⌘0 (recentre) and scale the whole window, chrome keep-outs included. This
 * menu keeps text editing (Edit) and Quit, and has no zoom roles, so those keys reach the board.
 * Plain data (no electron import), so it is unit-tested.
 */
import type { MenuItemConstructorOptions } from 'electron'

const edit: MenuItemConstructorOptions = {
  label: 'Edit',
  submenu: [
    { role: 'undo' },
    { role: 'redo' },
    { type: 'separator' },
    { role: 'cut' },
    { role: 'copy' },
    { role: 'paste' },
    { role: 'selectAll' }
  ]
}

export function appMenuTemplate(platform: NodeJS.Platform = process.platform): MenuItemConstructorOptions[] {
  if (platform === 'darwin') {
    return [
      {
        label: 'Flutter',
        submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }]
      },
      edit,
      { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'close' }] }
    ]
  }
  return [{ label: 'File', submenu: [{ role: 'quit' }] }, edit]
}
