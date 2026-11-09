import { contextBridge, ipcRenderer } from 'electron'
import { MENU_COMMANDS, type FlutterApi, type MenuCommand } from '../shared/api'
import type { Recording } from '../shared/recording'

const inv = <T>(ch: string, ...a: unknown[]): Promise<T> => ipcRenderer.invoke(ch, ...a) as Promise<T>

const api: FlutterApi = {
  store: {
    listBoards: () => inv('store:listBoards'),
    createBoard: (title, id) => inv('store:createBoard', title, id),
    appendOps: (id, ops) => inv('store:appendOps', id, ops),
    setFlags: (id, seqs, flags) => inv('store:setFlags', id, seqs, flags),
    loadBoard: (id) => inv('store:loadBoard', id),
    openBoard: (id) => inv('store:openBoard', id),
    latestSnapshot: (id) => inv('store:latestSnapshot', id),
    renameBoard: (id, title) => inv('store:renameBoard', id, title),
    setTheme: (id, theme) => inv('store:setTheme', id, theme),
    trashBoard: (id) => inv('store:trashBoard', id),
    listTrash: () => inv('store:listTrash'),
    restoreBoard: (id) => inv('store:restoreBoard', id),
    listDrafts: () => inv('store:listDrafts'),
    setDrafts: (id, json) => inv('store:setDrafts', id, json),
    writeRecovery: (id, data) => inv('store:writeRecovery', id, data)
  },
  brain: {
    ask: (id, role, prompt, opts) => inv('brain:ask', id, role, prompt, opts),
    onDelta: (fn) => {
      // one fixed channel: a call's id and a piece of its text
      const f = (_e: unknown, id: string, delta: string) => fn(id, delta)
      ipcRenderer.on('brain:delta', f)
      return () => { ipcRenderer.removeListener('brain:delta', f) }
    },
    cancel: (match) => { ipcRenderer.send('brain:cancel', match) },
    status: () => inv('brain:status'),
    onStatus: (fn) => {
      const f = (_e: unknown, s: { available: boolean; reason?: string }) => fn(s)
      ipcRenderer.on('brain:status', f)
      return () => { ipcRenderer.removeListener('brain:status', f) }
    },
    models: () => inv('brain:models'),
    setModel: (role, model) => inv('brain:setModel', role, model)
  },
  run: (id, src, lang, board) => inv('run:run', id, src, lang, board),
  cancelRun: (board, id) => { ipcRenderer.send('run:cancel', board, id) },
  // main passes this flag only when FLUTTER_TEST=1
  test: process.argv.includes('--flutter-test'),
  setWindowTheme: (theme) => { ipcRenderer.send('app:theme', theme) },
  setMenuWhere: (where) => { ipcRenderer.send('app:where', where) },
  onMenu: (fn) => {
    // one fixed channel; only a known command's name reaches the page
    const f = (_e: unknown, cmd: unknown) => { if ((MENU_COMMANDS as readonly unknown[]).includes(cmd)) fn(cmd as MenuCommand) }
    ipcRenderer.on('menu:cmd', f)
    return () => { ipcRenderer.removeListener('menu:cmd', f) }
  },
  onEdit: (fn) => {
    // two fixed channels, no payload: nothing from main reaches the page but the command's name
    const undo = () => fn('undo')
    const redo = () => fn('redo')
    ipcRenderer.on('edit:undo', undo)
    ipcRenderer.on('edit:redo', redo)
    return () => {
      ipcRenderer.removeListener('edit:undo', undo)
      ipcRenderer.removeListener('edit:redo', redo)
    }
  },
  onTogglePerf: (fn) => {
    // one fixed channel, no payload
    const f = () => fn()
    ipcRenderer.on('view:perf', f)
    return () => { ipcRenderer.removeListener('view:perf', f) }
  },
  onToggleOverview: (fn) => {
    // one fixed channel, no payload
    const f = () => fn()
    ipcRenderer.on('view:overview', f)
    return () => { ipcRenderer.removeListener('view:overview', f) }
  },
  saveRecording: (rec) => inv('file:saveRecording', rec),
  onExportRecording: (fn) => {
    const f = () => fn()
    ipcRenderer.on('file:export', f)
    return () => { ipcRenderer.removeListener('file:export', f) }
  },
  onOpenRecording: (fn) => {
    // main checked it (shared/recording.ts checkRecording)
    const f = (_e: unknown, rec: Recording) => fn(rec)
    ipcRenderer.on('file:open', f)
    return () => { ipcRenderer.removeListener('file:open', f) }
  },
  onFlushRequest: (fn) => {
    ipcRenderer.removeAllListeners('app:flush')
    ipcRenderer.on('app:flush', (_e, token: number) => {
      fn().then((ok) => ipcRenderer.send('app:flushed', token, ok), () => ipcRenderer.send('app:flushed', token, false))
    })
  }
}

contextBridge.exposeInMainWorld('flutter', api)
