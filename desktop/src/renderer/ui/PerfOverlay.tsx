/**
 * The performance overlay (View › Performance Overlay, ⌥⌘P; hidden by default): the observed frame rate, the p95
 * main-thread frame time over the last ~2 s, and the last layout solve's time (in the worker).
 * While shown it turns the frame meter on and reads it four times a second; it never renders per frame.
 */
import { useEffect, useState } from 'react'
import { frameMeter } from '../motion/meter'

const WINDOW = 240 // frames: 2 s at 120 Hz
const POLL_MS = 250

interface Props {
  /** the last solve's time (ms) */
  solveMs(): number
}

export function PerfOverlay({ solveMs }: Props) {
  const [shown, setShown] = useState(false)
  const [text, setText] = useState({ fps: '–', p95: '–', solve: '–' })
  useEffect(() => window.flutter.onTogglePerf(() => setShown((s) => !s)), [])
  useEffect(() => {
    if (!shown) return
    const release = frameMeter.hold()
    const read = () => {
      const s = frameMeter.stats(WINDOW)
      setText({ fps: s.fps ? s.fps.toFixed(0) : '–', p95: s.frames ? s.frame.p95.toFixed(1) : '–', solve: solveMs().toFixed(1) })
    }
    read()
    const id = setInterval(read, POLL_MS)
    return () => {
      clearInterval(id)
      release()
    }
  }, [shown, solveMs])
  if (!shown) return null
  return (
    <div className="perf" id="perf" role="status" aria-label="Performance">
      <span><b>{text.fps}</b> fps</span>
      <span>p95 <b>{text.p95}</b> ms</span>
      <span>solve <b>{text.solve}</b> ms</span>
    </div>
  )
}
