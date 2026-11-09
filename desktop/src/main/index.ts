import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, screen, utilityProcess } from 'electron'
import { join } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { registerBrainIpc, registerRecordingIpc, registerRunIpc, registerStoreIpc } from './ipc'
import { openRecording } from './recordings'
import { Runner, type JsChild } from './runner'
import { Brain, checkClaude } from './brain/brain'
import { runClaude } from './brain/cli'
import { loadFake } from './brain/fake'
import { execQuiet, resolveBin } from './brain/path'
import type { Store } from './store'
import { appMenuTemplate, menuState, type OnEdit, type OnFile, type OnMenu, type OnView, type Where } from './menu'
import { QuitGuard } from './quit'
import { appUrl, isAppUrl } from './nav'
import { checkTheme } from './validate'
import { themeSource, windowBackground } from './theme'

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

/** test mode (the e2e suite and the opt-in live check) runs while the person works in other apps: the app never
 *  activates, its windows never take focus and sit off every display, and they keep rendering at full rate there */
const QUIET = TEST
if (QUIET) {
  // Chromium otherwise slows a renderer, its timers and an occluded window's frames when the app is not frontmost
  app.commandLine.appendSwitch('disable-renderer-backgrounding')
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
  app.commandLine.appendSwitch('disable-background-timer-throttling')
  // DeferRendererTasksAfterInput: after a key or a click Chromium holds every task back until the next frame (or a
  // later one, when a vsync comes late) has rendered, the FrameMeter's end-of-frame message among them, so a frame
  // right after input measured the frame interval and any late vsync rather than its own work (worst frames ~10 ms
  // for 1–5 ms of work, and now and then 17–24 ms: perf-spike-report.md in .superpowers/sdd/2026-11-08-flutter-
  // desktop-3-parity). Off in test mode, the meter times only the work; one switch, as a second would replace it
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,DeferRendererTasksAfterInput')
}

/** the board's theme (Plan 3 Task 6): the page tells main which theme is showing (a board's own, or null: the system's);
 *  the OS follows it (its title bar, menus and the page's prefers-color-scheme) and the window under the page takes the
 *  page's paper, so nothing flashes the other theme's colour */
function applyTheme(win: BrowserWindow, theme: 'light' | 'dark' | null): void {
  nativeTheme.themeSource = themeSource(theme, TEST, process.env['FLUTTER_TEST_SYSTEM_THEME'])
  if (!win.isDestroyed()) win.setBackgroundColor(windowBackground(theme, nativeTheme.shouldUseDarkColors))
}
ipcMain.on('app:theme', (e, theme: unknown) => {
  if (!isAppUrl(e.senderFrame?.url)) return
  const win = BrowserWindow.fromWebContents(e.sender)
  try {
    const t = checkTheme(theme)
    if (win) applyTheme(win, t)
    menuNow.theme = t
    syncMenu()
  } catch (err) { console.error('app:theme', err) }
})

/** the menu follows the page: what it shows (the list, an own board, the demo) and the open board's own theme */
const menuNow: { where: Where; theme: 'light' | 'dark' | null } = { where: 'list', theme: null }
function syncMenu(): void {
  const menu = Menu.getApplicationMenu()
  if (!menu) return
  for (const [id, st] of Object.entries(menuState(menuNow.where, menuNow.theme))) {
    const item = menu.getMenuItemById(id)
    if (!item) continue
    item.enabled = st.enabled
    // a radio item is only ever checked: Electron unchecks the others in its group (unchecking one by hand checks
    // the group's first again)
    if (st.checked) item.checked = true
  }
}
ipcMain.on('app:where', (e, where: unknown) => {
  if (!isAppUrl(e.senderFrame?.url)) return
  if (where !== 'list' && where !== 'own' && where !== 'demo') return console.error("app:where: must be 'list', 'own' or 'demo'")
  menuNow.where = where
  syncMenu()
})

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

/** an origin to the right of every display, so a quiet window is never on the person's screen */
function offscreenOrigin(): { x: number; y: number } {
  const right = Math.max(...screen.getAllDisplays().map((d) => d.bounds.x + d.bounds.width))
  return { x: right + 200, y: 0 }
}
/** a quiet window that a resize or a move (a test's setContentSize, center, setBounds) brought onto a display goes
 *  back off it, keeping its size */
