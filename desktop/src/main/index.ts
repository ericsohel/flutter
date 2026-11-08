import { app, BrowserWindow, Menu } from 'electron'
import { join } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { registerStoreIpc } from './ipc'
import { appMenuTemplate } from './menu'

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
      additionalArguments: TEST ? ['--flutter-test'] : []
    }
  })
  win.once('ready-to-show', () => win.show())
  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate(appMenuTemplate()))
  registerStoreIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
