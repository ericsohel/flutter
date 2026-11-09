import { describe, it, expect } from 'vitest'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CLAUDE_ARGS, CliError, LIMIT_FLOOR_MS, classifyCli, limitReset, runClaude, type CliDeps } from '../../src/main/brain/cli'
import { makeResolveBin } from '../../src/main/brain/path'

/** recorded once from `claude -p --output-format stream-json --verbose --include-partial-messages` on "say hi"
 *  (trimmed: the hook lines, the long init tool list and the usage blocks removed) */
const FIXTURE = readFileSync(join(__dirname, '../fixtures/brain/stream-hi.jsonl'), 'utf8')

/** a fake child process: the test writes its stdout and stderr and decides how it exits */
class FakeChild extends EventEmitter {
  stdout = new PassThrough()
  stderr = new PassThrough()
  stdin = new PassThrough()
  killed: string[] = []
  input = ''
  constructor() { super(); this.stdin.on('data', (d: Buffer) => { this.input += d.toString() }) }
  kill(sig: string = 'SIGTERM'): boolean { this.killed.push(sig); return true }
  /** emit `text` in `size`-byte chunks, then exit */
  async play(text: string, code = 0, size = 7): Promise<void> {
    for (let i = 0; i < text.length; i += size) { this.stdout.write(text.slice(i, i + size)); await new Promise((r) => setImmediate(r)) }
    this.stdout.end(); this.stderr.end()
    this.emit('close', code, null)
  }
}

function deps(child: FakeChild, bin: string | null = '/usr/local/bin/claude') {
  const spawned: { cmd: string; args: string[]; cwd?: string }[] = []
  const d: CliDeps = {
    bin: async () => bin,
    spawn: (cmd, args, o) => { spawned.push({ cmd, args, cwd: o.cwd }); return child as never }
  }
  return { d, spawned }
}
const never = new AbortController().signal

