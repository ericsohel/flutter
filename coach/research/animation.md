# Flutter motion: research and recommendations (2026-11-06)

Scope: the butterfly (flight, wingbeat, idle, stillness, landing, beam, turning to look), chalk strokes, text appearing, FLIP, focus mode, reduced motion, and render performance. The engine studied is `BF` and its helpers in `app/final-src/engine.js`. Measurements came from the built `coach.html`, driven through headless Chrome with a small CDP script. Prototypes and scripts are in `coach/research/animation-proto/`.

## Verdict

The butterfly's anatomy is already excellent: out-of-phase fore and hind wings, perspective fold, flexing tips, an abdomen that pumps, lagging antennae. The next step is not more motion but less, and better-timed. Three things currently pull focus from the person's work:

1. **He is never really still while they think.** "Still" lasts only 1.8 s after a keystroke. After that he hovers in place again, and every 7–15 s he flutters off and back. Each of those starts is a motion onset in peripheral vision, which is exactly the kind of motion that captures attention (Abrams & Christ 2003).
2. **Every flight scrolls the person's page** toward his destination.
3. **Long, symmetric flights** take 1.3–1.9 s and cross the person's column at the height of their lines.

Fix these, put the loop to sleep when nothing moves, and wire up reduced motion. That is most of the value.

**One rule to adopt as policy, the motion budget.** The coach may start at most one motion every 20 s unless the person asked for him. He makes none within 1.5 s of a keystroke, and everything he starts recedes or fades rather than approaching or growing.

## Making things on request: how it should look and feel

The user's new brief: the person can ask the coach to create anything on the board (move things around, draw a diagram, run a Python script, explain a concept in writing), and he does it. These are the person's own moves, so motion here *answers* them instead of interrupting. The budget rule doesn't apply to an asked-for change, but stillness while the person types still does.

"Magical" comes from three things. The board starts to answer at once. Things move rather than pop, so the person never loses track of what they had. Everything lands exactly where they expected. "Busy" comes from the opposite: long performances, several things moving at once, motion nobody asked for, and showing off the making instead of the result.

### Timing for any request

| Moment | Rule |
|---|---|
| Acknowledge | **Under 100 ms** from Enter. The butterfly turns toward the place the result will go (item 6), or makes a short hop if that place is out of his view. No spinner, no "thinking" shiver unless he is really weighing something. |
| Waiting for the model (sample takes 1–60 s) | If nothing is ready after **400 ms**, a faint, static outline appears where the result will land (0.12 opacity, coach colour, no shimmer). It reserves the space now, so nothing jumps later. The butterfly perches beside it, still. Under 400 ms, show nothing, so fast answers never flash a placeholder. |
| Build | The result arrives in **2.4 s or less**. The structure comes first, so it reads even when half-built. |
| Settle | Nothing keeps moving after it is done. Diagram animations run once; replays are on request. |
| The person types mid-build | Finish at once: snap to the final state with a 120 ms fade. Their typing always wins. |
| Esc / undo | Reverse the same motion, faster (250 ms). Undo looks like time running backward, not like a new event. |

### Each kind of request

- **Create a diagram** (item 9).
  - Draw it in a hand order: nodes or shapes first, then connections, then labels. Each label arrives with its stroke.
  - Use constant hand speed with pen lifts, within the 2.4 s budget. For figures with more than about 20 strokes, draw the skeleton by hand and fade the rest in over 300 ms, so a big figure never takes 8 s.
  - The board draws; the butterfly does **not** trace the strokes like a pen. That would be 2–4 s of motion in the person's view, and it makes the coach the performer. He perches at the figure's edge, turned toward it.
