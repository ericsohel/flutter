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
 *
 * The person's own board shows no buttons (only its title): what the top bar held lives here, and each goes to the
 * page as a `menu:cmd` (`onMenu`, a fixed name, no payload): File › New Problem (⌘N), Open Two Sum Demo and Boards…
 * (⇧⌘B; Esc on an empty board does the same); View › Theme › Light, Dark, Match System (radio items: the open board's
 * own choice is checked, Match System is no theme of its own; main keeps the checks in step with the page, see
 * `menuState`); Help › Ask Flutter for a Hint (⌘/, shown but not registered: the page's own key handler takes ⌘/,
 * so one press asks once).
 * Plain data (no electron import), so it is unit-tested.
 */
import type { BaseWindow, MenuItemConstructorOptions } from 'electron'
import type { MenuCommand } from '../shared/api'

export type EditCommand = 'undo' | 'redo'
export type OnEdit = (cmd: EditCommand, win: BaseWindow | undefined) => void
export type ViewCommand = 'perf' | 'overview'
export type OnView = (cmd: ViewCommand, win: BaseWindow | undefined) => void
export type FileCommand = 'export' | 'open'
export type OnFile = (cmd: FileCommand, win: BaseWindow | undefined) => void
export type OnMenu = (cmd: MenuCommand, win: BaseWindow | undefined) => void

/** what the window shows: the board list, one of the person's own boards, or the demo (a played recording) */
export type Where = 'list' | 'own' | 'demo'
export const THEME_ITEMS = { light: 'theme-light', dark: 'theme-dark', system: 'theme-system' } as const

/** each item's checked and enabled state for what the window shows and the open board's own theme (null: it follows
 *  the system): the board's items only on a board, the hint only on the person's own */
export function menuState(where: Where, theme: 'light' | 'dark' | null): Record<string, { enabled: boolean; checked?: boolean }> {
  const board = where !== 'list'
  return {
    boards: { enabled: board },
    hint: { enabled: where === 'own' },
    [THEME_ITEMS.light]: { enabled: board, checked: theme === 'light' },
    [THEME_ITEMS.dark]: { enabled: board, checked: theme === 'dark' },
    [THEME_ITEMS.system]: { enabled: board, checked: theme === null }
  }
}

/** File › New Problem (⌘N), Open Two Sum Demo, Boards… (⇧⌘B: the board list), Open Recording… (⌘O: played onto a
 *  new board) and Export Recording… (⇧⌘E: the open board as {title, ops}) */
const fileItems = (onFile: OnFile, onMenu: OnMenu): MenuItemConstructorOptions[] => [
  { id: 'new-problem', label: 'New Problem', accelerator: 'CmdOrCtrl+N', click: (_i, win) => onMenu('new', win) },
  { id: 'open-demo', label: 'Open Two Sum Demo', click: (_i, win) => onMenu('demo', win) },
  { id: 'boards', label: 'Boards…', accelerator: 'Shift+CmdOrCtrl+B', enabled: false, click: (_i, win) => onMenu('boards', win) },
  { type: 'separator' },
  { id: 'open-recording', label: 'Open Recording…', accelerator: 'CmdOrCtrl+O', click: (_i, win) => onFile('open', win) },
  { id: 'export-recording', label: 'Export Recording…', accelerator: 'Shift+CmdOrCtrl+E', click: (_i, win) => onFile('export', win) }
]

const view = (onView: OnView, onMenu: OnMenu): MenuItemConstructorOptions => ({
  label: 'View',
  submenu: [
    {
      label: 'Theme',
      submenu: [
        { id: THEME_ITEMS.light, label: 'Light', type: 'radio', checked: false, enabled: false, click: (_i, win) => onMenu('theme-light', win) },
        { id: THEME_ITEMS.dark, label: 'Dark', type: 'radio', checked: false, enabled: false, click: (_i, win) => onMenu('theme-dark', win) },
        { id: THEME_ITEMS.system, label: 'Match System', type: 'radio', checked: true, enabled: false, click: (_i, win) => onMenu('theme-system', win) }
      ]
    },
    { type: 'separator' },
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

/** Help › Ask Flutter for a Hint: ⌘/ is the page's own key (registerAccelerator false: the menu only shows it) */
const help = (onMenu: OnMenu): MenuItemConstructorOptions => ({
  label: 'Help',
  submenu: [
    { id: 'hint', label: 'Ask Flutter for a Hint', accelerator: 'CmdOrCtrl+/', registerAccelerator: false, enabled: false, click: (_i, win) => onMenu('hint', win) }
  ]
})

export function appMenuTemplate(
  platform: NodeJS.Platform = process.platform, onEdit: OnEdit = () => {}, onView: OnView = () => {}, onFile: OnFile = () => {},
  onMenu: OnMenu = () => {}
): MenuItemConstructorOptions[] {
  if (platform === 'darwin') {
    return [
      {
        label: 'Flutter',
        submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }]
      },
      { label: 'File', submenu: fileItems(onFile, onMenu) },
      edit(onEdit),
      view(onView, onMenu),
      { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'close' }] },
      help(onMenu)
    ]
  }
  return [
    { label: 'File', submenu: [...fileItems(onFile, onMenu), { type: 'separator' }, { role: 'quit' }] }, edit(onEdit), view(onView, onMenu), help(onMenu)
  ]
}
