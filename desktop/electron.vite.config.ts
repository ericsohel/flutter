import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

// Dev only: Vite HMR needs a websocket and React Fast Refresh injects an inline
// preamble. Production keeps the exact CSP from index.html.
const devCsp = (): Plugin => ({
  name: 'flutter-dev-csp',
  apply: 'serve',
  transformIndexHtml(html) {
    return html.replace(
      /(content="default-src 'self';)/,
      "$1 script-src 'self' 'unsafe-inline'; connect-src 'self' ws://localhost:* http://localhost:*;"
    )
  }
})

export default defineConfig({
  main: { plugins: [externalizeDepsPlugin()] },
  preload: { plugins: [externalizeDepsPlugin()] },
  // fonts (KaTeX's included) stay files: the CSP allows no data: fonts
  renderer: { plugins: [react(), devCsp()], build: { assetsInlineLimit: 0 } }
})
