# Flutter, radically minimal: what to cut, what to add (2026-11-06)

Scope: the live board (`coach.html`, built from `vision.html` base CSS + `final.css`, `alive.css`, `puzzle.css`, `pencil.css`, `coach.css` + `engine.js`/`coach.js`) and the CSS used by the scripted tour (`final.css`). Checked in the browser pane at 1024 px and at 375 px (phone emulation). A throwaway prototype of the add list is in `coach/research/minimal-proto/index.html`.

## Verdict

**The surface is already calm. The edges are not.** The centre column, the margins, the serif/sans split and the Lamplight palette are Riddled-quality and should not move. Almost all of the clutter sits in three places:

1. **Chrome that is always on for things used once a session.** Two top-right buttons ("what he remembers", "his thinking (B)"), a status line top-left, a keyboard hint under every editor, a three-fact caption over every editor, a pill row of sample problems, and a placeholder that keeps saying "Bring a problem" after you have brought one.
2. **The brightest thing on the board is a button.** `.runb` is a filled chalk-white pill. The coach asked for the light to belong to the person's work; today it belongs to Run.
3. **One real bug in focus mode.** `body.focus .row:not(.focusrow){opacity:.07}` (`alive.css:20`) dims the problem statement to 7 % exactly when you are coding against it. The comment above it promises "everything but the editor and the unknown steps back", but the live board has no unknown to keep.

On a phone it is worse: the status line and the two top buttons overlap into one unreadable line, the editor advertises `⌘ ↵ · Esc` to a device with neither key, and the 120 px empty editor pushes the input off screen.

The principle every reference tool shares, and the one Flutter should adopt as a rule:

> **Nothing is visible because it exists. Things are visible because they are being used, or because the person reached for them.** Every control lives at an *edge* (the bottom edge, a margin, a key) and sleeps until reached for. The only permanent things on screen are the person's work and the butterfly.

This is the same rule the board wrote for itself ("Every ability stays hidden until it is used") applied to the chrome, which so far was exempt.

## What the minimal tools hide, and what Flutter should take

| Tool | What it hides until needed | What Flutter takes |
|---|---|---|
| **iA Writer** | Everything except the current sentence or paragraph (Focus Mode, ⌘D); the toolbar and file list. One typeface, one size, one colour. | Focus should dim *the past*, not *the problem*. The unknown is part of "the current sentence" when you code. Keep one size for the person's text. |
| **Things 3** | Tags, checklist, deadline, start date live "tucked in the corner until you need them". *When* (intent) and *Deadline* (hard cutoff) are separate. Start-dated to-dos reappear on their own day. | A held idea is a start date: it comes back when the problem gets there, not as a badge. Extra fields (bets, time, memory) are corners, not panels. |
| **Linear** | Nearly all actions behind ⌘K; the default UI stays achromatic with one accent; status colour only where it means something. | One key to reach every hidden thing (here: `Esc` for the path/edges and a bare `?` line for help). Colour only for meaning, already adopted in Lamplight. |
| **Bear** | Markdown marks fade or hide once a line is left; sidebars collapse; tags are inline text, not form fields. | The grammar is typed, not clicked: `?` coach, `/` board, ``` code. No pill buttons. Math renders when you leave the line (already done). |
| **Riddled** | No uppercase labels, no boxes; the voice differs from the user only by face. Small captions in graphite. | Already the base. Keep it, and remove the last boxes (pills, the filled Run, the bordered memory page when used inline). |
| **Stripe Press** | Navigation and metadata recede; generous margins; notes live beside the text, not over it; the page is the interface. | The margins are the interface. Memory, odds and time belong in the margins as sentences, not in panels. |
| **Tufte** | Non-data ink. "Least effective difference": the smallest contrast that still reads. | Captions, rules and dots at the least effective difference: graphite, 1 px, 6 px dots. No borders where whitespace already separates. |
| **Dieter Rams** | "As little design as possible"; unobtrusive; honest. | Remove every label that explains a feature the person can discover by using it. |
| **Calm technology** (Weiser & Brown; Amber Case) | Information lives in the *periphery* and moves to the centre only when needed, then back; "the minimum technology needed to solve the problem". | The butterfly is already peripheral attention. Apply the same to time, memory and status: periphery by default, centre on request, back to periphery. |
| **Progressive disclosure** (NN/g) | Advanced features deferred to a secondary place; primary options only by default. Caveat: never hide consequences. | Deleting a memory or erasing work must stay visible (the faint strikethrough). Disclosure hides *controls*, never *consequences*. |
| **Zero UI** | Input through natural behaviour (voice, gesture, context) rather than screens. | Already true where the board notices pauses and deletions. Do not go further: the person must know when they are addressing someone (the `?` rule). |

## Audit: every visible element on the live board

Legend: **Keep** (earns its place) · **Change** · **Remove**.

### Permanent chrome

| Element | Where | Verdict | Why |
|---|---|---|---|
| `#status` line (top-left, 12.5 px faint) | `coach.css:19`, `coach.js:12,168,204-207` | **Change** | Shows "Waking him up…" and permanent error text. Useful only on failure. Make it a single faint line at the bottom-left that fades after 6 s; on success it never appears. Collides with `#top2` on phones. |
| `#top2` "what he remembers" | `coach.css:16-18`, built in `build-coach.sh` | **Change** | Used once a session. Moves to the sleeping edge (see A2) and into the margin (A4). |
| `#top2` "his thinking (B)" | same | **Change** | Backstage is a demo/debug tool, not a product feature. Keep the `B` key; drop the visible button (or show it only in the sleeping edge on the demo build). |
| Butterfly at load | `#nubCoach` placed at `innerHeight*.3` | **Change** | At load it can sit on top of the status text (seen at 1024 px). Start him resting in the right margin beside the input row, never over chrome. |
| `#vig` focus vignette | `alive.css:24-25` | **Keep** | Quiet, and it signals mode without a label. |

