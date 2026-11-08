import { _electron as electron, type ElectronApplication } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

/** launch the built app in test mode with its own throwaway profile, removed once the app has exited */
export async function launchApp(): Promise<{ app: ElectronApplication; profile: string; close: () => Promise<void> }> {
  const profile = mkdtempSync(path.join(tmpdir(), 'flutter-test-'))
  const app = await electron.launch({
    args: [path.join(__dirname, '../../../out/main/index.js')],
    env: { ...process.env, FLUTTER_TEST: '1', FLUTTER_TEST_PROFILE: profile },
    colorScheme: 'light'
  })
  return {
    app,
    profile,
    close: async () => {
      await app.close()
      rmSync(profile, { recursive: true, force: true })
    }
  }
}