- **Move or rearrange** ("put these side by side", "move the table under my code"): one `arrange()` (item 11).
  - Every item that moves, including the ones making room, moves together on one critically damped spring: **T = 0.45 s, ζ = 1** (k ≈ 195, c ≈ 28).
  - At most 30 ms stagger, in reading order. Marks ride along with their words. Nothing unrelated moves.
  - Paths are straight with at most a slight arc. No overshoot, no squash: they are the person's things, not toys.
  - The person's own text may be moved on request but is never altered.
  - If the destination is off screen, scrolling is allowed here because the person asked: 400 ms with `cubic-bezier(.2,0,0,1)`, landing the moved item at about a third of the way down the screen.
- **Run a Python script** (the board reports).
  - Output appears as facts, not as a show. Test dots appear 40 ms apart, and each value fades in over 150 ms.
  - For runs over 400 ms, a single 1 px graphite line grows along the bottom of the code block, as an honest sign that it is running. It disappears on completion.
  - No celebration on success. A failure gets the chalk ✗ drawn once, in 200 ms.
- **Explain a concept in writing.**
  - He writes in his own lane at the pace text streams in, clamped to 30–60 characters a second (item 13). That is about twice reading speed, so the person never waits on the animation.
  - Clicking the note, or starting to type, finishes it at once.
  - A long explanation (more than about six lines) becomes a coach card under the request in the side lane. The card reveals line by line, each line fading in over 150 ms, rather than typing out 600 characters one by one.
  - **Open question for the merger:** the persona says he never writes in the centre column. If the person asks for an explanation "here", should a coach card be allowed under their request in the centre, visibly his (serif, coach blue)? My recommendation is yes, but only on an explicit request.
- **Anything else he makes** (tables, a timeline, a worked example): new objects grow out of the reserved outline with an 180 ms fade and a 4 px settle upward. They never fly in from off screen, and they never scale from zero, because looming objects capture attention.

### Guardrails that keep it from feeling busy

1. **One motion event per request.** If a request needs several steps (draw, then move, then run), chain them. Never run two motions at once in different places.
2. **Results land where the person looked.** That is next to the request, or where they pointed or selected. Never in a place chosen for layout reasons that they have to search for.
3. **Show the result, not the effort.** No progress spinners, sparkles or "magic" particles. The only signs of work are the reserved outline and, for code, the graphite line.
4. **Everything requested is reversible** with the same motion backward, so asking costs nothing.
5. **Unasked, nothing here applies.** Without a request, he only marks, points and writes in his lanes, under the motion budget.

## What the engine does today (measured)

