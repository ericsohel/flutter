import { defineConfig } from '@playwright/test'

// the opt-in live check (scripts/live.sh): the app in test mode (a throwaway profile, window.__test), but
// FLUTTER_LIVE=1 puts the person's real `claude` CLI behind the Brain. It uses plan usage: never part of `npm run e2e`.
process.env.FLUTTER_TEST = '1'

export default defineConfig({
  testDir: 'tests/live',
  timeout: 20 * 60 * 1000,
  workers: 1,
  reporter: 'list'
})