### Empty state

| Element | Where | Verdict | Why |
|---|---|---|---|
| Placeholder "Bring a problem. Just start writing." (serif italic, 30 % chalk) | `coach.js:21`, `coach.css:3` | **Change** | Right on an empty board. Wrong after the first block: it keeps inviting a new problem under your work. After the first commit, the placeholder becomes empty (caret only). |
| "or try one:" + three pill buttons | `coach.js:196-199`, `coach.css:6-9` | **Change** | Bordered pills read as app UI (brainstorm §3.9 already says so for bet buttons). Show them only after ~8 s of an empty board with no typing, as three plain graphite phrases separated by middots, underline on hover. Gone forever once anything is written. |
| `#hint` "bring a problem" | `vision.html` base | **Keep removed** | Already removed at load; keep it out of the product build entirely. |

### Writing and code

| Element | Where | Verdict | Why |
|---|---|---|---|
| Person's text, 17/1.72 Instrument Sans | `final.css:6`, `coach.css:2` | **Keep** | Type system B. |
| `.you.ask` (lines starting `?`) | `final.css:33`, `coach.css:5` | **Keep** | The faint italic is enough to show "addressed to him". |
| `.focuscap` "focus · nothing runs until you run it · JavaScript (console.log prints)" | `coach.js:42`, `alive.css:29,38` | **Remove** (keep a first-time version) | Three facts, every time. Show it once per person (store `seenEditor` in `db`), as "nothing runs until you run it". Language can be inferred; `console.log` is discoverable. |
| Run button: filled chalk pill | `puzzle.css:21` | **Change** | The brightest object on the board. Make it text: `run` in 13 px graphite with a 1 px rule underline, turning chalk on hover. `⌘↵` remains the real path. |
| `⌘ ↵ · Esc to leave` | `coach.js:42` | **Change** | Hide on touch devices (`@media (hover:none)`). On desktop show only while the editor is empty, then fade. |
| Editor `min-height:120px` | `coach.css:10` | **Change** | Empty space pushes the input off a phone screen. `min-height:3lh` (≈72 px), growing with content. |
| Code output, 13 px Geist Mono graphite | `coach.css:11` | **Keep** | |
| Focus dims everything to 7 %, problem included | `alive.css:20` | **Change (bug)** | Keep the pinned unknown (A1) at full opacity and the problem's first block at ~35 %. Only the rest steps back. |

### The coach's marks and notes