| Thing | Today |
|---|---|
| Render loop | `setTimeout(loop,16)`, forever. Measured 49 ticks/s, median interval 16.8 ms, **p95 33 ms** (dropped frames, so judder), max 233 ms. |
| DOM writes | **~4,000 `setAttribute`/s while resting; 3,364/s while "still"**. The 44 hidden trail lines are rewritten every tick, and the `filter` string is rebuilt every frame because the glow breathes. |
| Wingbeat by mood | still 0.17 Hz (4–26°), rest 0.39 Hz (0–66°, with 38% of beats followed by a 1.1–3.3 s "bask"), write 2.0 Hz, think 7.0 Hz, hop 2.9 Hz, fly 3.3 Hz (−12–82°). |
| Hover drift while perched | rest: about ±3.6 px horizontally and ±4.3 px vertically, continuously, plus wing-coupled bob 0.35 px. Still: drift 0.18. |
| Idle excursion | In rest, every 7–15 s: flies 8–17 px sideways and 5–14 px up, then back, over 1.5–2.2 s. |
| Flight duration | `T = min(1900, 700 + 0.95·d)` ms; hops (d < 60) take `420 + 4·d`. Measured: 40 px → 578 ms, 200 → 897, 612 → 1,284, 1,000 → 1,657. |
| Flight speed profile | Symmetric: peak speed at 0.48–0.55 of T. Peaks of 106 / 372 / 744 / 991 px/s for those distances. Bank up to 30°. Upward lift of 37 px at d = 200, 53 px at 1,000, and 0 on vertical moves. |
| Camera | `flyC` calls `camTo` on every flight. The page then eases at 7.5% of the gap per 16 ms, up to 22 px/frame (about 1,375 px/s), and backs off for 4 s after the person scrolls. |
| Landing | Wings switch to rest values with an exponential lag (time constant about 140 ms). The body dips 1.6 px with ω = 6 rad/s and decay 2.4/s, so **ζ ≈ 0.37**: about three visible bobs over 2.5 s. |
| Turning to look | First-order lag `K(5)` (63% in 200 ms, 95% in 600 ms), up to **±80°** even while perched. |
| Beam | 380 ms turn first, then grows over 380 ms (ease-out cubic), holds, and slides toward the target over 420 ms. 1.3 px wide, white gradient from 0.95 to 0.3. The target gets a white 10 px glint at +500 ms. Default 2.4–2.6 s. |
| Glow | Pure white; drop-shadow 3.6 px at 0.82 plus 13 px at 0.3; breathes ±9% on a 4.6 s period; still = 0.38×. He is the brightest object on the board. |
| Light trail | Segments live 650 ms. Visible above 40 px/s and full at about 460 px/s, so it is at full strength on every long flight. |
| Chalk strokes | Per stroke: `clamp(L·1.6, 140, 700)` ms, with L in **viewBox units**, eased `cubic-bezier(.4,.1,.3,1)`. The next stroke starts at 85%, so there is no pen lift. Totals: pencil figure (7 strokes) ≈ 2.0 s, LRU frames (11) ≈ 4.0 s, LRU diagram (13) ≈ 4.6 s. |
| Text | One span per character with a 0.14 s opacity fade. The coach writes at 22 ms/char, ×0.7 on spaces and ×4 on punctuation: about **40 chars/s**, roughly twice reading speed. |
| FLIP | `glideTogether` takes 1.1 s at `cubic-bezier(.5,0,.2,1)`; LRU nodes take 0.8 s. `relayout()` rebuilds every mark instantly, so marks jump while their blocks glide. |
| Focus mode | Other rows fade to 0.07 over 0.9 s; vignette 1.2 s; butterfly 0.18. The path-view zoom scales `#board` over 1.4 s. |
| Reduced motion | `flyC` has a `window.calm` crossfade (200 ms), but **nothing sets `calm`**: there is no `prefers-reduced-motion` check anywhere in the JS. CSS only disables `.grow`. |

## Ranked recommendations

Effort: S < half a day, M ≈ a day. Each item is judged against one test: does this motion follow the person, or does it pull their eyes off their own work?

### 1. Perched means on the slate: real stillness while the person is at the board · S
- **What.**
  - Perched = no hover drift, no bob, and no idle excursions (delete them).
  - "Still" holds whenever the person has typed in the last 45 s or the input has focus, not just for 1.8 s.
  - In still, the wings freeze in a V: `still:{per:9, lo:8, hi:12, bob:0, drift:0}`, and `rate = 0` when not flying.
  - Rest mode (the person away for 60 s or more) allows one slow open-and-close of the wings, taking 1.6 s, every 12–30 s at random.
- **Why.**
  - Abrams & Christ found that the *onset* of motion captures attention, while ongoing motion mostly doesn't. The excursions are pure onsets.
  - Apple's reduced-motion criteria name "peripheral motion" and "any other ongoing motion" as problems.
  - Real perched butterflies sit still in a basking V (Heinrich 1990: pierids hold 5–75°).
  - The coach asked for exactly this himself (body feedback, change 1). Pauses are when the person thinks, so pauses are when he must be stillest.
- **How (`engine.js`).**
  - `M.still` and `M.rest` as above, with `drift: 0` in both.
  - Turn the idle-excursion block (`if(!S.plan&&!S.exc&&restMood…)`) off.
  - `const rt = S.hold>now || (still&&!S.plan) ? 0 : …`.
  - In `write()`, replace `stillT = setTimeout(…, 1800)` with a 45 s idle timer that is reset on input.
  - Proven in `animation-proto/coach-patched.html`.

