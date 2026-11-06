# Good morning: what happened overnight

**Open this:** [Flutter](https://claude.ai/artifact/TADMWqd9ps3qVtAG1zmEav) (private to you, on claude.ai).

## Two ways to use it

1. **Watch a recorded session first.** Add `#watch` to the link (or `#watch=S2`, `#watch=S3`). You'll see a person work a problem on the real board while "his thinking" (bottom of the screen) shows every moment he considered, what he chose, and a one-line audit note on the key decisions, silences included.
   - **S1** Two sixes in a row (intermediate)
   - **S2** Longest run without repeats (beginner)
   - **S3** Climbing stairs (expert)

   "use it yourself" (top left) opens a fresh board.
2. **Use it yourself.** Write on the board; Enter puts a line down. His mind is real: Claude, through your claude.ai account. The first time he thinks, claude.ai asks you to allow it.

## What you can do on the board

- **Write** lines. **Click any line** to edit it; your old wording stays as a faint struck trace.
- **Click a gap** between blocks to write there. **⌘Z** undoes the last change, yours or his.
- **Ask him** with a line starting with `?`. **Select words and press `?`** to ask about exactly those words.
- **Ask him to make things:** `? draw what's going on`, `? make a table of n vs time`, `? put b2 and b5 side by side`, `? write a python simulation and run it`, `? explain sliding windows`.
- **Code:** ```` ``` ```` opens Python (```` ```js ```` for JavaScript). The editor is focused, and nothing runs until ⌘↵ or "run". Each `assert` gets a dot, and a failing one shows its actual value. Python runs for real (Pyodide, published next to the page). It takes a few seconds the first time.
- **Select words and press `u`** to pin them as the unknown at the top.
- **The bottom edge** (move your mouse there): what he remembers, his thinking, new board, help. Also `/new`, `/time`, `/memory`, `/help`.
- **It remembers:** your board and his memory of you are kept privately between visits.

## Who he is now

Pólya + Po-Shen Loh + von Neumann + a Jane Street quant, written as one character, not rules (`coach/research/personality-blend.md`, with audit fixes). He has every tool and no locks: he writes when he judges it right, and he builds whatever you ask.

## What the audit found and fixed (`coach/research/audit.md`)

I replayed three scripted sessions through his real prompt six times and audited all 32 decisions per run, once with an independent auditor.

**At first he behaved like a tutor running a loop:**
- He spoke at 21 of 29 moments and graded people ("you found it yourself").
- He leaked trap cases from his private notes.
- He wrote into the beginner's own column 9 times.
- He sealed a bet and never opened it.
- He quizzed the expert instead of delighting them.

**The fixes were to his character and to what he's shown, not new rules.** In the final runs:
- He spoke at 8 moments and chose silence at 10.
- Nothing went in your column unless you asked.
- No grades, and no leaked traps: he let the beginner walk into `abba`.
- He kept his promise and owned his own wrong guess.
- He answered fully when asked.
- With the expert, his deeper mind (now used at finishing moments) offered the 32-bit overflow at n=46, the 2ⁿ⁻¹ generalisation, and repeated roots, all checked.

## Honest limits

- **His real judgement in your hands is untested.** I can't sign in to claude.ai from here, so the audit used stand-in models: one close to his fast tier, and a stronger one than his deep tier.
- **Python on the published page hasn't been tried.** It works locally; if the published page refuses it, he says so, and you can ask him to translate to JavaScript.
- **A real person reacts to him; the scripted ones didn't.**
- **The writing style you liked:** I couldn't tell which session you meant. I used the minimal research prototype's style.

## Where everything is

- Research reports: `coach/research/*.md` (8), plus `master-plan.md` and `audit.md`.
- Source: `app/final-src/`: `mind.js` (who he is and his prompt), `master.js` / `master.css` (the board), `build-master.sh`, and `audit/` (the harness, scripts and every recorded decision).
- Earlier demos are still at their links: the full tour, the alive problem, the puzzle, the pencil scene, and Flutter Live.
