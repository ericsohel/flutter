import type { Kind } from '../../shared/types'

/** each card kind's glyph (the prototype's, lantern.html) */
export const GLYPH: Record<Kind, string> = {
  answer: '●', example: '◇', observation: '–', conjecture: '△', attempt: '→', check: '✓', counter: '×', reframing: '↻', diagram: '◫'
}
