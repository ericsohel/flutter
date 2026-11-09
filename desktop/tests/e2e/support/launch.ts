import { _electron as electron, type ElectronApplication } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

/**
 * launch the built app in test mode with its own throwaway profile, removed once the app has exited; pass `profile`
 * to launch on an existing one (a relaunch), which `close` then leaves in place
 */
export async function launchApp(
  opts: { profile?: string; recordVideo?: { dir: string; size: { width: number; height: number } }; env?: Record<string, string> } = {}
): Promise<{ app: ElectronApplication; profile: string; close: () => Promise<void> }> {
  const profile = opts.profile ?? mkdtempSync(path.join(tmpdir(), 'flutter-test-'))
  const app = await electron.launch({
    args: [path.join(__dirname, '../../../out/main/index.js')],
    // FLUTTER_LIVE is '0' unless the caller passes it: an exported FLUTTER_LIVE=1 never sends a default spec to the real CLI
    env: { ...process.env, FLUTTER_TEST: '1', FLUTTER_TEST_PROFILE: profile, FLUTTER_LIVE: '0', ...(opts.env ?? {}) },
    colorScheme: 'light',
    ...(opts.recordVideo ? { recordVideo: opts.recordVideo } : {})
  })
  // an app that dies under a test says how: the process's exit code or signal, and main's word on a renderer or
  // child process that went away (Task 4b fix round 1: a perf window once closed mid-replay with no trace)
  let closing = false
  app.process().once('exit', (code, signal) => {
    // a test may end the app itself (a relaunch): only a failure or a signal is worth a word
    if (!closing && (code !== 0 || signal)) console.error(`[launchApp] Electron exited unexpectedly: code ${code}, signal ${signal}`)
  })
  await app.evaluate(({ app: a }) => {
    a.on('render-process-gone', (_e, _w, d) => console.error('[main] render-process-gone ' + JSON.stringify(d)))
    a.on('child-process-gone', (_e, d) => console.error('[main] child-process-gone ' + JSON.stringify(d)))
  }).catch(() => {})
  app.process().stderr?.on('data', (b: Buffer) => {
    const t = String(b)
    if (/\[main\] (render|child)-process-gone/.test(t)) console.error(t.trim())
  })
  return {
    app,
    profile,
    close: async () => {
      closing = true
      await app.close()
      if (!opts.profile) rmSync(profile, { recursive: true, force: true })
    }
  }
}

/** click an app menu item by its id (main/menu.ts), as the person would from the menu bar */
export const menuClick = (app: ElectronApplication, id: string): Promise<void> =>
  app.evaluate(({ Menu }, id) => { Menu.getApplicationMenu()!.getMenuItemById(id)!.click() }, id)
/** an app menu item's checked and enabled state */
export const menuItem = (app: ElectronApplication, id: string): Promise<{ checked: boolean; enabled: boolean }> =>
  app.evaluate(({ Menu }, id) => { const i = Menu.getApplicationMenu()!.getMenuItemById(id)!; return { checked: i.checked, enabled: i.enabled } }, id)