### 2. The person owns the viewport · S
- **What.**
  - The coach never scrolls the page.
  - If his destination is off screen, he flies to the nearest viewport edge and waits there, dimmed.
  - Scroll only for a gesture the person asked for (`?`, look-back), and only after 1.5 s without typing.
- **Why.** Scrolling moves *their* work under their eyes. That is the strongest possible focus pull, and it's the AI driving.
- **How.**
  - In `flyC`, drop the unconditional `camTo(...)` and add `flyC(x, y, {follow: false})`.
  - Keep the explicit `camTo` calls in `lookBack` and `lift`, gated on "asked".

### 3. A render loop that sleeps · S
- **What.**
  - Use `requestAnimationFrame`.
  - Sleep after 30 frames in which nothing has changed (no plan, no beam, no excursion, trail empty, wings frozen or basking).
  - Wake on a class change (`MutationObserver`), `plan()` or `beam()`.
  - Skip all trail writes when the trail is off.
  - Write `filter` only when the glow changes (see 8).
- **Why.**
  - Vsync-aligned frames remove the p95 33 ms judder.
  - The board review asked for this ("stop the butterfly's loop while he is still").
  - A hidden tab stops costing anything.
- **Measured in the patched copy.** Rest: 4,005 → **845 writes/s**. Still: 3,364 → **0** (the loop is asleep).
- **Gotcha found while prototyping.** After a sleep, `S.t` is stale, so a new plan whose `t0 = S.t` finishes on its first tick, which is a teleport. On wake, set `S.t = now` and push `S.plan.t0` to `now`. This is in the patch.

### 4. Shorter, asymmetric flights that route around the person's lines · M
- **Duration.** `T = clamp(420 + 0.6·d, 480, 1300)` ms; at d = 1,000 that is 1.02 s (today 1.66 s). Hops: `clamp(260 + 3·d, 260, 440)`.
- **Speed profile.** A quick take-off and a long landing, with peak speed at about 35% of T.
  - Replace the symmetric `herm` with a Hermite whose end tangent is 0 and whose start rate is about 1.6.
  - Or use time warp `s(u) = bezier(.3, 0, .15, 1)` when starting from rest.
  - Real take-off is a leg kick that is over in 18 ms (Bimbard et al. 2013). Landing is the slow part.
- **Routing.**
  - When the straight path crosses the centre column, pass through the nearest gap between rows (stay at least 24 px from any line).
  - Or, if there is no gap within 120 px, pass above the top of the block.
  - While over the column, glow drops to 0.5. Never fly across the line the caret is on.
- **Glides.** For d > 300, use 1–2 glides covering 30–40% of the path (today 12–22%, and only for d > 220). Glide phases have no wingbeat, so they are calmer.
  - People preferred 3 Hz with a 1:1 flap-to-glide ratio (Reiter & Moore 2024).
  - Pieris glides about 20% of the time; Morpho about 50% (Le Roy et al. 2021).
  - Keep flight at 3.3 Hz: real butterflies beat at 9–20 Hz, but at 38 px, 3–6 Hz is what reads, and what films and games use.
- **Remove the light trail.** It stretches each onset by 650 ms, and the brainstorm already lists it as optional.
- **How.** All of this lives in `plan()`: `T`, the `c1`/`c2` control points (insert the waypoint as a two-segment plan), and the `gw` glide windows. In `tick()`, set `S.tr = 0` to turn the trail off.

### 5. Landing: flare, touch, two slowing beats, fold · S
- **What.**
  - In the last 120 ms the wings spread and hold (a glide-in).
  - On touchdown, two beats slow from a 0.35 s period to 0.7 s, then the wings fold to the perch V.
  - The dip becomes a critically damped spring of 1.2 px, with period T = 0.45 s and ζ = 1 (k ≈ 195, c ≈ 28, m = 1). It settles in about 0.4 s with no bob.
