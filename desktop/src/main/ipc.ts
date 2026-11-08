import { app, ipcMain } from 'electron'
import { join } from 'node:path'
import { Store } from './store'
import type { StoredOp } from '../shared/types'

let store: Store | null = null

export function registerStoreIpc(): Store {
  store = new Store(join(app.getPath('userData'), 'flutter.db'))
  const s = store
  ipcMain.handle('store:listBoards', () => s.listBoards())
  ipcMain.handle('store:createBoard', (_e, title: string) => s.createBoard(title))
  ipcMain.handle('store:appendOps', (_e, id: string, ops: StoredOp[]) => s.appendOps(id, ops))
  ipcMain.handle('store:setFlags', (_e, id: string, seqs: number[], flags: { undone: boolean; dead: boolean }) => s.setFlags(id, seqs, flags))
  ipcMain.handle('store:loadBoard', (_e, id: string) => s.loadBoard(id))
  ipcMain.handle('store:renameBoard', (_e, id: string, title: string) => s.renameBoard(id, title))
  ipcMain.handle('store:deleteBoard', (_e, id: string) => s.deleteBoard(id))
  app.on('will-quit', () => { s.close(); store = null })
  return s
}
