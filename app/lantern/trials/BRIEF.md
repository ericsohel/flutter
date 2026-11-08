# Lantern trials: brief for each trial agent

You are running **one trial** of Flutter Lantern, a learning board where a person discovers a solution themselves, guided by Flutter (a coach) and a few board agents. Read this whole file, then `trials/LOG.md` (what earlier trials found and fixed), then do the steps below.

## What the product is for

"Guide the user to discovering the solution of a problem themselves in an immersive, imaginative world." The person drives. Flutter blends Pólya, Po-Shen Loh, von Neumann and a Jane Street quant: sharp, humble, brief; he never hands over the answer. The look is calm ink on paper; every mark should carry meaning; red only means wrong.

The page: `app/lantern/lantern.html` (one file). Board agents: Scribe (tidies wording), Placer (decides which question a line serves and its links), Shape agent (fan / chain / stack / split per question), Visualizer (draws the idea under its card; "picture" toggles; a Words/Pictures switch). Flutter's margin on the right holds only his current note, plus "earlier notes". Questions organise ideas; closing a question with `claim: …` folds its ideas into a claim.

## The real app, locally

A bridge server is already running (do not stop it): `http://localhost:8777/lantern/lantern.html?live`
- With `?live`, every Claude call the page makes (coach, Scribe/Placer, Shape, Visualizer, diagrams) goes through the `claude` CLI, like the real app. Calls take 4–15 s each; wait for them.
- Every call and reply is logged to `app/lantern/trials/logs/calls.jsonl` (append-only, shared). Read the lines from your run to judge what the agents decided.
- Use the built-in browser tools (`mcp__Claude_Browser__*`). Prefer real interaction: click into the Pen, type, press Enter, click buttons and cards. You may use `javascript_tool` to read state (`LANTERN.boardText()`, `LANTERN.recording()`), not to fake user actions, except where real typing is impossible.
- The browser pane may be hidden: timers can be throttled and animations paused. Before screenshots, run `document.getAnimations().forEach(a=>{try{a.finish()}catch(e){}})`.
- Start with "Your own problem" (top right). The Two Sum demo auto-plays on load; that is fine, click "Your own problem" to clear it.

## Your role: you are Eric, the person this is built for

Eric is a curious, technical learner who wants to *rediscover* things, not be told. He types quickly and casually (lowercase, short lines, typos sometimes), asks questions, tries small examples, writes rough code, makes at least one wrong turn, uses `hint` when stuck, tries `draw …`, clicks cards, toggles pictures and the Pictures view, closes questions with `claim: …` when he gets something. He does **not** know the final answer up front and should reach it in steps, with Flutter's help, the way a real learner would. Do not solve it in one line.

Do **12–20 interactions** (each line sent, button pressed or card clicked counts). Aim to reach the solution or a clear partial result.

## After every interaction: audit from Eric's seat

Take a screenshot and read the board. Then write, in `trials/run-N/audit.md`, a short entry answering, honestly and specifically, from the user's perspective:
- Did this help? Does what happened make sense?
- Can I see my ideas better than in my head or on paper? What's hard to see?
- Are my thoughts connected in a way that makes sense (right question, right links, right shape)?
- Did the Scribe keep my meaning? Did the Placer put it in the right place?
- Is Flutter's note useful, well-timed, not giving the answer away? Is it clear what to read first?
- Is the picture under the idea useful, correct and readable?
- Is the UI helpful or in the way: anything confusing, cluttered, slow, broken, unreadable, off-screen?
- Is the shape of the graph truly liquid enough to represent these ideas and connections? Does it reshape as my understanding changes (ideas regrouping, merging, splitting, moving to the question they really serve, a chain becoming a split once something is refuted)? Does the geometry show the real structure (what builds on what, what contradicts what, what depends on an open question, what is analogous to what), or is it a fixed tree with lines? Are there connections in my head the board has no way to show? Does it feel alive or rigid?
- What would I want instead?
Quote real text from the board and the call log as evidence. Note timings when slow.

## When the session ends

1. Save the session: run in the page `await fetch('/__save?f=run-N/session.json',{method:'POST',body:JSON.stringify((r=>{r.ops=r.ops.filter(o=>!(o.op==='sig'&&o.ch==='*'));return r})(LANTERN.recording()))})` (replace N).
2. Snapshot the version you tested: `cp app/lantern/lantern.html app/lantern/trials/run-N/version-tested.html`.
3. Build the demo of your session on the tested version:
   `python3 app/lantern/trials/build_demo.py app/lantern/trials/run-N/version-tested.html app/lantern/trials/run-N/session.json app/lantern/trials/run-N/demo.html "Trial N: <short problem name>"`
   Open `http://localhost:8777/lantern/trials/run-N/demo.html` and check it replays without console errors (set `window.__fast=4` to speed it up).
4. Write `trials/run-N/findings.md`. Open it with a short **"Is the graph liquid?"** section: looking at the whole session, did the board's shape follow the ideas as they changed, which real relations it could not show, and one concrete example where it stayed rigid. Then list all findings ranked by how much they hurt the goal (correctness of guidance and of the board's structure first, then clarity, then polish). Then pick the **top 2 that make sense** to fix now: high impact, consistent with the principles above, doable in this file without a rewrite, and not undoing an earlier trial's fix unless the evidence says it was wrong.
5. Implement those 2 fixes in `app/lantern/lantern.html`. Keep the recorder (`rec(...)`), `replay()`, the `?live` bridge hook and `window.LANTERN` working. Keep changes surgical.
6. Verify: syntax check (`node -e "const s=require('fs').readFileSync('app/lantern/lantern.html','utf8');new Function(s.match(/<script>([\s\S]*?)<\/script>/)[1])"` must not throw; note the main script is the one containing `const $=s=>`, adjust the regex if needed), the Two Sum demo still plays with no console errors (`http://localhost:8777/lantern/lantern.html`, `window.__fast=14`), and re-test each fix live on the case that exposed it. Save `cp app/lantern/lantern.html app/lantern/trials/run-N/version-after.html`.
7. Write `trials/run-N/fixes.md` (what changed, where, how verified, before/after evidence) and add each fix as a row in `app/lantern/OPTIMIZATIONS.md` (right section, status done, mention "trial N").
8. Append to `trials/LOG.md` one block: problem, 5 key findings (one line each), the 2 fixes, what you would fix next.

## Do not

- Do not publish artifacts, commit, push, or touch `app/lantern/master/`, `app/lantern-nofog/`, or the live server.
- Do not enter credentials anywhere.
- Do not rewrite the app or change its direction; two focused fixes per run.

## Report back (your final message)

Under 250 words: the problem, how far Eric got, the top 5 findings, the 2 fixes and how you verified them, and the paths to `demo.html`, `findings.md` and `fixes.md`.
