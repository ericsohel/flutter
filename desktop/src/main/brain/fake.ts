import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROLES, type AskFailure, type BrainStatus, type Role } from '../../shared/api'
import { CliError } from './cli'
import type { Runner } from './brain'

/** a canned reply: its text, or an error to throw; `delayMs` is how long the whole reply takes. `pieces`: the text
 *  as the deltas it streams in (joined, it is the reply), one every `gapMs` (default delayMs / pieces), so a coach
 *  note can arrive sentence by sentence */
type Reply = string | { text?: string; pieces?: string[]; gapMs?: number; delayMs?: number; error?: AskFailure }
/** `tests/fixtures/brain/<name>.json`: role → replies (used in turn, round and round), an optional default delay
 *  and an optional status (default available) */
type Script = Partial<Record<Role, Reply[]>> & { delayMs?: number; status?: BrainStatus }

/** how many pieces a canned reply streams in */
const PIECES = 4

/**
 * The FLUTTER_TEST runner: no `claude`, no network. Replies come from a fixture file and stream in a few pieces
 * over their delay; an abort ends one with the abort's reason, as the real runner does.
 */
export function loadFake(dir: string, name: string): { run: Runner; check: () => Promise<BrainStatus> } {
  const script = JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8')) as Script
  const turn = new Map<Role, number>()
  const run: Runner = (_prompt, _model, signal, onDelta, role) =>
    new Promise<string>((resolve, reject) => {
      const list = ROLES.includes(role) ? script[role] : undefined
      if (!list || !list.length) return reject(new CliError('failed', `no fake reply for ${role}`))
      const i = turn.get(role) ?? 0
      turn.set(role, i + 1)
      const r = list[i % list.length]
      const reply = typeof r === 'string' ? { text: r } : r
      let delay = reply.delayMs ?? script.delayMs ?? 0
      const timers: ReturnType<typeof setTimeout>[] = []
      const onAbort = () => {
        timers.forEach(clearTimeout)
        reject(new CliError(signal.reason === 'timeout' ? 'timeout' : 'cancelled', 'aborted'))
      }
      if (signal.aborted) return onAbort()
      signal.addEventListener('abort', onAbort, { once: true })
      const done = (f: () => void) => timers.push(setTimeout(() => { signal.removeEventListener('abort', onAbort); f() }, delay))
      if (reply.error) return done(() => reject(new CliError(reply.error!, `scripted ${reply.error}`)))
      let text = reply.text ?? ''
      if (Array.isArray(reply.pieces)) {
        const ps = reply.pieces.map(String)
        text = ps.join('')
        const gap = reply.gapMs ?? delay / Math.max(1, ps.length)
        ps.forEach((piece, k) => timers.push(setTimeout(() => onDelta(piece), gap * k)))
        delay = Math.max(delay, gap * ps.length)
      } else {
        const size = Math.max(1, Math.ceil(text.length / PIECES))
        for (let k = 0, at = 0; at < text.length; k++, at += size) {
          const piece = text.slice(at, at + size)
          timers.push(setTimeout(() => onDelta(piece), (delay * k) / PIECES))
        }
      }
      done(() => (text.trim() ? resolve(text) : reject(new CliError('failed', 'empty reply'))))
    })
  return { run, check: async () => script.status ?? { available: true } }
}
