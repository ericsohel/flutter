import 'katex/dist/katex.min.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'

// a file (or a link) dragged onto the window is not opened in place of the app: only text dropped into a text field
// keeps its default (main refuses any navigation too)
for (const t of ['dragover', 'drop'] as const) {
  addEventListener(t, (e) => {
    const el = e.target as HTMLElement | null
    const field = !!el && (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement || el.isContentEditable)
    if (!field || e.dataTransfer?.types.includes('Files')) e.preventDefault()
  })
}

createRoot(document.getElementById('root') as HTMLElement).render(<App />)
