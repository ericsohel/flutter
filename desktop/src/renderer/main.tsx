import 'katex/dist/katex.min.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'

createRoot(document.getElementById('root') as HTMLElement).render(<App />)
