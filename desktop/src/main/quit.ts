/**
 * Never quit over unsaved work. A window close (and so a quit) is held while main asks the renderer to flush its
 * save queue, for at most `timeoutMs`. Saved → close. Not saved (or no answer) → ask "Some changes haven't been saved
 * yet." with [Wait] and [Quit anyway]. Wait leaves the app open (the renderer keeps retrying; the next close asks
 * again). Each close runs at most one check: closes during a check are held, never stacked, so it cannot loop.
 * `skipDialog` (the e2e suite) closes without asking. Electron-free, so it is unit-tested.
 */
export interface QuitDeps {
  /** true when every write is stored */
  flush(): Promise<boolean>
  ask(): Promise<'wait' | 'quit'>
  /** really close (the close this triggers is let through) */
  proceed(): void
  skipDialog: boolean
  timeoutMs: number
}

export class QuitGuard {
  private checking = false
  private allowed = false

  constructor(private d: QuitDeps) {}

  onClose(e: { preventDefault(): void }): void {
    if (this.allowed) return
    e.preventDefault()
    if (this.checking) return
    this.checking = true
    void this.check()
  }

  private async check(): Promise<void> {
    let saved = false
    try {
      saved = await Promise.race([
        this.d.flush(),
        new Promise<boolean>((r) => setTimeout(() => r(false), this.d.timeoutMs))
      ])
    } catch {
      saved = false
    }
    let go = saved || this.d.skipDialog
    if (!go) {
      try { go = (await this.d.ask()) === 'quit' } catch { go = false }
    }
    this.checking = false
    if (go) {
      this.allowed = true
      this.d.proceed()
    }
  }
}