| Element | Where | Verdict | Why |
|---|---|---|---|
| Notes in periwinkle Newsreader | `final.css:8` | **Keep** | |
| `.aside` label above a note (12.5 px, 550) | `final.css:11` | **Keep, ration** | One per note at most, left lane only (already in the tool contract). |
| Notes age to 45 % after two more blocks | `final.css:29`, `final.js:102` | **Keep, port to live board** | Works in the tour, absent in `coach.js`. The margins otherwise accumulate. |
| "＋ he'll remember this" in amber | `coach.js:120`, `coach.css:26` | **Change** | Amber is reserved for "look here" (palette rule: at most once or twice on the board). This is a receipt, not attention. Make it graphite, and say *what*: `noted · "states, and where a miss sends you"`, with a click to undo. Fades after 4 s as now. |
| Sealed bet card (dashed periwinkle, folded corner) | `final.css:50-53` | **Keep** | Its shape carries meaning (sealed until revealed). The folded-corner gradient can go; the dashed border is enough. |
| Weigh labels `70% · why` | `coach.js:107` | **Keep** | Margin sentence, not a widget. |
| Held word glow (amber, breathing) | `final.css:24-25`, `coach.css:15` | **Keep** | The one place amber belongs. Stop the breathing animation under `prefers-reduced-motion`. |
| "held from last time" label | `coach.js:183` | **Change** | 12 px label + glowing words at the top-left on every load, even for unrelated problems. Show held ideas from earlier sessions only when the coach `lift`s them, or in the memory peek (A4). |
| Pencil notes (dashed left rule, 62 % periwinkle) | `pencil.css` | **Keep** | Erased when you type, as designed. |

### Tour-only chrome (`final.css`), for the master demo

| Element | Verdict | Why |
|---|---|---|
| `#top` chapter bar with brand, chapter label, feature tag, count, ←/pause/→/backstage | **Change** | A demo needs navigation, but it should sleep: show on pointer near the bottom edge (or the top, for a demo audience) or any key, fade after 2 s idle. Drop `Flutter` brand text and `#fcount`; the chapter label already says where you are. |
| `#ftag` feature codes (`3.5 The sticky unknown`) | **Keep in demo only** | It is the demo's caption. Never in the product. |
| `#shelf` vertical "moves · 11" in amber | **Change** | Vertical rotated text in the accent colour is the one piece of decoration on the board. Graphite, horizontal, inside the sleeping edge (`3 moves`), plus a 2 s graphite `noted` receipt in the margin when a move is added. |
| `#timer` big mono clock | **Change** | See A3. The tour's own memory page says "Gets tense when a timer is showing" (`final.js:193`). |
| `#sticky` unknown | **Keep** | It is A1. Keep the 13 px italic graphite; drop the bold "the unknown" label after the first time. |
| `.photo` rotated paper card with sepia and drop shadow | **Remove** | The only skeuomorphic object; it reads as a story world. |
| `.keycap`, `.ripple`, `#skip` | **Keep in demo only** | Explaining input to a viewer is legitimate in a tour. |
| `.page`, `.devices`, `.cutlist`, `.cover` | **Keep in demo only** | Slides about the product, not the product. |

### Duplicates and drift to clean up

- **Two `:root` palettes.** `vision.html` still declares the pre-Lamplight tokens (`--chalk:#ece9e2; --coach:#a9c4f2; --green:#a7dbb0; --pink:#f0a090`) and dozens of hard-coded `rgba(169,196,242,…)`, `rgba(236,233,226,…)` values; `final.css` overrides only some. One token block, no literal colours in components.
- **Two monospaces.** JetBrains Mono is still loaded and used by `.code`, `.spec-ex`, `.ghost-del.mono`, `.viz .ops` in the base; type system B chose Geist Mono. Drop the JetBrains font request.
- **Uppercase tracked labels** survive in the base (`.code .cap`, `.spec-h`, `.coach .aside` at 10.5–11 px). `final.css` overrides some; the base should simply not have them.
- **Spacing rules disagree.** Row gap is 56 px (base), 48 px (`final.css:4`), 36 px (`alive.css:34`). Pick one rhythm (below).

## Add list, ranked

Each addition is something the person reaches for, or something that appears because *they* did something. None of them is the coach leading.

### A0. Typed requests: `?` asks or makes, `/` goes straight to the board · effort M · rank 0 (new brief)

See "Asking him to make things" below. Select-then-`?` is the core move; made things land under the request with no frame and one caption at most.

### A1. The pinned unknown · effort S · rank 1

- **What.** One line, in the person's own words, that stays at the top of the viewport once the problem scrolls away, and stays lit in focus mode.
- **How it appears.** Only when the person sets it: select words and press `U` (or type a line starting `unknown:`). The words get a faint graphite underline in place. When that line scrolls above the top, the pinned copy fades in at the top centre (13 px italic, `--chalk2`, no label). Click it to scroll back. Setting a new one replaces it; `Esc` on the pinned line clears it.
- **Why the person drives.** The coach may *ask* "What is the unknown?", but only the person can pin it. That is Pólya's first question, answered by them, kept in view.
- **Fixes** the focus-mode bug: the pinned unknown is exempt from the dim.

