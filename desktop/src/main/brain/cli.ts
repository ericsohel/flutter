import { spawn as nodeSpawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, delimiter } from 'node:path'
import type { Readable, Writable } from 'node:stream'
import type { AskFailure } from '../../shared/api'
import { resolveBin } from './path'

/** why a run failed: `unavailable` (no `claude`, logged out, out of quota), `timeout` / `cancelled` (its abort's
 *  reason), or `failed` (anything else, an empty reply included). `kind` says which class of the CLI's own failure
 *  it was (see `classifyCli`); `until` (epoch ms), for a usage limit: when the CLI says it resets, or a floor */
export class CliError extends Error {
  constructor(readonly code: AskFailure, message: string, readonly kind?: CliFailureKind, readonly until?: number) {
    super(message); this.name = 'CliError'
  }
}

/** `login`: logged out or a bad key (unavailable until `claude auth status` says otherwise); `limit`: the plan's usage
 *  is spent (unavailable until it resets, whatever auth status says); `transient`: a 429, overload, 5xx or network
 *  error (this call failed, Claude is still there); `other`: any other failure */
export type CliFailureKind = 'login' | 'limit' | 'transient' | 'other'

/** with no reset time the CLI can be read for, a usage limit keeps Flutter offline at least this long */
export const LIMIT_FLOOR_MS = 15 * 60_000
/** a parsed reset further out than this is not believed (the floor is used) */
const LIMIT_MAX_MS = 8 * 24 * 3_600_000

// The wording below was taken from the claude CLI's own messages (2.1.304, strings in its binary), plus the older
// `Claude AI usage limit reached|<epoch>` form and the API's error types.
/** the server throttling, which the CLI says is "not your usage limit": checked first, it contains those words */
const NOT_LIMIT = /not your usage limit/i
/** the plan's quota: "You've hit your session limit · resets 3pm", "Claude AI usage limit reached|1762000000",
 *  "You're out of extra usage", "Credit balance is too low", "monthly spend limit" */
const LIMIT = /usage limit|(?:usage|session|weekly|opus) limit reached|you['’]ve hit your|you['’]ve reached your|out of (?:extra )?usage|out of usage credits|credit balance|spend limit|limit will reset|\|\d{10,13}\b/i
/** a login the CLI cannot use */
const LOGIN = /not logged in|\/login|invalid api key|oauth token|authenticat/i
/** a call that may work next time: throttling, overload, a server error, the network */
const TRANSIENT = /\b429\b|rate.?limit|overloaded|high load|\b5\d\d\b|server error|api_error|temporarily|timed? ?out|ECONNRESET|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|EPIPE|network|connection (?:lost|closed|refused|error|reset)|fetch failed|socket hang up/i

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** when a usage limit message says it resets, as epoch ms, or null: `…|<epoch seconds or ms>`, `resets in 2h 30m`,
 *  `resets 3pm`, `resets 3:30pm (Europe/London)`, `resets Nov 10, 3pm`, `limit will reset at 5pm` (a clock time is
 *  read in local time, the CLI's own; a time already past today is tomorrow's) */
export function limitReset(msg: string, now: number): number | null {
  const epoch = /\|(\d{10,13})\b/.exec(msg)
  if (epoch) {
    const v = Number(epoch[1])
    return epoch[1].length <= 10 ? v * 1000 : v
  }
  const rel = /resets? in\s+(?:(\d+)\s*d(?:ays?)?)?\s*(?:(\d+)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:utes?)?)?)?/i.exec(msg)
  if (rel && (rel[1] || rel[2] || rel[3])) return now + ((+(rel[1] ?? 0) * 24 + +(rel[2] ?? 0)) * 60 + +(rel[3] ?? 0)) * 60_000
  const at = /resets?(?:\s+at)?\s+(?:([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(msg)
  if (!at || (!at[4] && !at[5])) return null
  let h = +at[3]
  const m = at[4] ? +at[4] : 0
  const ap = at[5]?.toLowerCase()
  if (h > 23 || m > 59 || (ap && (h < 1 || h > 12))) return null
  if (ap === 'pm' && h < 12) h += 12
  if (ap === 'am' && h === 12) h = 0
  const d = new Date(now)
  if (at[1]) {
    const mon = MONTHS.indexOf(at[1].slice(0, 3).toLowerCase())
    if (mon < 0) return null
    d.setMonth(mon, +at[2])
    d.setHours(h, m, 0, 0)
    if (d.getTime() < now - 86_400_000) d.setFullYear(d.getFullYear() + 1)
    return d.getTime()
  }
  d.setHours(h, m, 0, 0)
  if (d.getTime() <= now) d.setDate(d.getDate() + 1)
  return d.getTime()
}

/** a CLI failure's text as a CliError of its class (`now` for a usage limit's reset time) */
export function classifyCli(msg: string, now: number = Date.now()): CliError {
  const text = msg.trim().slice(0, 500) || 'claude failed'
  if (NOT_LIMIT.test(msg)) return new CliError('failed', text, 'transient')
  if (LIMIT.test(msg)) {
    const r = limitReset(msg, now)
    const until = r !== null && r > now && r - now <= LIMIT_MAX_MS ? r : now + LIMIT_FLOOR_MS
    return new CliError('unavailable', text, 'limit', until)
  }
  if (LOGIN.test(msg)) return new CliError('unavailable', text, 'login')
  if (TRANSIENT.test(msg)) return new CliError('failed', text, 'transient')
  return new CliError('failed', text, 'other')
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

const classify = (msg: string): CliError => classifyCli(msg)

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
  if (!bin) throw new CliError('unavailable', 'claude is not on PATH', 'login')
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
    child.on('error', (e) => finish(() => reject(new CliError('unavailable', `claude could not start: ${e.message}`, 'login'))))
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