describe('runClaude', () => {
  it('forwards the recorded stream-json text deltas in order and returns the final result text', async () => {
    const child = new FakeChild()
    const { d, spawned } = deps(child)
    const deltas: string[] = []
    const p = runClaude('say hi', 'claude-haiku-5-5', never, (x) => deltas.push(x), d)
    await new Promise((r) => setImmediate(r))
    await child.play(FIXTURE)
    expect(await p).toBe('Hi! What can I help you with today?')
    expect(deltas).toEqual(['Hi! What', ' can I help you with today', '?'])
    expect(child.input).toBe('say hi')
    expect(spawned).toEqual([{ cmd: '/usr/local/bin/claude', args: ['-p', '--model', 'claude-haiku-5-5', ...CLAUDE_ARGS], cwd: tmpdir() }])
  })

  it('runs with the bridge\'s flags plus streaming, apart from the person\'s own Claude Code setup', () => {
    expect(CLAUDE_ARGS).toEqual([
      '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--strict-mcp-config',
      '--setting-sources', '', '--no-session-persistence', '--disable-slash-commands',
      '--tools', '', '--system-prompt', 'You are a component inside a learning app. Follow the instructions in the message exactly and reply with only what it asks for.',
      '--disallowedTools', 'Bash,Edit,Write,Read,WebFetch,WebSearch,Glob,Grep,Task,NotebookEdit'
    ])
  })

  it('empty output throws failed (the bridge answered an empty ok)', async () => {
    for (const out of ['', '{"type":"result","subtype":"success","is_error":false,"result":"   "}\n']) {
      const child = new FakeChild()
      const p = runClaude('x', 'm', never, () => {}, deps(child).d)
      await new Promise((r) => setImmediate(r))
      await child.play(out)
      await expect(p).rejects.toMatchObject({ code: 'failed' })
    }
  })

  it('a non-zero exit without a result throws failed with the stderr', async () => {
    const child = new FakeChild()
    const p = runClaude('x', 'm', never, () => {}, deps(child).d)
    await new Promise((r) => setImmediate(r))
    child.stderr.write('Error: something broke\n')
    await child.play('', 1)
    await expect(p).rejects.toMatchObject({ code: 'failed', message: expect.stringContaining('something broke') })
  })

  it('a login error (in the result or on stderr) throws unavailable with the reason', async () => {
    const child = new FakeChild()
    const p = runClaude('x', 'm', never, () => {}, deps(child).d)
    await new Promise((r) => setImmediate(r))
    await child.play('{"type":"result","subtype":"success","is_error":true,"result":"Not logged in · Please run /login"}\n', 1)
    await expect(p).rejects.toMatchObject({ code: 'unavailable', message: 'Not logged in · Please run /login' })

    const c2 = new FakeChild()
    const p2 = runClaude('x', 'm', never, () => {}, deps(c2).d)
    await new Promise((r) => setImmediate(r))
    c2.stderr.write('Invalid API key · Please run /login\n')
    await c2.play('', 1)
    await expect(p2).rejects.toMatchObject({ code: 'unavailable' })
  })

  it('an error result that is not about the login throws failed', async () => {
    const child = new FakeChild()
    const p = runClaude('x', 'm', never, () => {}, deps(child).d)
    await new Promise((r) => setImmediate(r))
    await child.play('{"type":"result","subtype":"error_during_execution","is_error":true,"result":"overloaded"}\n', 1)
    await expect(p).rejects.toMatchObject({ code: 'failed' })
  })

  it('skips lines that are not JSON or not text deltas', async () => {
    const child = new FakeChild()
    const deltas: string[] = []
    const p = runClaude('x', 'm', never, (t) => deltas.push(t), deps(child).d)
    await new Promise((r) => setImmediate(r))
    await child.play([
      'not json',
      '{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"hm"}}}',
      '{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"ok"}}}',
      '{"type":"result","subtype":"success","is_error":false,"result":"ok"}'
    ].join('\n'))
    expect(await p).toBe('ok')
    expect(deltas).toEqual(['ok'])
  })

  it('an abort kills the process and throws with the abort\'s reason', async () => {
    const child = new FakeChild()
    const ac = new AbortController()
    const p = runClaude('x', 'm', ac.signal, () => {}, deps(child).d)
    await new Promise((r) => setImmediate(r))
    child.stdout.write('{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"half"}}}\n')
    ac.abort('timeout')
    await expect(p).rejects.toMatchObject({ code: 'timeout' })
    expect(child.killed).toEqual(['SIGTERM'])

    const c2 = new FakeChild()
    const ac2 = new AbortController()
    ac2.abort('cancelled')
    await expect(runClaude('x', 'm', ac2.signal, () => {}, deps(c2).d)).rejects.toMatchObject({ code: 'cancelled' })
  })

  it('claude missing from PATH, or failing to start, throws unavailable', async () => {
    await expect(runClaude('x', 'm', never, () => {}, deps(new FakeChild(), null).d)).rejects.toMatchObject({ code: 'unavailable', message: 'claude is not on PATH' })
    const child = new FakeChild()
    const p = runClaude('x', 'm', never, () => {}, deps(child).d)
    await new Promise((r) => setImmediate(r))
    child.emit('error', Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }))
    await expect(p).rejects.toBeInstanceOf(CliError)
    await expect(p).rejects.toMatchObject({ code: 'unavailable' })
  })
})