### A2. Edges that sleep · effort S · rank 2

- **What.** All chrome (memory, backstage, status, time, moves) lives in one 32 px strip along the bottom edge, invisible by default. Bottom, not top: the top belongs to the pinned unknown (A1), and the bottom is where the eye is not while writing.
- **How it appears.** Pointer within 40 px of the bottom edge, or `Esc` from the main input, or a tap on the bottom 24 px on touch. It fades in over 200 ms at 70 % graphite and fades out 2 s after the pointer leaves. Never appears while typing. Items: `24 min · 3 moves · what he remembers` — words, not icons.
- **Why.** Linear's ⌘K and iA Writer's hidden toolbar: one known place to reach for everything, zero cost when not reached for.

### A3. Time you can ask for · effort S · rank 3

- **What.** Elapsed time is always recorded (look-back, calibration) and never shown by default. No countdown, ever.
- **How it appears.** In the sleeping edge as `24 min` (minutes only, no seconds ticking). At look-back the coach can use it ("you guessed 15 min; it took 24"). An opt-in setting "show the time" keeps it permanently in the edge at 50 % graphite; stored per person in `db`.
- **Why.** Time pressure is real in interviews, but a ticking clock in view is a stressor and its seconds digit is motion in the periphery. Calm tech: periphery by default, centre on request.

### A4. A peek at what he remembers, in the margin · effort S–M · rank 4

- **What.** Instead of opening a bordered panel, he writes the 1–3 remembered items relevant to *this* problem in the left margin, in his voice, then they age like any note.
- **How it appears.** The person types `? what do you remember` or hovers the butterfly for 1 s (cursor changes to a question mark). He flies to the left margin and writes, e.g. *You own: "states, and where a miss sends you." You tend to code before the smallest case.* Under it, a faint `all` link opens the existing full page (`#mem`) for editing/deleting. The "noted" receipt (see audit) closes the loop when something new is remembered.
- **Why.** Transparency about memory without a dashboard; the margin is already where his voice lives. The full page remains for control (delete), so nothing important is hidden.

### A5. A gentle way back · effort M · rank 5

- **What.** A way to return to an earlier idea without scrolling hunts: your own earlier blocks, erased attempts (the faint strikethroughs), and held words.
- **How it appears.** `Alt+↑` / `Alt+↓` steps a faint caret marker (2 px chalk bar in the left gutter of the centre column) through your *own* blocks, newest first, scrolling smoothly; `Enter` copies that block down as a new block to continue from it (the original stays, branch-like). In the tour's path view (`Esc` twice), clicking a dead end does the same. Held words: clicking a glowing word scrolls to it and lights it once.
- **Why.** Things' start dates bring a to-do back at the right moment; here the person, not the coach, brings an idea back. Nothing new is drawn until the keys are used.

### A6. One-line help on demand · effort S · rank 6