- **Why.** The present dip (ζ ≈ 0.37) bobs three times; overshoot reads as play, not attention. M3's "effects" springs and SwiftUI's `.smooth` both use ζ = 1 for anything that shouldn't call attention.
- **How.**
  - Replace `oy += 1.6*(1-cos(lt*6))*exp(-lt*2.4)` with a spring state `S.ly`/`S.lv` stepped with `k = 195, c = 28`, kicked by `v = 30 px/s` on landing.
  - Add a `landing` mood ramp in step 2 of `tick()`.

### 6. Turning to look: small, critically damped, antennae first · S
- **What.**
  - While perched, cap the turn at ±25° and use a spring with T = 0.5 s and ζ = 1 (k ≈ 158, c ≈ 25).
  - The antennae lead by 80 ms, tipping 1 px toward the target.
  - A target more than 25° off gets a 30–50 px re-perch hop instead of a spin.
- **Why.**
  - An 80° spin in place is a large motion onset.
  - The brainstorm's own spec is "rotates 20° to face it. Nothing else moves."
  - Antenna lead is the only anticipation this needs.
- **How.** In section 5 of `tick()`, clamp `rt2` to ±25 when `!S.plan`, swap `K(5)` for a spring, and add an `aimLead` offset to `tdx`/`tdy`.

### 7. A quieter beam that recedes · S
- **What.**
  - The beam goes from 0.55 to 0.25 opacity, tinted `#dfe5f7`, 1.1 px wide.
  - It grows over 260 ms with M3 emphasized-decelerate, `cubic-bezier(.05,.7,.1,1)`.
  - The target glint turns warm: `0 0 8px rgba(255,243,220,.45)`.
  - It holds **until the person types or 2.4 s pass**, then fades in place over 220 ms instead of sliding into the target.
- **Why.**
  - The point of the beam is the lit word, not the ray. A white beam at 0.95 is brighter than the person's chalk.
  - Receding or fading objects don't capture attention, while looming ones do (Franconeri & Simons 2003).
  - Ending on a keystroke means the person can always dismiss it.
- **How.** `drawBeam()`: new gradient stops, `grow = e(t/260)`, replace the `tail` lerp with an opacity fade, and call `S.beam.end()` from the typing handler. Also the `.glint` CSS.

### 8. Brightness hierarchy: the person's work is the brightest thing · S
- **What.**
  - Glow multiplier: perched 0.55, still 0.3, flying 0.8, pointing 1.0.
  - Warm tint `#fff3dc`, as the palette notes say.
  - Breathing ±4% on a 6 s period, and none in still.
  - Render the glow as a static `drop-shadow` on an inner wrapper plus a radial-gradient child whose **opacity** is animated. Stop rebuilding the `filter` string every frame.
- **Why.** The coach asked to "give the light to the person". Opacity is compositor-only, while a filter rewritten every frame means style recalculation and repaint on the main thread.
- **How.** Section 7 of `tick()`, plus two elements added to the `#nubCoach` markup.

### 9. Chalk strokes at a constant hand speed, with pen lifts and a time budget · M
- **What.**
  - Duration from **screen** length: `Lpx = L · getScreenCTM().a`, and `dur = clamp(120 + 0.9·Lpx, 160, 600)` ms.
  - Easing is minimum-jerk, which `cubic-bezier(.5,0,.5,1)` fits within 0.009. Today's `(.4,.1,.3,1)` is off by 0.25 and starts fast.
  - A 60–110 ms random pen-lift gap between strokes, with no overlap.
  - Labels fade in with the stroke they belong to.
  - A **2.2 s budget per figure**: if the total would exceed it, scale every stroke down uniformly (minimum 120 ms).
  - `/draw` tidy morphs the person's strokes in place over 280 ms; it never redraws them.
- **Why.**
  - Human strokes have bell-shaped velocity (Flash & Hogan 1985) and slow down in curves (two-thirds power law, Lacquaniti et al. 1983). A pen lift is what makes it read as a hand.
  - A 4.6 s diagram makes the person wait, and the coach then sets the pace.
  - Re-performing a tidied sketch would mean the board performing the person's work.
