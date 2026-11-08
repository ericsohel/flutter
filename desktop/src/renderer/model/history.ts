import type { Op } from '../../shared/types'

export interface StoredOp { seq: number; step: number; undone: boolean; op: Op }

/**
 * Groups ops into user steps. Undo/redo only flip the `undone` flag; ops are never deleted.
 */
export class History {
  private ops: StoredOp[]
  private step = 0
  private seq = 0
  private undoneSteps = new Set<number>()
  /** Undone steps that redo can restore; the top (last) is the next to redo. */
  private redoStack: number[] = []
  private listeners = new Set<() => void>()

  constructor(stored: StoredOp[] = []) {
    this.ops = stored.map((s) => ({ ...s }))
    let maxLive = 0
    const stepsWithOps = new Set<number>()
    for (const s of this.ops) {
      this.seq = Math.max(this.seq, s.seq)
      this.step = Math.max(this.step, s.step)
      stepsWithOps.add(s.step)
      if (s.undone) this.undoneSteps.add(s.step)
      else maxLive = Math.max(maxLive, s.step)
    }
    // A step is undone if any of its ops is flagged and none are live.
    for (const st of [...this.undoneSteps]) {
      if (this.ops.some((o) => o.step === st && !o.undone)) this.undoneSteps.delete(st)
    }
    // Only undone steps newer than every live step can be redone (older ones were branched away).
    // Highest step was undone first, so lowest is redone first: it sits on top of the stack.
    this.redoStack = [...this.undoneSteps].filter((st) => st > maxLive).sort((a, b) => b - a)
  }

  get canUndo(): boolean { return this.liveSteps().length > 0 }
  get canRedo(): boolean { return this.redoStack.length > 0 }

  beginStep(): number {
    this.step += 1
    this.redoStack = []
    return this.step
  }

  append(op: Op, step: number = this.step): StoredOp {
    const stored: StoredOp = { seq: ++this.seq, step, undone: this.undoneSteps.has(step), op }
    this.ops.push(stored)
    this.emit()
    return stored
  }

  undo(): boolean {
    const live = this.liveSteps()
    if (!live.length) return false
    const st = live[live.length - 1]
    this.setStep(st, true)
    this.undoneSteps.add(st)
    this.redoStack.push(st)
    this.emit()
    return true
  }

  redo(): boolean {
    const st = this.redoStack.pop()
    if (st === undefined) return false
    this.setStep(st, false)
    this.undoneSteps.delete(st)
    this.emit()
    return true
  }

  live(): Op[] { return this.ops.filter((o) => !o.undone).map((o) => o.op) }
  all(): StoredOp[] { return this.ops.slice() }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }

  private liveSteps(): number[] {
    return [...new Set(this.ops.filter((o) => !o.undone).map((o) => o.step))].sort((a, b) => a - b)
  }
  private setStep(step: number, undone: boolean): void {
    for (const o of this.ops) if (o.step === step) o.undone = undone
  }
  private emit(): void { for (const fn of [...this.listeners]) fn() }
}