- **What.** The board's grammar in one graphite caption.
- **How it appears.** A bare `?` on an empty line, then Enter (instead of asking the coach an empty question), writes a caption under the input: `? asks or makes · select + ? asks about that · / goes straight to the board · ``` opens code · U pins the unknown · Esc shows the edges`. It fades when you type. This replaces every per-feature hint (focuscap, `⌘↵` text, chips label).

### A7. A quiet "you're still on it" for long silences · effort S · rank 7

- **What.** Nothing visual. When the person has been silent for a long time (> 4 min) and the coach chooses rest, the butterfly changes its rest spot to beside the last block they touched. That is the only signal that he is still attending.
- **Why.** Calm tech's "inform and create calm": the person knows he is there without a word or a badge. Deliberately *not* a progress bar or nudge.

### Considered and rejected

- **A visible hint counter / ladder indicator.** It turns hints into a score.
- **A persistent outline or table of contents.** The path view (Esc) does this on request.
- **Keyboard shortcut overlay with icons.** A6 is enough.
- **Coach-set pinned unknown, coach-started timer.** Both lead the person.
- **Streak or session count in the edge.** Praise in another form.

## Asking him to make things (new brief, 2026-11-06)

The user's own line for Flutter: *"an interactive magical feeling problem solving environment with near zero unneeded friction and a coach that guides thinking."* New requirement: the person can ask the coach to make anything on the board (move things, draw a diagram, run a Python script, explain a concept in writing) and he does it. These requests start with the person, so they fit "the person drives". Without a request, he still only guides.

### The lowest-friction way to ask: one character, typed where you are

No menu, no chat box, no command palette, no modal. The request is a line on the board, like everything else.

| You type | Who it goes to | Example |
|---|---|---|
| `? …` | **The coach**, for a question *or* a request to make something. He decides how to do it and which board ability to use. | `? draw the states as a little graph` · `? run this with n = 10^6` · `? explain linearity of expectation` · `? put the base case above the loop` |
| `/ …` | **The board** directly: a mechanical verb with no judgement and no comment. This is the fast path for people who know what they want. | `/run` · `/draw a -> b -> a` · `/move b5 above b2` · `/py print(sum(range(10)))` |
| anything else | Your own work. Nobody acts on it; he only notices. | |

Why one prefix and not a set of commands: the person shouldn't need to know which agent owns which ability. `?` covers questions and requests to make things alike, and the coach routes the request. Only `/` needs a vocabulary, and it is optional.

**Scoping without pointing devices.** The cheapest way to say "this":
- **Select, then press `?`.** With words, a line of code or a diagram node selected, pressing `?` opens a one-line inline field right under the selection (serif italic placeholder `ask about this…`, 13 px). Enter sends, Esc cancels. The request is anchored to the selection, so `? why` or `? draw this` is enough. This is the single most important low-friction move: the person never describes *where*.
- **Refer by speech, not by ids.** "the second equation", "my loop", "the last thing you drew". The coach resolves the reference; ids like `b5` are accepted but never required.
- **Refine by typing again.** `? bigger`, `? as a tree`, `? only the first three rolls`. A refinement replaces the last made object in place rather than adding a new one.
- **Repeat with `↑`.** On the empty input, `↑` recalls your last request for editing, like a shell.

**On touch:** selecting text shows one small `?` glyph beside the selection (the native selection menu can't be extended from a web page). Tapping it opens the same inline field.

**Discoverability without chrome:** the A6 help caption gains `? asks or makes · select + ? asks about that`. After 8 s on an empty board, one of the delayed graphite sample phrases can be a request (`? draw it`) so people see that he makes things.

### How a request is carried out (feels instant, never a spinner)

1. **Attention first, within 100 ms.** The butterfly flies to the request line (or the selection) at once. That flight is the acknowledgement; there is no "thinking…" text.
2. **The request line quietens.** Once he has started, the `?` line shrinks to 13 px graphite (the tour's `.you.req.shrunk`). It stays as a record of who asked for what.
3. **Speed by kind.** Moving things and `/` verbs need no model call, or the quick tier, and land in under 1 s. Diagrams and explanations use the default tier. While a request takes longer than 1.5 s, the shrunk request line shows the existing faint reading sweep (`.reading`), and nothing else does.
4. **Objects never redraw; they move.** A moved block slides to its new place over 400 ms with `--ease`; a diagram draws in stroke by stroke; text writes in the coach's hand. Under reduced motion, these become a 150 ms crossfade.
5. **Typing interrupts.** If the person starts typing while he is making something, he finishes the current stroke and stops; the half-made object fades, as interrupted notes do now. Their typing is never blocked.

### Where made things go, and how they stay minimal

| Made thing | Where it lands | Its form |
|---|---|---|
| Diagram the person asked for | **Centre column, directly under the request.** Once asked for, it is the person's material. | Chalk strokes in the diagram kit, `--stroke` colour. No frame, no card, no title. |
| Moved or reordered blocks | Their new place in the centre. | A 400 ms slide. No marker left behind except the ordinary undo. |
| Code run / Python script | Centre, under the request: the code in Geist Mono, then the output. | Exactly the same look as the person's own code block. Output in graphite, one dot per test as today. |
| Short explanation (≤ 4 lines) | **Right margin**, as a coach note. | His normal voice. It ages like any note. |
| Longer explanation | Right margin, first 4 lines, then a graphite `more` that expands in place. On a phone, inline under the request. | Never a modal, never a panel. Headings only if the explanation has more than one part. |
| Table or worked numbers | Centre, under the request. | Rules only between rows (1 px `--rule`), tabular figures, no header fill. |

Rules for every made object:
- **One caption at most,** 13 px graphite, only if it carries a fact the object can't show (`ran as Python · 0.8 s`, `simulated 10^6 rolls`). No "Here's your diagram!".
- **Controls appear on hover or focus only,** as graphite words under the object: `again · undo · remove`. `⌘Z` undoes the whole made object in one step. `remove` leaves the faint struck-through trace the board promises for erased work; nothing vanishes.
- **Made by him, owned by you.** After it lands, the person can edit it like their own text. The board never re-applies his version on top of their edits.
- **Distinguishable without decoration.** Objects he made carry a 2 px `--coach-soft` tick in the left gutter, visible only on hover. They don't get a different colour, because once asked for they are the person's work.
- **At most one object per request.** If a request needs several things, he makes the first and asks `? and the table too` back in a margin note. The board never fills up from one line.

### Guardrails: making isn't solving

- **Draw what they said, not the answer.** `? draw it` draws the states and transitions the person has written; it never adds the missing equation or the result.
- **Explain the concept, not this problem's answer.** `? explain linearity of expectation` is general, with a small example that is *not* their problem, unless they ask `? apply it here`.
- **Run what they wrote.** `? run this` runs their code as is. If it fails, the output shows the failure. He doesn't fix it unless asked, and when asked (`? fix it`) he names the smallest failing case first, as the persona requires.
- **"Solve it" gets one check.** `? solve it` or `? just tell me` gets the persona's single `Sure? You were close.` A second ask is honoured.
- **Unasked, nothing changes.** Requests unlock making things only for that request. His unprompted repertoire stays: rest, look, mark, note, hold, weigh, pencil.

### Tool contract additions (for `coach.js`)

```text
{"do":"make","kind":"diagram|table|code","about":"b3","request":"b7","spec":{...}}   centre, under the request; spec is the figure language, not SVG
{"do":"move","block":"b5","to":{"before":"b2"}}                                    slide, never redraw
{"do":"run","lang":"js|python","request":"b7","code":"...","from":"b4"}            "from" = run their block as is
{"do":"explain","request":"b7","text":"...","more":"..."}                          right margin; "more" opens in place
{"do":"replace","made":"m2","with":{...}}                                          refinement: "? bigger", "? as a tree"
```

Every one of these is accepted only when the trigger is a `?` or `/` request from the person (`trig.kind==='ask'`). On any other trigger the board rejects them; the rule lives in code, not only in the prompt.

**Python under the artifact CSP.** The brief says Pyodide can't load (its wasm comes from another host). Two honest options: (a) **Brython** or **Skulpt**, pure-JS Python interpreters published on cdnjs/jsdelivr, run inside the existing blob Worker with its 3 s timeout. Check in the published page that they load and that `eval` is allowed there before relying on them. (b) Until then, he translates the Python to JS, runs the JS, shows the Python as written, and adds the caption `ran as JavaScript`. Never show output the board didn't actually compute.

## Typography

Keep type system B. Small changes only:

- **Three sizes for chrome and captions, total:** 13 px (captions, edge, pinned unknown), 15 px (replies, bet), body sizes as now. Today there are 11, 11.5, 12, 12.5, 13, 13.5, 14, 15, 15.5 px in captions and chrome. Collapse 12–13.5 to 13 px; keep 12.5 px only for `.coach .aside` (weight 550).
- **No uppercase anywhere.** Remove the base `text-transform:uppercase` rules instead of overriding them.
- **One placeholder voice.** Serif italic only for the empty board's single sentence; everything else in the chrome is Instrument Sans 400.
- **Numbers in chrome use tabular figures:** `font-variant-numeric:tabular-nums` on the edge strip, results and bet values.

## Spacing rhythm

One 4 px base and one row rhythm:

- `--s1:4px --s2:8px --s3:12px --s4:20px --s5:36px --s6:56px`
- Between rows: `--s5` (36 px) everywhere. Today it is 56/48/44/36 depending on which file wins.
- Inside a row: `--s2` between related lines, `--s3` before a caption or result, `--s4` before a code block.
- Column gap: `--s6` (56 px) at ≥ 1360 px, 40 px below.
- Top padding of the board: `12vh` stays; the sleeping edge needs nothing reserved.

## Colour

Lamplight stays. Rules to enforce in code, not only in notes:

- **Chrome is never brighter than `--chalk2`, and at rest is `--faint`.** Only the person's text reaches `--chalk`.
- **Amber is only for held words, the coach's pointing glow and underlines he makes.** Not for receipts (`.remembered`), not for the moves shelf, not for the demo's feature codes. Count: at most two amber things on screen.
- **No filled controls.** The Run pill and the bet buttons become text.
- **No literal colours in components.** Add the missing tokens and replace every `rgba(...)` with `color-mix()` on a token.

## Concrete CSS / token changes

A single token block to replace both `:root` blocks:

```css
:root{
  --slate:#1a1a19; --chalk:#ebe8e2; --chalk2:#aba79f; --faint:#7a776f; --rule:#33322f;
  --coach:#b6c3ec; --attn:#f2b84b; --green:#93d6d0; --pink:#e47e5e; --stroke:#d9d5cc;
  --coach-soft:color-mix(in srgb,var(--coach) 62%,transparent);
  --attn-soft:color-mix(in srgb,var(--attn) 16%,transparent);
  --s1:4px; --s2:8px; --s3:12px; --s4:20px; --s5:36px; --s6:56px;
  --cap:13px; --ease:cubic-bezier(.4,.1,.3,1);
}
.row{gap:var(--s6);margin-bottom:var(--s5)}
@media (max-width:1360px){.row{gap:40px}}
```

Chrome that sleeps:

```css
#edge{position:fixed;inset:auto 0 0 0;height:32px;padding-bottom:env(safe-area-inset-bottom,0px);display:flex;justify-content:center;gap:var(--s4);
  align-items:center;font:400 var(--cap)/1 "Instrument Sans",sans-serif;font-variant-numeric:tabular-nums;
  color:var(--faint);opacity:0;transition:opacity .2s;z-index:22}
