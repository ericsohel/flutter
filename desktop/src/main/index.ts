import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron'
import { join } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { registerBrainIpc, registerStoreIpc } from './ipc'
import { Brain, checkClaude } from './brain/brain'
import { runClaude } from './brain/cli'
import { loadFake } from './brain/fake'
import { execQuiet, resolveBin } from './brain/path'
import type { Store } from './store'
import { appMenuTemplate, type OnEdit, type OnView } from './menu'
import { QuitGuard } from './quit'
import { appUrl, isAppUrl } from './nav'

/** how long a close waits for the renderer to store its queued writes before asking */
const FLUSH_TIMEOUT_MS = 3000
let quitting = false
app.on('before-quit', () => { quitting = true })

// main → renderer "flush" requests, answered by token
let flushToken = 0
const flushWaiters = new Map<number, (ok: boolean) => void>()
ipcMain.on('app:flushed', (e, token: unknown, ok: unknown) => {
  if (!isAppUrl(e.senderFrame?.url)) return
  const r = flushWaiters.get(token as number)
  flushWaiters.delete(token as number)
  r?.(ok === true)
})
function flushRenderer(win: BrowserWindow): Promise<boolean> {
  const wc = win.webContents
  // a renderer that is gone or crashed holds nothing more to save
  if (wc.isDestroyed() || wc.isCrashed()) return Promise.resolve(true)
  const token = ++flushToken
  return new Promise((resolve) => {
    flushWaiters.set(token, resolve)
    setTimeout(() => { if (flushWaiters.delete(token)) resolve(false) }, FLUSH_TIMEOUT_MS + 100)
    wc.send('app:flush', token)
  })
}

/** hold a window's close (and so a quit) until its work is stored, or the person chooses to quit anyway */
function guardClose(win: BrowserWindow): void {
  const guard = new QuitGuard({
    flush: () => flushRenderer(win),
    ask: async () => {
      const r = await dialog.showMessageBox(win, {
        type: 'warning',
        message: "Some changes haven't been saved yet.",
        detail:
          'Flutter is still trying to save them, or could not save them or keep them in a recovery file. ' +
          'Quitting now loses them. Wait keeps Flutter open while it retries.',
        buttons: ['Wait', 'Quit anyway'],
        defaultId: 0,
        cancelId: 0
      })
      if (r.response !== 1) quitting = false
      return r.response === 1 ? 'quit' : 'wait'
    },
    proceed: () => { if (quitting) app.quit(); else win.close() },
    // the e2e suite quits without a dialog unless a test asks for it
    skipDialog: TEST && process.env['FLUTTER_TEST_QUIT_DIALOG'] !== '1',
    timeoutMs: FLUSH_TIMEOUT_MS
  })
  win.on('close', (e) => guard.onClose(e))
}

/** FLUTTER_TEST=1 (the e2e suite): a throwaway profile, so tests never touch the person's boards, and the test hooks */
const TEST = process.env['FLUTTER_TEST'] === '1'
if (TEST) {
  // the e2e suite passes a profile it creates and removes after the app has exited (Chromium still writes to the
  // profile while shutting down, so the app cannot remove it itself); without one, a temp profile is made and the
  // database is removed on quit (best effort)
  const given = process.env['FLUTTER_TEST_PROFILE']
  const profile = given || mkdtempSync(join(tmpdir(), 'flutter-test-'))
  app.setPath('userData', profile)
  if (!given) app.on('quit', () => rmSync(profile, { recursive: true, force: true }))
}

/** the Brain: the person's `claude` CLI, or in test mode canned replies from tests/fixtures/brain/<FLUTTER_TEST_BRAIN
 *  or default>.json (FLUTTER_TEST_BRAIN_DIR overrides the folder), so no test ever calls Claude; the one exception is
 *  the opt-in live check (scripts/live.sh sets FLUTTER_LIVE=1: test mode's profile and hooks, the real CLI) */
function makeBrain(store: Store): Brain {
  const settings = { get: (k: string) => store.getSetting(k), set: (k: string, v: string) => store.setSetting(k, v) }
  const logFile = join(app.getPath('userData'), 'logs', 'calls.jsonl')
  if (TEST && process.env['FLUTTER_LIVE'] !== '1') {
    const dir = process.env['FLUTTER_TEST_BRAIN_DIR'] || join(__dirname, '../../tests/fixtures/brain')
    const fake = loadFake(dir, process.env['FLUTTER_TEST_BRAIN'] || 'default')
    return new Brain({ run: fake.run, check: fake.check, settings, logFile })
  }
  return new Brain({
    run: (prompt, model, signal, onDelta) => runClaude(prompt, model, signal, onDelta),
    check: () => {
      // a missing claude may be installed while the app runs: look again on each check
      resolveBin.forget('claude')
      return checkClaude(() => resolveBin('claude'), execQuiet)
    },
    settings,
    logFile
  })
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Flutter',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: TEST ? ['--flutter-test'] : [],
      // the e2e window may sit behind the person's windows: it keeps its frame rate there
      backgroundThrottling: !TEST
    }
  })
  // the e2e suite's windows are shown without taking focus, so a test run never jumps in front of the person's work
  // (still shown, so requestAnimationFrame keeps running)
  win.once('ready-to-show', () => (TEST ? win.showInactive() : win.show()))
  guardClose(win)
  guardNavigation(win)
  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

/** the window shows the app and nothing else: a dropped file, a link or a script cannot navigate it away (the page
 *  would lose the board and get the store bridge), and no new window opens (the app has no outside links) */
function guardNavigation(win: BrowserWindow): void {
  const wc = win.webContents
  const stay = (e: Electron.Event, url: string) => {
    if (!isAppUrl(url, appUrl())) e.preventDefault()
  }
  wc.on('will-navigate', (e, url) => stay(e, url))
  wc.on('will-frame-navigate', (e) => stay(e, e.url))
  wc.on('will-redirect', (e, url) => stay(e, url))
  wc.on('will-attach-webview', (e) => e.preventDefault())
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
}

/** Edit › Undo / Redo (and ⌘Z / ⇧⌘Z): the renderer decides between the Pen's text and the board's steps */
/** the clicked (focused) window; a script's click has none, so then the only window */
function menuWindow(win: unknown): BrowserWindow | null {
  const all = BrowserWindow.getAllWindows()
  const w = (win instanceof BrowserWindow ? win : null) ?? BrowserWindow.getFocusedWindow() ?? (all.length === 1 ? all[0] : null)
  return w && !w.webContents.isDestroyed() ? w : null
}
const sendEdit: OnEdit = (cmd, win) => {
  menuWindow(win)?.webContents.send(cmd === 'undo' ? 'edit:undo' : 'edit:redo')
}
/** View › Performance Overlay (⌥⌘P) */
const sendView: OnView = (_cmd, win) => {
  menuWindow(win)?.webContents.send('view:perf')
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate(appMenuTemplate(process.platform, sendEdit, sendView)))
  const store = registerStoreIpc()
  if (store) registerBrainIpc(makeBrain(store))
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
