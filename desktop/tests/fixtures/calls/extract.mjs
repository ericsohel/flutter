// Copies the recorded real replies the agent tests need out of the prototype's call log into per-role JSON fixtures.
// Run once: node tests/fixtures/calls/extract.mjs   (reads app/lantern/trials/logs/calls.jsonl and app/lantern/lantern.html, read-only)
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const proto = join(here, '../../../../app/lantern')
const rows = readFileSync(join(proto, 'trials/logs/calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))

const ROLES = {
  coach: 'You are Flutter',
  scribe: 'You are the Scribe',
  shape: 'You arrange the ideas',
  visualizer: 'You are the Visualizer',
  drawings: 'Draw this for a learner'
}
const roleOf = (r) => Object.keys(ROLES).find((k) => r.prompt.startsWith(ROLES[k]))
const by = {}
rows.forEach((r, i) => {
  const k = roleOf(r)
  if (k) (by[k] ??= []).push({ i, prompt: r.prompt, text: r.text })
})

// the prototype's own keepsMeaning (L902-904), run on the raw line and the reply: the expected answer for the port
const src = readFileSync(join(proto, 'lantern.html'), 'utf8').split('\n')
const ref = new Function(`${src[901]}\n${src[902]}\n${src[903]}\nreturn keepsMeaning`)()

const out = join(here)
// coach: every row (the note guard is checked against all of them), with only the board part of the prompt
// (the log keeps only the first 6000 characters of a prompt: when the board runs past that, `truncated` is true and the board is partial)
const BOARD = /The board \(questions organise ideas; each idea serves a question\):\n([\s\S]*?)(?:\n\nFlutter already said|$)/
writeFileSync(
  join(out, 'coach.json'),
  JSON.stringify(by.coach.map((r) => ({ i: r.i, board: (r.prompt.match(BOARD) || [])[1] ?? '', truncated: !r.prompt.includes('Flutter already said'), text: r.text })))
)
// scribe: every row with the raw line and the prototype's accept/reject
const scribe = by.scribe.map((r) => {
  const m = r.prompt.match(/The line, exactly as sent: "([\s\S]*?)"\nThey sent it/)
  let next = null
  try { next = JSON.parse(r.text.match(/[\[{][\s\S]*[\]}]/)[0]).text } catch { /* keep null */ }
  // the board the Scribe saw (the card itself is left out of it), where the line was sent and the page's guess, and
  // the whole reply: the Scribe's tests rebuild the board and check every reply's ops
  const board = (r.prompt.match(/Problem and board \(ids with #\):\n([\s\S]*?)\n\nThe line, exactly as sent/) || [])[1] ?? null
  const from = (r.prompt.match(/They sent it while on #(\S+?)\. The page guessed kind: (\w+)\./) || [])
  return { i: r.i, raw: m ? m[1] : null, next, expected: m ? ref(m[1], next) : null, board, from: from[1] ?? null, localKind: from[2] ?? null, text: r.text }
})
writeFileSync(join(out, 'scribe.json'), JSON.stringify(scribe))
// shape: every row (the Shape agent's guards are checked against all of them)
writeFileSync(join(out, 'shape.json'), JSON.stringify(by.shape))
// the other roles: the first 20 rows of each
for (const k of ['visualizer', 'drawings']) writeFileSync(join(out, k + '.json'), JSON.stringify(by[k].slice(0, 20)))
console.log(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length])), 'scribe accepted:', scribe.filter((s) => s.expected).length)