body.edge #edge{opacity:.85}
body.typing #edge{opacity:0!important}
#edge button{all:unset;cursor:pointer}#edge button:hover{color:var(--chalk2)}
#status{top:auto;bottom:var(--s3);font-size:var(--cap);transition:opacity 1.2s}  /* errors only, fades; hidden while #edge is open */
#top2{display:none}  /* its buttons move into #edge */
```

Run, chips, captions:

```css
.runb{font:500 var(--cap) "Instrument Sans",sans-serif;color:var(--chalk2);background:none;border:0;
  border-bottom:1px solid var(--rule);border-radius:0;padding:2px 0}
.runb:hover{color:var(--chalk);border-color:var(--chalk2)}
.chips{gap:0;opacity:0;animation:appear .8s 8s forwards}
.chips button{border:0;padding:0;font-size:var(--cap);color:var(--faint)}
.chips button+button::before{content:'·';margin:0 10px;color:var(--rule)}
.chips button:hover{color:var(--chalk2);text-decoration:underline 1px;text-underline-offset:3px}
@keyframes appear{to{opacity:1}}
.remembered{color:var(--faint)}
.codeblk .pyed{min-height:4.5em}
@media (hover:none){.edbar span{display:none}}
```

Focus mode keeps the unknown:

```css
body.focus .row:not(.focusrow){opacity:.07}
body.focus .row.problem{opacity:.35}
body.focus #sticky{opacity:.95}   /* the pinned unknown is never dimmed */
```

Base cleanup (in the product build, not by overriding):

```css
/* delete: text-transform:uppercase and letter-spacing:.05–.08em in .coach .aside, .spec-h, .code .cap */
/* delete: JetBrains Mono from the font request; .code,.spec-ex,.ghost-del.mono → "Geist Mono" */
/* delete: .ember, .mote, .spark, .dust, #night, #lamp (dead since the lamp and motes were removed) */
```

Reduced motion:

```css
@media (prefers-reduced-motion:reduce){
  .held,.held2{animation:none}
  .c{transition:none}
  .m{transition:none;clip-path:none}
  #edge,.coach.aged{transition:none}
}
```

## Phone and tablet

- **Phone (< 700 px): one column, no margins.** Coach notes sit under the block they are about, indented 12 px with a 1 px `--coach-soft` left rule (the pencil style), so his voice is still not in "your" column visually. The butterfly rests at the right edge at 70 % size and never crosses text.
- **Phone input:** no `⌘↵` text; a `run` text button is the path. Code blocks start at 3 lines. The sleeping edge opens with a tap on the bottom 24 px, above the home indicator (not two fingers, which conflicts with scrolling).
- **Phone purpose:** the brainstorm (§4.7) is right: phone is for the cold open, placing a bet, and reading look-back. Do not optimise the code editor for phones beyond "it works".
- **Tablet (700–1100 px):** keep the three lanes but narrow the margins to 200 px and the coach to 16 px; at < 980 px collapse to the phone layout (the current breakpoint).
- **Safe areas:** the edge strip and status use `env(safe-area-inset-*)` (`#top2` already does on the right; apply it to all fixed chrome).
- **Bug seen at 375 px:** `#status` (left) and `#top2` (right) overlap into one line. A2 removes the overlap.

