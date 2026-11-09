/**
 * The JavaScript runner's process (Plan 3 Task 1): the Runner (runner.ts) starts one per run, in an Electron
 * utilityProcess (the unit tests fork it with Node), sends it the source, and kills it at the time limit. Here the
 * source runs in a fresh `vm` context with a captured `console`, the timers and nothing else of Node's (no require, no process).
 * The context is NOT a security boundary (vm never is): see runner.ts for the known limit.
 *
 * The source is an async function's body, so `await` works and a `return` value is printed when nothing else was
 * (the prototype's runJs, app/lantern/lantern.html L677). console.log/error/warn/info print their arguments, a
 * string as it is and anything else as JSON. Output past the cap stops the program with `…output cut`.
 *
 * Kept free of imports beyond node: built-ins and of TypeScript-only syntax, so Node can run the source file itself.
 * It answers only when started with `--flutter-runjs` (importing it elsewhere does nothing).
 */
import vm from 'node:vm'

const CAP = 64 * 1024
const CUT = '…output cut'

/** thrown by console.log once the output is past the cap: it ends the program */
const FULL = Symbol('full')

const show = (x: unknown): string => {
  if (typeof x === 'string') return x
  try {
    const j = JSON.stringify(x)
    return j === undefined ? String(x) : j
  } catch {
    return String(x)
  }
}

export async function runJs(src: string): Promise<{ out: string; err?: string }> {
  const lines: string[] = []
  let size = 0
  let cut = false
  const log = (...a: unknown[]): void => {
    if (cut) throw FULL
    const line = a.map(show).join(' ')
    if (size + line.length + 1 > CAP) {
      lines.push(line.slice(0, Math.max(0, CAP - size)))
      cut = true
      throw FULL
    }
    size += line.length + 1
    lines.push(line)
  }
  const console = { log, error: log, warn: log, info: log, debug: log }
  const text = (): string => lines.join('\n')
  try {
    const fn = vm.runInNewContext('(async function (console) {\n' + src + '\n})', { setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask }, { filename: 'card.js' }) as (c: unknown) => Promise<unknown>
    const v = await fn(console)
    if (cut) return { out: text() + '\n' + CUT }
    if (v !== undefined && !lines.length) lines.push(show(v))
    return { out: text() }
  } catch (e) {
    if (e === FULL || cut) return { out: text() + '\n' + CUT }
    return { out: text(), err: String(e) }
  }
}

type Port = { on(ev: 'message', fn: (e: { data: unknown }) => void): void; postMessage(m: unknown): void }

if (process.argv.includes('--flutter-runjs')) {
  const go = (m: unknown, reply: (r: unknown) => void): void => {
    const src = (m as { src?: unknown } | null)?.src
    void runJs(typeof src === 'string' ? src : '').then(reply, (e) => reply({ out: '', err: String(e) }))
  }
  const port = (process as unknown as { parentPort?: Port }).parentPort
  if (port) port.on('message', (e) => go(e.data, (r) => port.postMessage(r)))
  else process.on('message', (m) => go(m, (r) => process.send?.(r)))
}
