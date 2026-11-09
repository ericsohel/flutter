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
  return {
    app,
    profile,
    close: async () => {
      await app.close()
      if (!opts.profile) rmSync(profile, { recursive: true, force: true })
    }
  }
}
