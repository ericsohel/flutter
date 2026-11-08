import { app, dialog, ipcMain } from 'electron'
import { join } from 'node:path'
import { Store } from './store'
import { checkFlags, checkId, checkOps, checkRecovery, checkSeqs, checkTitle } from './validate'
import { writeRecovery } from './recovery'

/** Opens the database; on failure shows an error and quits. It never recreates the file silently. */
export function registerStoreIpc(): Store | null {
  let s: Store
  try {
    s = new Store(join(app.getPath('userData'), 'flutter.db'))
  } catch (e) {
    dialog.showErrorBox('Flutter cannot open its database', String(e))
    app.quit()
    return null
  }
  const exists = (id: unknown): string => {
    const k = checkId(id)
    if (!s.listBoards().some((b) => b.id === k)) throw new Error(`unknown board: ${k}`)
    return k
  }
  ipcMain.handle('store:listBoards', () => s.listBoards())
  ipcMain.handle('store:createBoard', (_e, title, id) => s.createBoard(checkTitle(title), id === undefined ? undefined : checkId(id)))
  ipcMain.handle('store:appendOps', (_e, id, ops) => s.appendOps(exists(id), checkOps(ops)))
  ipcMain.handle('store:setFlags', (_e, id, seqs, flags) => s.setFlags(exists(id), checkSeqs(seqs), checkFlags(flags)))
  ipcMain.handle('store:loadBoard', (_e, id) => s.loadBoard(exists(id)))
  ipcMain.handle('store:openBoard', (_e, id) => s.openBoard(exists(id)))
  ipcMain.handle('store:latestSnapshot', (_e, id) => s.latestSnapshot(exists(id)))
  ipcMain.handle('store:renameBoard', (_e, id, title) => s.renameBoard(exists(id), checkTitle(title)))
  // not tied to an existing board: the board may be the reason the write failed
  ipcMain.handle('store:writeRecovery', (_e, id, data) => writeRecovery(app.getPath('userData'), checkId(id), checkRecovery(data)))
  ipcMain.handle('store:deleteBoard', (_e, id) => s.deleteBoard(exists(id)))
  app.on('will-quit', () => s.close())
  return s
}