- **How.** `drawIn()`: compute everything up front (also fixes the user's "draws then pretends" complaint, which hiding first already fixed), then run one rAF timeline instead of awaiting `sleep` per stroke.

### 10. Reduced motion, actually wired · S
- **What.** `calm = matchMedia('(prefers-reduced-motion: reduce)').matches`, with a change listener and an in-app toggle. Under calm:
  - **Butterfly:** crossfades out and in over 150 + 150 ms, holds a static wing pose, no breathing, no trail.
  - **Beam:** becomes a static coach-blue underline that fades in over 200 ms.
  - **Figures:** each fades in whole over 150 ms.
  - **Text:** each word fades over 120 ms, or the whole note at once.
  - **FLIP:** becomes a 150 ms crossfade.
  - **Camera:** none.
- **Why.** Apple replaces motion with "a dissolve, highlight fade, or color shift". WCAG 2.3.3 covers this, and the board review listed it.
- **How.** At the top of `engine.js`, then branch in `flyC` (exists), `beam`, `drawIn`, `write`, `glideTogether`/`arrange`.

### 11. FLIP `arrange()` with marks riding along · M
- **What.**
  - One `arrange(mutator)` that measures (First), mutates (Last), inverts with a transform, and plays.
  - Timing: a critically damped spring with T = 0.45 s, or CSS `cubic-bezier(.2,0,0,1)` over 400 ms (M3 standard).
  - Marks attached to a moving block get the same transform during the glide and are rebuilt once at the end.
  - Replaces `glideTogether` (1.1 s) and the LRU node transitions (0.8 s).
- **Why.**
  - Objects move rather than redraw, so the person can track their own work.
  - 1.1 s is too slow for something the person asked for.
  - Marks jumping while their words glide breaks "marks stay pinned".
- **How.** A new function next to `relayout()`; `relayout(skipIds)` leaves moving marks alone.

### 12. Focus mode: fast in, slower out, keep context legible · S
- **What.**
  - Entering takes 240 ms with `cubic-bezier(0,0,0,1)`, because the person triggered it and it should answer at once.
  - Leaving takes 400 ms.
  - Other rows fade to 0.14 (not 0.07), so they stay readable if needed.
  - The butterfly dims to 0.18 over 240 ms **without flying**.
  - The path-view zoom takes 600 ms at `(.2,0,0,1)` instead of 1.4 s.
- **How.** CSS in `alive.css`, plus the `board.style.transition` line in the zoom function.

### 13. Text: one clock, stream-paced · S
- **What.**
  - Keep the per-character 0.14 s fade; it reads as ink.
  - Drive writing from one rAF clock at the token arrival rate, clamped to 30–60 chars/s.
  - Cut the ×4 punctuation pause to ×2, because long pauses read as hesitation the coach doesn't have.
  - If the person starts typing while a *finished* note is still animating, finish it instantly rather than animating beside their typing.
- **How.** `write()`.

### 14. Compositing hygiene (the "dims nearby chalk" glitch) · S
- **Findings.**
  - I **could not reproduce** the glitch. Mean luminance of masked chalk text was identical (47.5) across 11 cases: transform and opacity transitions above, below and over the text; `will-change`; the butterfly parked nearby; its opacity transition; characters being written; the board zoom. That held in headless Chrome, in off-screen headed Chrome with GPU flags, and by eye in the desktop app's browser pane.
  - The layer tree shows `#nubCoach` and `#vig` composited for "overlaps other composited content". The text itself is not promoted.
- **Likely mechanism, from the literature (unverified for current Chromium).** When an element containing text gets promoted to its own layer, its text can lose LCD antialiasing on non-opaque layers, and mask layers are rasterised separately.
- **Cheap mitigations either way.**
  1. Keep the butterfly and beam on one stable layer: `will-change: transform` on `#nubCoach`, and move him with `transform: translate3d()` instead of `left`/`top`. Promotion then never toggles mid-flight.
  2. Never promote the person's text (no `will-change` on `.row`/`.you`).
  3. Drop the per-frame `filter` (item 8).
- **Repro page.** `animation-proto/dim-repro.html` has a switch per hypothesis. Test it on the user's own machine, where the glitch was seen.

### 15. Gestures in the person's column · S
- **Held word.** It breathes on a 4 s loop, which is ongoing motion in their column. Make the warm glow static, or slow it to an 8 s period at ±10%.
- **Look-back.** About 2.7 s per move. Any keystroke cancels it, and he returns to perch.
- **Retract.** Keep as is: one 1.5 px line, drawn once.

## Picks for the master demo

1. **Stillness while they think** (1): wings frozen in a V, no drift, no flutter-offs, and the loop asleep (3).
2. **The person owns the viewport** (2): no coach-driven scrolling.
3. **Flights in about a second that slow into the landing** (4, 5): routed through row gaps, no trail, critically damped settle.
4. **Look without flying** (6): a 20–25° turn with the antennae leading.
5. **A beam that lights the word and leaves when you type** (7).
6. **The person's work is the brightest thing** (8): dimmer, warmer butterfly glow.
7. **Chalk at a constant hand speed with pen lifts**, under 2.2 s per figure (9).
8. **Reduced motion wired to the OS setting** (10).
9. **FLIP `arrange()` at about 450 ms, with marks riding along** (11).
10. **Ask, and it appears where you looked.** "Put these side by side, then draw the window as a diagram." The butterfly turns at once, and a faint outline reserves the space. Both blocks glide together in 450 ms, then the diagram draws in hand order in under 2.4 s. Cmd-Z reverses all of it.

## Prototypes (in `coach/research/animation-proto/`)

- `cdp.mjs`: a dependency-free Chrome DevTools driver and PNG luminance reader.
- `m1.mjs`–`m6.mjs`: the measurements above (loop, flights, moods, layers, dimming, stroke budgets, the patched loop).
- `coach-patched.html`: `coach.html` with recommendations 1 and 3 applied (rAF sleep loop, trail skip, still-perch, no excursions, clock reset on wake). `node m5.mjs` compares the write counts; `node m6.mjs` checks flights and beams after sleeping.
- `dim-repro.html`: switches for each compositing hypothesis.

## Sources

**Butterfly biology**
- Jantzen & Eisner 2008, *PNAS*. Pieris 11.8 ± 2.1 Hz; 2.37 m/s; turn radius 1.17 m. https://pmc.ncbi.nlm.nih.gov/articles/PMC2575472
- Bode-Oke & Dong 2020, *J R Soc Interface* 17:20200268. Monarch about 9–10 Hz; upstroke/downstroke ratio 0.82–1.45; amplitude 103–124°; body pitch. https://pmc.ncbi.nlm.nih.gov/articles/PMC7328400
- Zheng, Hedrick & Mittal 2013, *PLoS ONE*. Vanessa about 20 Hz, 120°; wing twist about 40°. https://pmc.ncbi.nlm.nih.gov/articles/PMC3547021
- Le Roy et al. 2021, *Science*. Morpho glides about 50% of the time. https://www.biorxiv.org/content/10.1101/2021.03.22.436469.full
- Johansson & Henningsson 2021, *J R Soc Interface*. Clap-and-peel. https://pmc.ncbi.nlm.nih.gov/articles/PMC7879755/
- Henningsson & Johansson 2021, *J R Soc Interface*. Bank angle about 0.8° per °/s of turn rate. https://pmc.ncbi.nlm.nih.gov/articles/PMC8633796
- Bimbard et al. 2013, *J Exp Biol*. Pieris take-off: leg kick done in 18 ms. https://blog.espci.fr/ramiro/files/2013/12/bimbard_etal_JEB2013.pdf
- Heinrich 1990, *J Exp Biol*. Pierids bask in a 5–75° V. https://cob.silverchair.com/jeb/article-pdf/154/1/31/2457988/jexbio_154_1_31.pdf
- Reiter & Moore 2024. People prefer 3 Hz with 1:1 flap-to-glide; media use 3–6 Hz. https://arxiv.org/html/2404.16985
- Not found: perched wing-flick rates, landing kinematics, lycaenid wingbeat rates.

**Motion systems**
- Material 3 durations: https://api.flutter.dev/flutter/material/Durations-class.html
- Material 3 easings: https://raw.githubusercontent.com/flutter/flutter/master/packages/flutter/lib/src/material/motion.dart
- Material 3 spring tokens (Standard spatial default 700/0.9; effects ζ = 1): https://raw.githubusercontent.com/androidx/androidx/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/tokens/StandardMotionTokens.kt
- Apple HIG, motion (read via a mirror): https://app.unpkg.com/apple-dev-mcp@2.1.9/files/content/universal/motion.md
- Apple reduced-motion criteria: https://developer.apple.com/help/app-store-connect/manage-app-accessibility/reduced-motion-evaluation-criteria
- SwiftUI `Spring(duration:bounce:)`: https://developer.apple.com/documentation/swiftui/spring/init(duration:bounce:).md
- WWDC23 "Animate with springs" (k = (2π/T)²): https://developer.apple.com/videos/play/wwdc2023/10158/
- react-spring configs: https://www.react-spring.dev/docs/advanced/config
- Motion springs: https://motion.dev/docs/spring
- Josh Comeau on springs: https://www.joshwcomeau.com/animation/a-friendly-introduction-to-spring-physics/

**Attention and restraint**
- Abrams & Christ 2003, *Psychological Science*: https://pubmed.ncbi.nlm.nih.gov/12930472/
- Franconeri & Simons 2003: https://visualcognition.psych.northwestern.edu/publications/FranconeriSimons_Motion.pdf
- Jonasson & Purho 2012, "Juice it or lose it": https://gdcvault.com/play/1016487/Juice-It-or-Lose
- Kelly 2014, "Don't juice it or lose it": https://gdcvault.com/play/1020861/Don-t-Juice-It-or
- Kao 2020 (both no juice and extreme juice hurt): https://www.x-mol.com/paper/1307980428882448384
- Juul & Begy (juicier rated higher but played worse): https://um.edu.mt/library/oar/handle/123456789/23661
- Pasqualotti & Baccino 2014 (ads near text slow reading): https://www.frontiersin.org/articles/10.3389/fpsyg.2014.00211/full

**Strokes and handwriting**
- Flash & Hogan 1985 (minimum jerk): https://pmc.ncbi.nlm.nih.gov/articles/PMC6565116
- Lacquaniti, Terzuolo & Viviani 1983 (two-thirds power law): https://www.ece.uvic.ca/~bctill/papers/mocap/Lacquaniti_etal_1983.pdf
- SVG line animation: https://css-tricks.com/svg-line-animation-works/

**FLIP and rendering**
- FLIP (Lewis 2015): https://aerotwist.com/blog/flip-your-animations/
- View Transitions support: https://caniuse.com/view-transitions
- `requestAnimationFrame` (MDN): https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame
- Compositor-only properties and layer count: https://web.dev/articles/stick-to-compositor-only-properties-and-manage-layer-count
- LCD text requires an opaque layer: https://chromium.googlesource.com/chromium/src/+/refs/tags/59.0.3038.2/cc/playback/compositing_display_item.cc
- WebKit bug 99083: https://bugs.webkit.org/show_bug.cgi?id=99083
- WCAG 2.3.3: https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
- `prefers-reduced-motion` (MDN): https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion

**Arithmetic.** Spring constants are derived with m = 1, k = (2π/T)², c = 2ζ√k. The bezier fit to minimum jerk was computed in this session.
