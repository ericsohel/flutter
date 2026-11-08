import { spawn as nodeSpawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, delimiter } from 'node:path'
import type { Readable, Writable } from 'node:stream'
import type { AskFailure } from '../../shared/api'
import { resolveBin } from './path'

/** why a run failed: `unavailable` (no `claude`, logged out, out of quota), `timeout` / `cancelled` (its abort's
 *  reason), or `failed` (anything else, an empty reply included) */
export class CliError extends Error {
  constructor(readonly code: AskFailure, message: string) { super(message); this.name = 'CliError' }
}

/** replaces Claude Code's own system prompt: the agent's prompt carries all the instructions */
export const SYSTEM_PROMPT =
  'You are a component inside a learning app. Follow the instructions in the message exactly and reply with only what it asks for.'

/** after `-p --model <model>`: the trial bridge's flags (S30-34) with text output swapped for streaming, and each
 *  call kept apart from the person's own Claude Code setup: no user/project settings or hooks, no skills or slash
 *  commands, no session file (the OAuth login still works; `--bare` would drop it). No tools and a one-line system
 *  prompt in place of Claude Code's own: a call is the agent's prompt and little else (about 0.9k tokens of input
 *  on "say hi", from 32k). `--disallowedTools` takes a list, so it stays last. */
export const CLAUDE_ARGS: readonly string[] = [
  '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--strict-mcp-config',
  '--setting-sources', '', '--no-session-persistence', '--disable-slash-commands',
  '--tools', '', '--system-prompt', SYSTEM_PROMPT,
  '--disallowedTools', 'Bash,Edit,Write,Read,WebFetch,WebSearch,Glob,Grep,Task,NotebookEdit'
]

/** the part of a child process the runner uses */
export interface ChildLike {
  stdout: Readable
  stderr: Readable
  stdin: Writable
  kill(signal?: NodeJS.Signals): boolean
  on(ev: 'close', fn: (code: number | null, signal: NodeJS.Signals | null) => void): unknown
  on(ev: 'error', fn: (e: Error) => void): unknown
}
export interface CliDeps {
  bin: () => Promise<string | null>
  spawn: (cmd: string, args: string[], opts: { cwd: string; env: NodeJS.ProcessEnv }) => ChildLike
}
const defaultDeps: CliDeps = {
  bin: () => resolveBin('claude'),
  spawn: (cmd, args, opts) => nodeSpawn(cmd, args, { ...opts, stdio: ['pipe', 'pipe', 'pipe'] })
}

/** the CLI's words for a login it cannot use, or a plan out of quota: Claude is unavailable, not the call broken */
const UNAVAILABLE = /not logged in|\/login|invalid api key|oauth token|authenticat|credit balance|usage limit|rate limit|limit reached/i
const classify = (msg: string): CliError =>
  new CliError(UNAVAILABLE.test(msg) ? 'unavailable' : 'failed', msg.trim().slice(0, 500) || 'claude failed')

/** how long a killed process gets to exit on SIGTERM before SIGKILL */
const KILL_GRACE_MS = 3000
const STDERR_MAX = 8192

type StreamLine = {
  type?: string
  event?: { type?: string; delta?: { type?: string; text?: unknown } }
  message?: { content?: { type?: string; text?: unknown }[] }
  subtype?: string
  is_error?: boolean
  result?: unknown
}

/**
 * One `claude -p` run: the prompt on stdin, cwd the OS temp dir, the person's own login (no key handling). Each
 * stream-json text delta goes to `onDelta` as it arrives; resolves the final `result` text (trimmed).
 * Throws a CliError: an abort kills the process and throws with the abort's reason (`timeout`, else `cancelled`).
 */
export async function runClaude(
  prompt: string, model: string, signal: AbortSignal, onDelta: (text: string) => void, deps: CliDeps = defaultDeps
): Promise<string> {
  const aborted = () => new CliError(signal.reason === 'timeout' ? 'timeout' : 'cancelled', `aborted: ${String(signal.reason)}`)
  if (signal.aborted) throw aborted()
  const bin = await deps.bin()
  if (!bin) throw new CliError('unavailable', 'claude is not on PATH')
  if (signal.aborted) throw aborted()

  // the CLI may need its own dir on PATH (an app opened from Finder has launchd's bare PATH)
  const env = { ...process.env, PATH: [dirname(bin), process.env['PATH'] ?? ''].filter(Boolean).join(delimiter) }
  const child = deps.spawn(bin, ['-p', '--model', model, ...CLAUDE_ARGS], { cwd: tmpdir(), env })

  return new Promise<string>((resolve, reject) => {
    let settled = false
    let buf = ''
    let stderr = ''
    let deltas = ''
    let assistant: string | null = null
    let result: StreamLine | null = null
    let killTimer: ReturnType<typeof setTimeout> | null = null

    const finish = (f: () => void) => {
      if (settled) return
      settled = true
      signal.removeEventListener('abort', onAbort)
      f()
    }
    const onAbort = () => {
      child.kill('SIGTERM')
      killTimer = setTimeout(() => child.kill('SIGKILL'), KILL_GRACE_MS)
      killTimer.unref?.()
      finish(() => reject(aborted()))
    }
    signal.addEventListener('abort', onAbort, { once: true })

    const line = (l: string) => {
      if (!l.trim()) return
      let o: StreamLine
      try { o = JSON.parse(l) as StreamLine } catch { return }
      if (o.type === 'stream_event' && o.event?.type === 'content_block_delta' && o.event.delta?.type === 'text_delta') {
        const t = o.event.delta.text
        if (typeof t === 'string' && t && !settled) { deltas += t; onDelta(t) }
      } else if (o.type === 'assistant') {
        const t = (o.message?.content ?? []).filter((c) => c.type === 'text' && typeof c.text === 'string').map((c) => c.text as string).join('')
        assistant = (assistant ?? '') + t
      } else if (o.type === 'result') {
        result = o
      }
    }

    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (d: string) => {
      buf += d
      let i: number
      while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1) }
    })
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (d: string) => { if (stderr.length < STDERR_MAX) stderr += d })
    child.on('error', (e) => finish(() => reject(new CliError('unavailable', `claude could not start: ${e.message}`))))
    child.on('close', (code) => {
      if (killTimer) clearTimeout(killTimer)
      line(buf); buf = ''
      finish(() => {
        const r = result as StreamLine | null
        if (r && (r.is_error || r.subtype !== 'success')) {
          return reject(classify(typeof r.result === 'string' && r.result ? r.result : stderr || `claude: ${r.subtype ?? 'error'}`))
        }
        if (!r && code !== 0) return reject(classify(stderr || `claude exited with ${code}`))
        const text = (r && typeof r.result === 'string' ? r.result : assistant ?? deltas).trim()
        if (!text) return reject(new CliError('failed', 'empty reply'))
        resolve(text)
      })
    })

    child.stdin.on('error', () => { /* the process exited before reading its prompt: its close says why */ })
    child.stdin.end(prompt)
  })
}
