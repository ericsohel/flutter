/** the replay's typing (the prototype's `type()`): 11 ms a char for a line longer than 60, else 22 ms, then 450 ms */
export interface TypeOpts { signal?: AbortSignal; sleep?: (ms: number, signal?: AbortSignal) => Promise<void> }

const abortError = (): Error => new DOMException('Typing was cancelled', 'AbortError')

/** a timer that rejects as soon as `signal` aborts */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError())
    const t = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve() }, ms)
    const stop = () => { clearTimeout(t); reject(abortError()) }
    signal?.addEventListener('abort', stop, { once: true })
  })
}

/** types `text` one char at a time through `write` (the whole value so far); rejects with an AbortError on abort */
export async function typeText(text: string, write: (value: string) => void, opts: TypeOpts = {}): Promise<void> {
  const { signal } = opts
  const wait = opts.sleep ?? sleep
  const step = text.length > 60 ? 11 : 22
  const check = () => { if (signal?.aborted) throw abortError() }
  let v = ''
  for (const ch of text) {
    check()
    await wait(step, signal)
    check()
    v += ch
    write(v)
  }
  check()
  await wait(450, signal)
  check()
}
