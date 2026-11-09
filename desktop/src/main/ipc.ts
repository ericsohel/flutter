import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { isAppUrl } from './nav'
import { join } from 'node:path'
import { Store } from './store'
import { checkAskOpts, checkCallId, checkCancel, checkCardId, checkFlags, checkId, checkLang, checkOps, checkPrompt, checkRecovery, checkSeqs, checkDrafts, checkSrc, checkTheme, checkTitle } from './validate'
import { checkModel, checkRole, type Brain } from './brain/brain'
import { writeRecovery } from './recovery'
import type { Runner } from './runner'
import { saveRecording } from './recordings'

// only the app's own page may use the store and the Brain (never a page the window was somehow navigated to)
const handle = (ch: string, fn: (e: IpcMainInvokeEvent, ...a: unknown[]) => unknown) =>
  ipcMain.handle(ch, (e, ...a) => {
    if (!isAppUrl(e.senderFrame?.url)) throw new Error('invalid argument: not the app')
    return fn(e, ...a)
  })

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
  handle('store:listBoards', () => s.listBoards())
  handle('store:createBoard', (_e, title, id) => s.createBoard(checkTitle(title), id === undefined ? undefined : checkId(id)))
  handle('store:appendOps', (_e, id, ops) => s.appendOps(exists(id), checkOps(ops)))
  handle('store:setFlags', (_e, id, seqs, flags) => s.setFlags(exists(id), checkSeqs(seqs), checkFlags(flags)))
  handle('store:loadBoard', (_e, id) => s.loadBoard(exists(id)))
  handle('store:openBoard', (_e, id) => s.openBoard(exists(id)))
  handle('store:latestSnapshot', (_e, id) => s.latestSnapshot(exists(id)))
  handle('store:renameBoard', (_e, id, title) => s.renameBoard(exists(id), checkTitle(title)))
  handle('store:setTheme', (_e, id, theme) => s.setTheme(exists(id), checkTheme(theme)))
  // delete moves a board to the trash for 30 days (the list asks first); restore brings it back as it was
  handle('store:trashBoard', (_e, id) => s.trashBoard(exists(id)))
  handle('store:listTrash', () => s.listTrash())
  // what a board holds unplaced (the Pen's words, tucked code): kept per board, not an edit
  handle('store:listDrafts', () => s.listDrafts())
  handle('store:setDrafts', (_e, id, json) => s.setDrafts(checkId(id), checkDrafts(json)))
  handle('store:restoreBoard', (_e, id) => s.restoreBoard(checkId(id)))
  // not tied to an existing board: the board may be the reason the write failed
  handle('store:writeRecovery', (_e, id, data) => writeRecovery(app.getPath('userData'), checkId(id), checkRecovery(data)))
  app.on('will-quit', () => s.close())
  return s
}

/** `window.flutter.brain`: calls stream their deltas back to the page that asked; status changes go to every window */
export function registerBrainIpc(brain: Brain): void {
  handle('brain:ask', (e, id, role, prompt, opts) => {
    const k = checkCallId(id)
    const o = checkAskOpts(opts)
    const wc = e.sender
    return brain.ask(k, checkRole(role), checkPrompt(prompt), o, (d) => { if (!wc.isDestroyed()) wc.send('brain:delta', k, d) })
  })
  ipcMain.on('brain:cancel', (e, match: unknown) => {
    if (!isAppUrl(e.senderFrame?.url)) return
    try { brain.cancel(checkCancel(match)) } catch (err) { console.error('brain:cancel', err) }
  })
  handle('brain:status', () => brain.status())
  handle('brain:models', () => brain.models())
  handle('brain:setModel', (_e, role, model) => brain.setModel(checkRole(role), checkModel(model)))
  brain.onStatus((s) => {
    for (const w of BrowserWindow.getAllWindows()) if (!w.webContents.isDestroyed()) w.webContents.send('brain:status', s)
  })
  // no claude process outlives the app
  app.on('will-quit', () => brain.shutdown())
}

/** `window.flutter.run` / `cancelRun`: a code card's run on this Mac (runner.ts); every run stops when the app quits */
export function registerRunIpc(runner: Runner): void {
  handle('run:run', (_e, id, src, lang, board) => runner.run(checkId(board), checkCardId(id), checkSrc(src), checkLang(lang)))
  ipcMain.on('run:cancel', (e, board: unknown, id: unknown) => {
    if (!isAppUrl(e.senderFrame?.url)) return
    try { runner.cancel(checkId(board), id === undefined ? undefined : checkCardId(id)) } catch (err) { console.error('run:cancel', err) }
  })
  app.on('will-quit', () => runner.shutdown())
}

/** `window.flutter.saveRecording`: File › Export Recording…'s file (recordings.ts) */
export function registerRecordingIpc(): void {
  handle('file:saveRecording', (e, rec) => saveRecording(BrowserWindow.fromWebContents(e.sender), rec))
}
