import { contextBridge, ipcRenderer } from 'electron'
import type { FlutterApi } from '../shared/api'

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
    deleteBoard: (id) => inv('store:deleteBoard', id),
    writeRecovery: (id, data) => inv('store:writeRecovery', id, data)
  },
  // main passes this flag only when FLUTTER_TEST=1
  test: process.argv.includes('--flutter-test'),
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
  onFlushRequest: (fn) => {
    ipcRenderer.removeAllListeners('app:flush')
    ipcRenderer.on('app:flush', (_e, token: number) => {
      fn().then((ok) => ipcRenderer.send('app:flushed', token, ok), () => ipcRenderer.send('app:flushed', token, false))
    })
  }
}

contextBridge.exposeInMainWorld('flutter', api)