function keepOffscreen(win: BrowserWindow): void {
  const back = (): void => {
    if (win.isDestroyed()) return
    const b = win.getBounds()
    const on = screen.getAllDisplays().some((d) =>
      b.x < d.bounds.x + d.bounds.width && b.x + b.width > d.bounds.x && b.y < d.bounds.y + d.bounds.height && b.y + b.height > d.bounds.y)
    if (!on) return
    const o = offscreenOrigin()
    win.setPosition(o.x, o.y)
  }
  for (const ev of ['resize', 'resized', 'move', 'moved', 'show'] as const) win.on(ev as 'resize', back)
  // center() moves without a move event on some platforms: wrap it too
  const center = win.center.bind(win)
  win.center = () => { center(); back() }
}

/** the JavaScript runner's process (runjs.ts, built beside index.js): a utilityProcess, no window, killed per run */
function forkJs(): JsChild {
  const c = utilityProcess.fork(join(__dirname, 'runjs.js'), ['--flutter-runjs'], { serviceName: 'Flutter code runner', stdio: 'ignore' })
  return {
    send: (m) => c.postMessage(m),
    onMessage: (fn) => { c.on('message', fn) },
    onExit: (fn) => { c.on('exit', (code) => fn(code)) },
    kill: () => { c.kill() }
  }
}

function createWindow(): void {
  // before the first frame: the system's theme (a board's own comes when one opens)
  nativeTheme.themeSource = themeSource(null, TEST, process.env['FLUTTER_TEST_SYSTEM_THEME'])
  const win = new BrowserWindow({
    backgroundColor: windowBackground(null, nativeTheme.shouldUseDarkColors),
    // off every display, and without the OS title bar: macOS pulls a framed window back until part of it shows
    // (Electron leaves a frameless window that may be larger than the screen where it was put); the page's size is
    // its content size either way
    ...(QUIET ? { ...offscreenOrigin(), frame: false, enableLargerThanScreen: true } : {}),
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
  // a quiet window is shown off-screen without taking focus, so a test run never jumps in front of the person's work
  // (still shown, so requestAnimationFrame keeps running)
  if (QUIET) {
    keepOffscreen(win)
    // and should something move it onto a display anyway, it shows nothing and lets every click through (the page
    // still renders and paints: tests drive it and capture it through the DevTools protocol, not the OS window)
    win.setOpacity(0)
    win.setIgnoreMouseEvents(true)
  }
  win.once('ready-to-show', () => (QUIET ? win.showInactive() : win.show()))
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
/** View › Performance Overlay (⌥⌘P) and Overview (⌘\\) */
const sendView: OnView = (cmd, win) => {
  menuWindow(win)?.webContents.send(cmd === 'overview' ? 'view:overview' : 'view:perf')
}

/** File › New Problem, Open Two Sum Demo, Boards…; View › Theme; Help › Ask Flutter for a Hint: the page does them */
const sendMenu: OnMenu = (cmd, win) => {
  menuWindow(win)?.webContents.send('menu:cmd', cmd)
  // a radio item checks itself on a click: the page's answer (app:theme) sets the checks; until then they stay as were
  syncMenu()
}

/** File › Export Recording… (the renderer builds it and asks main to save it) and Open Recording… */
const sendFile: OnFile = (cmd, win) => {
  const w = menuWindow(win)
  if (!w) return
  if (cmd === 'export') w.webContents.send('file:export')
  else void openRecording(w)
}

// macOS: a prohibited app (no Dock icon, no menu bar) can never be activated, by its launch or by anything else that
// tries to bring it in front (an accessory app still was, now and then, while other apps were switched); set before
// ready, so the launch itself never activates it. Its windows still render, off-screen.
if (QUIET && process.platform === 'darwin') app.setActivationPolicy('prohibited')

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate(appMenuTemplate(process.platform, sendEdit, sendView, sendFile, sendMenu)))
  syncMenu()
  const store = registerStoreIpc()
  if (store) registerBrainIpc(makeBrain(store))
  registerRecordingIpc()
  registerRunIpc(new Runner({ python: () => resolveBin('python3'), forget: () => resolveBin.forget('python3'), forkJs }))
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
