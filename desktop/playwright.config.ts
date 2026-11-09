import { defineConfig } from '@playwright/test'

// the app under test runs in test mode: a throwaway profile and window.__test (electron.launch inherits this env)
process.env.FLUTTER_TEST = '1'

export default defineConfig({
  testDir: 'tests/e2e',
  // the packaged-app check needs `npm run dist` first: it runs on its own (npm run e2e:packaged)
  testIgnore: 'packaged.spec.ts',
  timeout: 30000,
  workers: 1,
  reporter: 'list'
})