## Picks for the master demo (9)

0. **Select + `?` to ask for something, and the made object landing under the request** with no frame, one graphite caption and hover-only `again · undo · remove`. Show one diagram, one move, one run and one margin explanation.

1. **Pinned unknown (A1)**, including staying lit in focus mode. Smallest change, clearest Pólya.
2. **Sleeping edge (A2)** for both the product chrome and the tour's chapter bar.
3. **Run as text, no filled controls**; chips as plain graphite phrases that appear after 8 s.
4. **Placeholder disappears after the first block**; the `.focuscap` caption shows once per person.
5. **Time on request (A3)**: `24 min` in the edge, used once at look-back.
6. **Memory peek in the margin (A4)** plus the graphite `noted · "…"` receipt with undo.
7. **Notes age to 45 %** on the live board (port from the tour).
8. **One token block and one 36 px rhythm**, deleting the stale base palette, JetBrains Mono and uppercase labels.

Optional if time allows: **A5 way back** (`Alt+↑` through your own blocks).

## Prototype

`coach/research/minimal-proto/index.html` is a static, self-contained page (no build) showing A1, A2, A3, A4, A6, the text Run button and the delayed graphite chips on the Lamplight tokens above. Open it from disk. It is throwaway: no coach, no `claude.use`.

## Sources