describe('classifyCli: the CLI\'s failures in three classes', () => {
  // the wording is the claude CLI's own (2.1.304: strings in its binary), plus the older `…|<epoch>` usage-limit form
  const NOW = new Date(2026, 10, 8, 13, 0, 0).getTime() // 1 pm local

  it('logged out or a bad key: unavailable, class login', () => {
    for (const m of ['Not logged in · Please run /login', 'Invalid API key · Please run /login',
      'API Error: 401 {"type":"error","error":{"type":"authentication_error","message":"OAuth token has expired"}}',
      'OAuth token revoked · Please run /login']) {
      expect(classifyCli(m, NOW)).toMatchObject({ code: 'unavailable', kind: 'login', until: undefined })
    }
  })

  it('a usage limit: unavailable, class limit, until the printed reset time', () => {
    const epoch = 1_762_650_000
    expect(classifyCli(`Claude AI usage limit reached|${epoch}`, epoch * 1000 - 3_600_000)).toMatchObject({ code: 'unavailable', kind: 'limit', until: epoch * 1000 })
    const at3 = new Date(2026, 10, 8, 15, 0, 0).getTime()
    expect(classifyCli('You\'ve hit your session limit · resets 3pm (Europe/London)', NOW)).toMatchObject({ code: 'unavailable', kind: 'limit', until: at3 })
    expect(classifyCli('You\'ve hit your weekly limit · resets Nov 10, 9:30am', NOW).until).toBe(new Date(2026, 10, 10, 9, 30, 0).getTime())
    expect(classifyCli('Your limit will reset at 5pm', NOW).until).toBe(new Date(2026, 10, 8, 17, 0, 0).getTime())
    // a clock time already past today is tomorrow's
    expect(classifyCli('Usage limit reached · resets 11am', NOW).until).toBe(new Date(2026, 10, 9, 11, 0, 0).getTime())
  })

  it('a usage limit with no reset time it can read: at least 15 minutes', () => {
    for (const m of ['Usage limit reached', 'You\'re out of extra usage', 'Credit balance is too low',
      'You\'ve hit your monthly spend limit.', 'Claude AI usage limit reached']) {
      expect(classifyCli(m, NOW)).toMatchObject({ code: 'unavailable', kind: 'limit', until: NOW + LIMIT_FLOOR_MS })
    }
    expect(LIMIT_FLOOR_MS).toBe(15 * 60_000)
  })

  it('throttling, overload, a server error or the network: failed for this call only, class transient', () => {
    for (const m of ['Server is temporarily limiting requests (not your usage limit)',
      'API Error: 429 {"type":"error","error":{"type":"rate_limit_error","message":"Rate limit exceeded"}}',
      'Repeated 529 Overloaded errors', 'API Error: 529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}',
      'API Error: 500 {"type":"error","error":{"type":"api_error","message":"Internal server error"}}',
      'Opus is experiencing high load, please use /model to switch to Sonnet', 'Request timed out',
      'Connection lost', 'fetch failed', 'connect ECONNREFUSED 127.0.0.1:443', 'Rate limit reached for requests']) {
      expect(classifyCli(m, NOW)).toMatchObject({ code: 'failed', kind: 'transient' })
    }
    expect(classifyCli('Error: something broke', NOW)).toMatchObject({ code: 'failed', kind: 'other' })
  })

  it('reads "resets in 2h 30m" and rejects a nonsense time', () => {
    expect(limitReset('Usage limit reached · resets in 2h 30m', NOW)).toBe(NOW + 150 * 60_000)
    expect(limitReset('Usage limit reached · resets 25:99', NOW)).toBeNull()
    expect(limitReset('Usage limit reached', NOW)).toBeNull()
  })

  it('a usage limit in a run\'s error result throws unavailable with its until', async () => {
    const child = new FakeChild()
    const p = runClaude('x', 'm', never, () => {}, deps(child).d)
    await new Promise((r) => setImmediate(r))
    const at = Math.floor(Date.now() / 1000) + 7200
    await child.play(`{"type":"result","subtype":"success","is_error":true,"result":"Claude AI usage limit reached|${at}"}\n`, 1)
    await expect(p).rejects.toMatchObject({ code: 'unavailable', kind: 'limit', until: at * 1000 })
  })
})

describe('resolveBin', () => {
  it('asks a login shell once (an app opened from Finder lacks its PATH) and caches the answer', async () => {
    const calls: string[][] = []
    const resolve = makeResolveBin(async (cmd, args) => {
      calls.push([cmd, ...args])
      // a login shell may print a banner before the answer
      return { code: 0, stdout: 'Welcome back\n/Users/e/.local/bin/claude\n' }
    })
    expect(await resolve('claude')).toBe('/Users/e/.local/bin/claude')
    expect(await resolve('claude')).toBe('/Users/e/.local/bin/claude')
    expect(calls).toEqual([['zsh', '-ilc', 'command -v claude']])
  })
  it('is null when the shell does not find it (and that too is cached until forgotten)', async () => {
    let n = 0
    const resolve = makeResolveBin(async () => { n++; return { code: 1, stdout: '' } })
    expect(await resolve('python3')).toBeNull()
    expect(await resolve('python3')).toBeNull()
    expect(n).toBe(1)
    resolve.forget('python3')
    expect(await resolve('python3')).toBeNull()
    expect(n).toBe(2)
  })
  it('an alias or a shell failure is not a path', async () => {
    expect(await makeResolveBin(async () => ({ code: 0, stdout: 'claude: aliased to foo\n' }))('claude')).toBeNull()
    expect(await makeResolveBin(async () => { throw new Error('no zsh') })('claude')).toBeNull()
  })
})
