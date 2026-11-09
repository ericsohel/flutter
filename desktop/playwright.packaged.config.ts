import { defineConfig } from '@playwright/test'

// the packaged app (dist/mac-arm64/Flutter.app, built by `npm run dist`): `npm run e2e:packaged`
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: 'packaged.spec.ts',
  timeout: 60000,
  workers: 1,
  reporter: 'list'
})
