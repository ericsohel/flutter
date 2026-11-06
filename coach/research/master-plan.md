# Flutter master demo: the merged plan (2026-11-06, overnight)

Inputs: the eight reports in this folder, plus the user's decisions tonight. Where a report conflicts with a later user decision, the user's decision wins:

- "an interactive magical feeling problem solving environment with near zero unneeded friction and a coach that guides thinking"
- The person drives; no story worlds, self-playing problems or game levels.
- He has full freedom: he may write whenever he wants, anywhere, even the whole time, and can make anything the person asks for.
- "He has a personality not rules."
- His personality: Pólya + Po-Shen Loh + von Neumann + a Jane Street quant. Super smart, humble, helpful.

## Overrides of report advice

| Report advice | What the master demo does instead, and why |
|---|---|
| Two tool lists; build tools exist only in request calls (alive, chalkboard, minimal, personality) | **One tool set, always available.** Restraint comes from his character (`personality-blend.md`, tension 8), not from which tools a call receives. |
| Motion budget: one motion per 20 s (animation) | Kept as his *bodily* calm (no idle flutter-offs, no scrolling the page), but **not** as a cap on what he decides to do. |
| Local gate with rate caps (speed) | Kept as **cost and latency engineering**: one call in flight, one coalesced, and calls only on the person's acts. That isn't a rule on his behaviour, and he can still act at every moment he's asked about. |
| Rule-shaped persona and policy (personality, helpfulness) | Replaced by the portrait persona from `personality-blend.md`. The helpfulness policy survives only as the facts in the prompt (signals of stuck vs thinking), not as instructions. |

## What gets built

**The board** (chalkboard + minimal):
1. Write lines; Enter commits. Click any of your blocks to edit it in place; removed words leave a faint struck trace.
2. Insert between blocks: click the gap. ⌘Z undoes the last board change (yours or his).
3. The board persists across visits (private `db`), along with his memory.
4. Code: ```` ``` ```` (Python by default) or ```` ```js ````. A focused editor; nothing runs until ⌘↵ or Run. A dot per `assert` with the actual value.
5. Python: self-hosted Pyodide in a module Worker, loaded on intent. Fallback: a graphite note, and he can translate to JS.
6. KaTeX math on commit.
7. Select words and press `?` to ask him about exactly those words. A line starting `?` is for him. `/new`, `/time` and `/memory` are board commands.
8. Pinned unknown at the top: he can pin it, or you select and press `u`.
9. Chrome sleeps at the bottom edge, there are no filled buttons, the placeholder disappears after the first block, and notes age to 45 %.

**His mind** (speed + alive + helpfulness):
1. Streamed JSON-lines actions via `sample(..., {onText})`; he acts on each line as it completes, and a first line of `rest` ends the call.
2. Quick tier for moments and for `?`. He can emit `defer`, which escalates to the default tier while he keeps his gaze on the line.
3. A problem card: one background default-tier call when the problem is posed (unknown, small cases, answer, traps, moves). Never shown to the person; it lets the quick tier act with real understanding. It also brings the consent prompt to the start.
4. No cancel on keystroke. One call in flight and one coalesced. Results wait for a pause in your typing, except answers to your `?`.
5. A bounded prompt: a fixed prefix (persona, actions, card, memory), the last 8 blocks in full, older blocks as one line each.
6. `check`: he can run code himself before he speaks. The page runs it and calls him again with the result. That's the "changes his mind with evidence" path.

**His actions** (one set, his choice): `rest`, `look`, `note` (right / left / centre in his own hand), `mark`, `pin`, `hold` / `lift`, `weigh` / `settle`, `pencil` (with figure), `retract`, `look_back`, `bet` / `reveal_bet`, `remember`, `check`, `defer`, and building: `make` (text, math, explain, code, figure), `run`, `move`, `arrange` (side by side), `erase` (his own objects). The person's text is never edited or erased by him: it's theirs. He may move it if asked.

**Figures:** chalk figures v0.1 (`alive-proto/figure-spec.txt`): `states`, `line`, `tree`, `table`, `bars` (incl. `sim`, run by the board), `cells`, `links`, `none`. Laid out by the board, drawn stroke by stroke. Steps advance only when the person presses → or clicks.

**Body** (animation): stillness while you work (no idle flutter-offs), no coach-driven scrolling except to show you something you asked for, a dimmer glow so your work is brightest, a beam that leaves when you type, FLIP moves at about 450 ms, and reduced motion wired to the OS.

## Then: the audit (the user's step 3)

A replay harness feeds scripted sessions (three different problems and three kinds of person) through the *same* prompt builder the page uses. A fresh model call stands in for `sample` at each moment (a Haiku-class subagent for quick, a Sonnet-class one for default). Every decision is recorded: what he did, what he could have done, and where he chose silence. Then every decision is audited (`audit.md`), the persona, prompt and tools are improved, the harness runs again, and the final demo ships with a "watch a recorded session" mode beside the live board.
