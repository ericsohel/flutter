/**
 * WriteQueue: the persistence glue of a BoardSession. Writes go out one at a time, in order, awaited; a failed write
 * keeps the op in memory, sets `saveState` to 'retrying' (the UI shows it) and is retried with backoff until it is
 * stored. A write the store refuses for good goes to a recovery file; if that fails too it is held in `lost`, never
 * dropped, and offered again on every flush.
 */
import type { FlutterStoreApi, Theme } from '../../shared/api'
import type { StoredOp } from '../../shared/types'

export type SaveState = 'saved' | 'saving' | 'retrying'
export type Write =
  | { kind: 'create'; id: string; title: string }
  | { kind: 'append'; id: string; ops: StoredOp[] }
  | { kind: 'flags'; id: string; seqs: number[]; flags: { undone: boolean; dead: boolean } }
  | { kind: 'title'; id: string; title: string }
  | { kind: 'theme'; id: string; theme: Theme | null }
export type SaveIssue = null | 'recovered' | 'lost'
const MAX_RETRY_MS = 30000

/** errors retrying cannot fix: main's validation, an unknown board, a seq the store already holds */
export const isPermanent = (err: unknown): boolean =>
  /invalid argument|unknown board|UNIQUE constraint/i.test(err instanceof Error ? err.message : String(err))

export class WriteQueue {
  saveState: SaveState = 'saved'
  saveIssue: SaveIssue = null
  private queue: Write[] = []
  /** writes the store refused for good whose recovery file failed too: kept here (never dropped), with the store's
   *  error, and offered to the recovery file again on every flush */
  private lost: Array<{ w: Write; error: string }> = []
  private draining = false
  private waiters: Array<() => void> = []
  private saveFns = new Set<(s: SaveState, issue: SaveIssue) => void>()
  private retryMs: number

  constructor(private store: FlutterStoreApi, retryMs = 500) {
    this.retryMs = retryMs
  }

  /** is a write for board `id` still queued? */
  has(id: string): boolean {
    return this.queue.some((w) => w.id === id)
  }

  /** resolves when every write queued so far is stored (it waits through retries): true when each one is in the
   *  store or a recovery file, false while any is held only in memory (the quit guard then asks) */
  async flush(): Promise<boolean> {
    // writes lost before this flush get another try at the recovery file (not those that just failed in it)
    const n = this.lost.length
    if (this.draining || this.queue.length) await new Promise<void>((r) => this.waiters.push(r))
    if (n) {
      const earlier = this.lost.splice(0, n)
      for (const { w, error } of earlier) await this.recover(w, error)
      if (!this.lost.length && this.saveIssue === 'lost') this.setIssue('recovered')
    }
    return !this.lost.length
  }

  /** the ops not yet stored anywhere: queued, or held after both the store and the recovery file failed */
  pendingOps(): StoredOp[] {
    return [...this.queue, ...this.lost.map((l) => l.w)].flatMap((w) => (w.kind === 'append' ? w.ops : []))
  }

  /** 'saved', 'saving', or 'retrying' (a write failed: the work is kept in memory and retried with backoff), and the
   *  sticky issue: 'recovered' (a write the store rejected for good is in a recovery file) or 'lost' (that failed too) */
  onSaveState(fn: (s: SaveState, issue: SaveIssue) => void): () => void {
    this.saveFns.add(fn)
    return () => { this.saveFns.delete(fn) }
  }

  /** queue a write; writes go out one at a time, in order. Consecutive appends waiting behind the one in flight
   *  travel together. The first write of an idle queue is sent at once (synchronously, before the op is applied). */
  enqueue(w: Write): void {
    const last = this.queue[this.queue.length - 1]
    const inFlight = this.draining && this.queue.length === 1
    if (w.kind === 'append' && last?.kind === 'append' && last.id === w.id && !inFlight) last.ops.push(...w.ops)
    else this.queue.push(w)
    void this.drain()
  }

  private async drain(): Promise<void> {
    if (this.draining) return
    this.draining = true
    this.setSave('saving')
    let delay = this.retryMs
    while (this.queue.length) {
      const w = this.queue[0]
      try {
        if (w.kind === 'append') await this.store.appendOps(w.id, w.ops)
        else if (w.kind === 'flags') await this.store.setFlags(w.id, w.seqs, w.flags)
        else if (w.kind === 'create') await this.store.createBoard(w.title, w.id)
        else if (w.kind === 'theme') await this.store.setTheme(w.id, w.theme)
        else await this.store.renameBoard(w.id, w.title)
        this.queue.shift()
        delay = this.retryMs
        if (this.saveState === 'retrying') this.setSave('saving')
      } catch (err) {
        if (isPermanent(err) && w.kind === 'append' && w.ops.length > 1) {
          // a batch: find the op the store refuses by sending them one at a time
          this.queue.splice(0, 1, ...w.ops.map((o): Write => ({ kind: 'append', id: w.id, ops: [o] })))
          continue
        }
        if (isPermanent(err)) {
          // the store will never take this write (it rejects it, or the board is gone): keep it in a recovery file,
          // say so, and let the writes behind it through
          await this.recover(w, err)
          this.queue.shift()
          delay = this.retryMs
          if (this.saveState === 'retrying') this.setSave('saving')
          continue
        }
        // a transient failure: the op stays applied and queued; retry with backoff until it is stored
        if (this.saveState !== 'retrying') console.warn('Flutter could not save the board; retrying:', err)
        this.setSave('retrying')
        await new Promise((r) => setTimeout(r, delay))
        delay = Math.min(delay * 2, MAX_RETRY_MS)
      }
    }
    this.draining = false
    this.setSave('saved')
    for (const f of this.waiters.splice(0)) f()
  }

  /** keep a refused write in a recovery file; if that fails too, hold it in `lost` */
  private async recover(w: Write, err: unknown): Promise<void> {
    const error = err instanceof Error ? err.message : String(err)
    const { id: _id, ...rest } = w
    const writes = [rest]
    try {
      const path = await this.store.writeRecovery(w.id, { writes, error })
      console.warn('Flutter could not save some changes; kept in', path, '-', error)
      if (this.saveIssue !== 'lost') this.setIssue('recovered')
    } catch (e) {
      console.error('Flutter could not save some changes, nor write a recovery file:', error, e, JSON.stringify(writes))
      this.lost.push({ w, error })
      this.setIssue('lost')
    }
  }

  private setIssue(i: SaveIssue): void {
    if (i === this.saveIssue) return
    this.saveIssue = i
    this.emitSave()
  }

  private setSave(s: SaveState): void {
    if (s === this.saveState) return
    this.saveState = s
    this.emitSave()
  }

  private emitSave(): void {
    for (const fn of [...this.saveFns]) {
      try { fn(this.saveState, this.saveIssue) } catch (err) { console.error(err) }
    }
  }

}
