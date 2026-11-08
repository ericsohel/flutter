import { execFile } from 'node:child_process'

/** run a command, never rejecting on a non-zero exit (only when it cannot run at all) */
export type Exec = (cmd: string, args: string[], env?: NodeJS.ProcessEnv) => Promise<{ code: number; stdout: string }>

export const execQuiet: Exec = (cmd, args, env) =>
  new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 10_000, maxBuffer: 1 << 20, encoding: 'utf8', env: env ? { ...process.env, ...env } : process.env }, (err, stdout) => {
      const c = (err as { code?: unknown } | null)?.code
      // a string code (ENOENT and the like): the command itself could not run
      if (typeof c === 'string') return reject(err)
      // a number: its exit code; neither (killed by the timeout): -1
      resolve({ code: err ? (typeof c === 'number' ? c : -1) : 0, stdout: String(stdout ?? '') })
    })
  })

export type BinName = 'claude' | 'python3'
export type ResolveBin = ((name: BinName) => Promise<string | null>) & { forget(name: BinName): void }

/**
 * Where `name` lives, as the person's login shell sees it. An app opened from Finder gets launchd's bare PATH, not
 * the shell's, so `claude` (often in ~/.local/bin or a node manager's dir) would not be found by a plain spawn.
 * `zsh -ilc 'command -v <name>'` runs once per name; the answer (a path, or null) is cached until `forget`.
 */
export function makeResolveBin(exec: Exec = execQuiet): ResolveBin {
  const cache = new Map<BinName, Promise<string | null>>()
  const look = async (name: BinName): Promise<string | null> => {
    try {
      const r = await exec('zsh', ['-ilc', `command -v ${name}`])
      if (r.code !== 0) return null
      // a login shell may print a banner first; an alias or function is not something we can spawn
      const lines = r.stdout.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('/'))
      return lines.length ? lines[lines.length - 1] : null
    } catch {
      return null
    }
  }
  const resolve = ((name: BinName) => {
    let p = cache.get(name)
    if (!p) { p = look(name); cache.set(name, p) }
    return p
  }) as ResolveBin
  resolve.forget = (name) => { cache.delete(name) }
  return resolve
}

/** the app's one resolver (Plan 3's code runner reuses it for python3) */
export const resolveBin: ResolveBin = makeResolveBin()
