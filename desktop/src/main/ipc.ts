import { app, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { isAppUrl } from './nav'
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
  // only the app's own page may use the store (never a page the window was somehow navigated to)
  const handle = (ch: string, fn: (e: IpcMainInvokeEvent, ...a: unknown[]) => unknown) =>
    ipcMain.handle(ch, (e, ...a) => {
      if (!isAppUrl(e.senderFrame?.url)) throw new Error('invalid argument: not the app')
      return fn(e, ...a)
    })
  handle('store:listBoards', () => s.listBoards())
  handle('store:createBoard', (_e, title, id) => s.createBoard(checkTitle(title), id === undefined ? undefined : checkId(id)))
  handle('store:appendOps', (_e, id, ops) => s.appendOps(exists(id), checkOps(ops)))
  handle('store:setFlags', (_e, id, seqs, flags) => s.setFlags(exists(id), checkSeqs(seqs), checkFlags(flags)))
  handle('store:loadBoard', (_e, id) => s.loadBoard(exists(id)))
  handle('store:openBoard', (_e, id) => s.openBoard(exists(id)))
  handle('store:latestSnapshot', (_e, id) => s.latestSnapshot(exists(id)))
  handle('store:renameBoard', (_e, id, title) => s.renameBoard(exists(id), checkTitle(title)))
  // not tied to an existing board: the board may be the reason the write failed
  handle('store:writeRecovery', (_e, id, data) => writeRecovery(app.getPath('userData'), checkId(id), checkRecovery(data)))
  app.on('will-quit', () => s.close())
  return s
}