- iA Writer, [Focus Mode](https://ia.net/writer/support/editor/focus-mode) and [iA Writer](https://ia.net/writer)
- Things 3: [MacStories review](https://www.macstories.net/reviews/things-3-beauty-and-delight-in-a-task-manager/), [Blake Crosley, Things design guide](https://blakecrosley.com/guides/design/things), [Apple App Store story](https://apps.apple.com/us/story/id1390028519)
- Linear: [How we redesigned the Linear UI](https://linear.app/now/how-we-redesigned-the-linear-ui), [MacStories on ⌘K bars](https://www.macstories.net/linked/command-k-bars-as-a-modern-interface-pattern/), [Maggie Appleton, command bar](https://maggieappleton.com/command-bar)
- Calm technology: [Wikipedia](https://en.wikipedia.org/wiki/Calm_technology), [Amber Case, principles](https://www.caseorganic.com/post/principles-of-calm-technology), [Adobe, Calm technology in the era of experience design](https://blog.adobe.com/en/publish/2016/10/12/calm-technology-in-the-era-of-experience-design), [O'Reilly, *Calm Technology*](https://www.oreilly.com/library/view/calm-technology/9781491925898/), [Calm Tech Institute](https://www.calmtech.institute/resources)
- Progressive disclosure: [NN/g video](https://www.nngroup.com/videos/progressive-disclosure/), [The Decision Lab](https://thedecisionlab.com/reference-guide/design/progressive-disclosure)
- Tufte: [Georgia Tech notes on Tufte](https://www.cc.gatech.edu/~stasko/7450/16/Notes/tufte.pdf), [Michigan, Tufte's principles](https://websites.umich.edu/~mmmc/516/notes/TuftePrinciples.pdf), and a dissent: [Cornell INFO 3312 slides](https://info3312.infosci.cornell.edu/slides/14-tuftes-world.html)
- Dieter Rams, ten principles for good design: [Vitsœ](https://www.vitsoe.com/us/about/good-design) (from general knowledge; not fetched this session)
- Bear, Stripe Press, Zero UI: described from general knowledge of the products (Bear's hidden Markdown and inline tags; Stripe Press's sidenote layout; "Zero UI", Andy Goodman, Fjord, 2015); not fetched this session.
- Riddled, Lamplight and type system B: `palette-notes.md` and `type-notes.md` in this project.
- Internal: `coach/persona.md`, `coach/body-feedback.md`, `coach/board-feedback.md`, `coach/brainstorm.md` §3.9 and §4.7; live board `coach.html` checked in the browser at 1024 px and 375 px.
