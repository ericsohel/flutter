import type { Op } from '../../shared/types'

/** `dead`: the step was undone and then branched away from (a new step began); it can never be redone. Dead ops are also `undone`. */
export interface StoredOp { seq: number; step: number; undone: boolean; dead: boolean; op: Op }

/** `added`: a newly appended op. `flipped`: seqs whose `undone` or `dead` changed. */
export interface HistoryChange { added?: StoredOp; flipped?: number[] }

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
  private deadSteps = new Set<number>()
  private listeners = new Set<(e: HistoryChange) => void>()

  constructor(stored: StoredOp[] = []) {
    this.ops = stored.map((s) => ({ ...s, dead: !!s.dead }))
    // A step with mixed flags (e.g. a crash midway through an undo) counts as undone.
    const mixed = new Set<number>()
    for (const st of new Set(this.ops.map((o) => o.step))) {
      const of = this.ops.filter((o) => o.step === st)
      if (of.some((o) => o.undone) && of.some((o) => !o.undone)) mixed.add(st)
    }
    for (const o of this.ops) if (mixed.has(o.step)) o.undone = true
    let maxLive = 0
    const stepsWithOps = new Set<number>()
    for (const s of this.ops) {
      this.seq = Math.max(this.seq, s.seq)
      this.step = Math.max(this.step, s.step)
      stepsWithOps.add(s.step)
      if (s.dead) this.deadSteps.add(s.step)
      if (s.undone) this.undoneSteps.add(s.step)
      else maxLive = Math.max(maxLive, s.step)
    }
    // Only undone steps newer than every live step can be redone (older ones were branched away).
    // Highest step was undone first, so lowest is redone first: it sits on top of the stack.
    this.redoStack = [...this.undoneSteps].filter((st) => st > maxLive && !this.deadSteps.has(st)).sort((a, b) => b - a)
  }

  get canUndo(): boolean { return this.liveSteps().length > 0 }
  get canRedo(): boolean { return this.redoStack.length > 0 }

  beginStep(): number {
    this.step += 1
    const flipped: number[] = []
    for (const st of this.redoStack) {
      this.deadSteps.add(st)
      for (const o of this.ops) if (o.step === st && !o.dead) { o.dead = true; flipped.push(o.seq) }
    }
    this.redoStack = []
    this.emit({ flipped })
    return this.step
  }

  append(op: Op, step: number = this.step): StoredOp {
    const stored: StoredOp = { seq: ++this.seq, step, undone: this.undoneSteps.has(step), dead: this.deadSteps.has(step), op }
    this.ops.push(stored)
    this.emit({ added: { ...stored } })
    return { ...stored }
  }

  undo(): boolean {
    const live = this.liveSteps()
    if (!live.length) return false
    const st = live[live.length - 1]
    const flipped = this.setStep(st, true)
    this.undoneSteps.add(st)
    this.redoStack.push(st)
    this.emit({ flipped })
    return true
  }

  redo(): boolean {
    const st = this.redoStack.pop()
    if (st === undefined) return false
    const flipped = this.setStep(st, false)
    this.undoneSteps.delete(st)
    this.emit({ flipped })
    return true
  }

  live(): Op[] { return this.ops.filter((o) => !o.undone).map((o) => o.op) }
  all(): StoredOp[] { return this.ops.map((o) => ({ ...o })) }

  onChange(fn: (e: HistoryChange) => void): () => void {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }

  private liveSteps(): number[] {
    return [...new Set(this.ops.filter((o) => !o.undone).map((o) => o.step))].sort((a, b) => a - b)
  }
  private setStep(step: number, undone: boolean): number[] {
    const flipped: number[] = []
    for (const o of this.ops) if (o.step === step && o.undone !== undone) { o.undone = undone; flipped.push(o.seq) }
    return flipped
  }
  private emit(e: HistoryChange): void { for (const fn of [...this.listeners]) fn(e) }
}
