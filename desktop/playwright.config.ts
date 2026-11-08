import { defineConfig } from '@playwright/test'

// the app under test runs in test mode: a throwaway profile and window.__test (electron.launch inherits this env)
process.env.FLUTTER_TEST = '1'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30000,
  workers: 1,
  reporter: 'list'
})
