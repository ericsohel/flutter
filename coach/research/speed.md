# Speed and efficiency: the coach's mind and the board

Research session `res-speed`, 2026-11-06. Code read: `final-src/coach.js`, `final-src/engine.js`, the built `content/coach.html`, and the `sample` type definitions (`artifact-capabilities/0.2.96/sample.d.ts`). Measurements came from headless Chrome over CDP, using the throwaway harness in `coach/research/speed-proto/` (`bench.mjs` plus three copies of `coach.html`). No other file was edited.

## Verdict

**The mind is slow because of tier choice, waiting for the whole reply, and calls that get cancelled. Prompt size is not the cause.**
- A direct `?` question goes to the `default` tier and waits for the whole JSON. The docs give 5–60 s before the first token on that tier, up to two minutes for a long structured prompt.
- Ordinary moments go to `quick`, which takes 1–2 s. But every keystroke after Enter aborts the call, and people usually start the next line within a second or two. So many calls are paid for and then thrown away, and in flow he almost never acts.
- The prompt is small today: about 800 tokens of fixed persona and action list, plus about 25 tokens per block. But nothing caps it, so it grows with the session.

**The fix has four parts:**
1. A local gate decides whether to call at all.
2. A one-time "problem card" is written by the strong tier in the background when the problem is posed.
3. Every moment runs on `quick`, which reads that card.
4. The reply streams as one action per line. The butterfly moves on the first finished line, and a first line of `rest` ends the call at once.

Escalate to `default` only when the quick model asks for it. That makes the common case 1–2 s instead of 5–60 s and cuts the number of calls by about half or more. Quality holds because the card carries the strong model's understanding of the problem.

**The page is fast enough to use but wasteful at rest.**
- The butterfly's `setTimeout(loop,16)` runs forever and moves him with `left`/`top`. That forces about 60 layouts and style recalcs per second even when nothing moves: 55–60 ms of main-thread work per second at normal CPU, 135 ms/s at 4× CPU throttle. With the loop stopped, the rest of the page idles at 3–5 ms/s.
- Commits, marks, quote lookups and KaTeX are all cheap (under 1 ms each at 1×).
- The fix is a `requestAnimationFrame` loop that sleeps when he is settled, and moving him with `transform`.

## What I measured

Setup: headless Chrome, 1440×900 at 2× scale, `#mock` mind, 30 committed blocks and 12 marks. Columns are main-thread time per second of wall clock; L/s is layouts per second.

| Situation | Original, 1× | Original, 4× CPU | Butterfly loop stopped, 1× | Stopped, 4× |
|---|---|---|---|---|
| Idle, empty board | 55 ms/s, 60 L/s | 36 ms/s | 0.8 ms/s, 0 L/s | 0.7 ms/s |
| Idle, full board | 58 ms/s, 67 L/s | **135 ms/s** | **5 ms/s, 0 L/s** | 3 ms/s |
| Typing a line | 59 ms/s | 90 ms/s | 6 ms/s | 20 ms/s |
| Typing in a code block | 61 ms/s, **181 L/s** | 126 ms/s | 30 ms/s, 130 L/s | 59 ms/s |

Other numbers:

| Measure | 1× CPU | 4× CPU |
|---|---|---|
| `commit()` of an ~85-character block (median / max) | 0.4 / 9–18 ms | 1.3 / 30 ms |
| `relayout()` with 12 marks and 30 blocks | 0.9 ms | 3 ms |
| KaTeX `renderToString`, first call / warm | 2.3 / 0.1 ms | — |
| Quote lookup `rr2()` | 0.03 ms | — |
| DOM after 30 blocks | 3,906 nodes, 2,780 one-character spans | — |
| First contentful paint | 300 ms warm, 1.17 s cold (fonts and KaTeX from CDN) | 460–570 ms |
| Mock ask to first chalk character | 1,030 ms: 700 ms is the mock's own wait, the rest is flight plus a 300 ms pause | — |
| `coach.html` size | 136 KB, plus `katex.min.js` 70 KB, KaTeX CSS 23 KB, and fonts (Google Fonts and KaTeX), all from CDN | — |

Rows labelled "stopped" are a lower bound: the loop is killed 3 s after load, so the butterfly is frozen. A `requestAnimationFrame` copy (`coach-raf.html`) cost the same as the original in headless Chrome, because both run at 60 Hz there.

**Two things to read carefully:**
- The idle cost comes from the loop's per-frame writes: `style.left`/`top`, eight wing path `d` attributes, the body, the antennae, the trail, and a glow `filter` string that changes as it "breathes".
- The code-block row has 181 L/s because every keystroke calls `fit()`, which calls `relayout()`, which rebuilds every mark.

**What I did not measure:**
- GPU raster and paint. CDP Performance metrics leave those out, so the cost of the per-frame changing `filter` on the butterfly and of the `mask-image` grain on every `.chalk` element is only inferred.
- Real `sample` latency. Calls need a claude.ai viewer and a consent click, so latency figures below come from the type definitions, not from a stopwatch.

## How the mind calls Claude today (coach.js:156–175)

- **Triggers.**
  - `maybeThink` fires on every second commit, after 25 s without a call, or on a line ending in `?`.
  - After each commit an 18 s "stuck" timer also fires.
  - A line starting with `?` calls `think` directly.
- **Tier.** `quick` for "wrote" and "stuck" moments; `default` for "ask" and "run_failed". `cache:false`. Uses `sample.json`, so it waits for the whole reply.
- **Cancellation.** `onTyping` aborts any call that is not an ask, on every keystroke. Per the docs, an abort after Claude has begun has already spent usage.
- **Prompt.** Persona and action list (fixed, ~3.2 k characters), then the board in full, then notes, holds, weighs, memory, and a seconds-since-last-note number. The board has no cap.
- **Acting.** He waits up to 20 s for a 1.8 s pause in typing, then plays up to 3 actions in order.

Two facts change the design:
1. **The board is append-only** (see `chalkboard.md` in the notes folder). An answer about `b3` is still true after the person writes `b4`, so cancelling on keystrokes throws away answers that are still valid.
2. **`sample.json` cannot stream actions one at a time.** It accepts one JSON value. Several values in a row reject with `invalid_json`. Streaming actions needs plain `sample()` with `onText` and a line parser, which is the JSON-lines pattern the type definitions show.

## The `sample` facts that matter for speed (from `sample.d.ts`)

- **Tiers.**
  - `quick`: no thinking first; text starts almost at once; 1–2 s for a short prompt; about 1 s per tool round.
  - `default` and `complex`: think silently; 5–60 s to first text, up to 2 min for long structured prompts; a three-round tool call takes 30–90 s.
  - `effort` (`low`, `medium`, `high`) applies where a tier runs with thinking. `fast` is `"auto"` by default; pass `false` for prefetch or background work.
- **Streaming.** `onText({text, delta})` fires a few times a second. It never fires while Claude is thinking, waiting in the queue, or waiting on the consent dialog. It works with `sample.json` too, but then you get raw text and the final parse is all-or-nothing.
- **Cancellation.** One `AbortController` per call. Aborting in the same synchronous block sends nothing and costs nothing. Aborting while the call is queued or the consent dialog is up spends nothing. Aborting mid-answer tells Claude to stop, so the viewer stops paying for the rest.
- **Cache.** This is answer replay, not prompt-prefix caching. It is on by default for 5 minutes and is keyed on the exact `input`, tier, model, effort and images. An identical call while the first is still running shares its stream. Only successes are stored, and calls with `tools` never are. The page cannot set Anthropic `cache_control` and is not told whether the platform caches prefixes, so a stable prefix is good hygiene but not a promised speed-up.
- **Concurrency and rate.** "A couple of calls run at once, a few more wait their turn, and a flood rejects `rate_limited`." The docs say to call on an explicit action or once at load, never from a loop or timer, and never to retry from code.
- **Consent.** The first call in a view opens a dialog, and the call waits while it is open. A decline rejects `not_granted` for the rest of the view.
- **Cost.** Every call spends the viewer's own Claude usage, at the rate of the tier that answers.
- **Tools.** Each round is a separate paid request that re-reads everything so far. The coach's actions are output, not page reads, so tools add rounds and buy nothing here.

## Published latency practice, applied

- **Fewer tokens, especially output tokens, and a faster model for time-sensitive work** ([Anthropic: reducing latency](https://docs.anthropic.com/en/docs/test-and-evaluate/strengthen-guardrails/reduce-latency)). Output dominates on `quick`: ask for at most 3 actions and at most 25 words of note text.
- **Stream, and design for time to first token** ([Anthropic streaming docs](https://docs.anthropic.com/en/docs/build-with-claude/streaming)). Act on the first complete action. A partial-JSON parser cannot tell a finished object from a truncated one ([streaming-json-parser](https://pypi.org/project/streaming-json-parser/)), so act only on lines that are complete and parse strictly.
- **Fixed content first, changing content last** ([Anthropic prompt caching](https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching); [webreference summary](https://webreference.com/ai/building/prompt-caching/)). Keep persona, actions, the problem card and memory as an unchanging prefix, with the board tail and the moment at the end.
- **A small model as a router, a strong model only when needed** ([RouteLLM, ICLR 2025](https://arxiv.org/abs/2406.18665): over 2× cost saving with little quality loss; [FrugalGPT](https://arxiv.org/abs/2305.05176) for cascades). For Flutter the router has two layers: a free local gate, then `quick`, which may hand off to `default`.
- **Response-time limits** ([Nielsen, three limits](https://www.nngroup.com/articles/response-times-3-important-limits/)): about 0.1 s feels instant, about 1 s keeps the flow of thought, and about 10 s is the limit of attention. The butterfly turning toward a question at once (which `think` already does for asks) covers the 0.1 s limit. Quick-first keeps the words near 1–2 s.
- **Animation** ([web.dev animations guide](https://web.dev/articles/animations-guide), [rendering performance](https://web.dev/articles/rendering-performance), [MDN requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame), [Chrome timer throttling](https://developer.chrome.com/blog/timer-throttling-in-chrome-88), [Long Animation Frames API](https://developer.chrome.com/docs/web-platform/long-animation-frames)). Animate `transform` and `opacity` only. Use `requestAnimationFrame`, which pauses in hidden tabs and lines up with the display's frames. Do no work when nothing moves.

## Ranked recommendations

| # | Change | Expected gain | Effort |
|---|---|---|---|
| 1 | **Stream actions as JSON lines and act on the first finished line.** Switch from `sample.json` to `sample(..., {onText})` with a line parser. If line 1 is `rest`, abort right away so Claude stops writing and the viewer stops paying. | First visible move as soon as the first ~30 tokens arrive instead of after the whole reply. Rests cost a fraction of today's. | S |
| 2 | **Stop cancelling on keystrokes.** Answers stay valid because the board is append-only. Keep the one-pause hold (already there). Drop an answer only if the person has since asked, or if its target was retracted. Keep *one* call in flight and *one* coalesced "latest moment" waiting. | Removes most wasted, already-paid calls. He can actually speak during flow. | S |
| 3 | **Asks go to `quick` first, `default` only on handoff.** `quick` replies with either an answer, or `{"do":"look",...}` plus `{"do":"defer"}`, which starts a `default` call (effort `medium`) while he holds his gaze on the line. `run_failed` stays on `quick`: the error text is in the prompt and the job is to name the smallest failing case. | Asks drop from 5–60 s to 1–2 s in most cases. Hard asks still get depth, and he visibly attends to them while waiting. | M |
| 4 | **A local gate before any call.** Free, deterministic features; only a high enough score calls Claude (pseudocode below). Also: no call while he is flicked away unless the person asks or code fails; no call if the board hash is unchanged since the last call; at most ~4 moment calls per minute and ~40 per hour. | About 50–70% fewer calls than "every second commit + 18 s timer + 25 s clock". Stays far from `rate_limited`. | M |
| 5 | **Problem card: one background `default` call when the problem is posed.** Prompt: the problem text only. `fast:false`, `cache:{gcTime: 24 h}`. It returns a small JSON card: what the unknown is, the smallest cases, the reference answer and why, likely traps, and Pólya moves that fit. The card goes into every quick prompt and is **never shown**. | Lets `quick` act with `default` understanding (for example, spotting that 30 is wrong for two 6s in a row). The 24 h cache makes repeats of the same problem free. | M |
| 6 | **Bounded, stable prompt.** Order: persona, actions, card, memory (all fixed within a session), then the last 8 blocks in full with older blocks cut to one 60-character line each, then notes, holds and weighs, then the moment. Bucket the "seconds since last note" number into `just now`, `a minute ago` or `a while ago`. Cap the whole prompt at ~8 KB. Cut the action list in the prompt (`pencil`, `bet`, `retract` and the like) only on moments where they cannot apply, and in a fixed order so the prefix stays the same. | Quick prompts stay ~1.5–2.5 k tokens all session instead of growing with the board. A stable prefix gains whatever prefix caching the platform does, which is unknown. | S |
| 7 | **Butterfly loop: `requestAnimationFrame`, and sleep when settled.** Sleep when there is no flight plan, no beam, wing and glow values have converged, and no flutter is pending. Wake on `plan()`, `beam()`, any class change, and a timer for the next idle flutter. While the person types (he is "still"), run at most at 10 Hz or not at all. | Idle main-thread work drops from 55–60 ms/s (135 at 4×) to about 3–5 ms/s. Battery and fan relief on laptops; smoother on 120 Hz screens; automatic pause in hidden tabs. | M |
| 8 | **Move him with `transform: translate3d`** instead of `left`/`top`, with `will-change: transform` on `#nubCoach` only. `sync()` must read the position from state, not from `style.left`. Replace the glow's per-frame `filter` string with `opacity` on a pre-blurred glow layer. | Removes the ~60 layouts per second while he flies or breathes, and the per-frame filter repaint (inferred, not measured). | S–M |
| 9 | **Relayout marks only when geometry changed.** One `ResizeObserver` on `#board` plus a rAF batch, instead of a full rebuild on every code keystroke via `fit()`. | Code typing drops from 181 to about 60 layouts per second. Cost stays flat as marks pile up (today about 3 ms at 4× per keystroke with 12 marks, growing with each mark). | S |
| 10 | **Startup.** Load KaTeX with `defer` or on the first `$`. Create the input row at once instead of after `document.fonts.ready` (keep `display=swap`). Do not inline KaTeX fonts as data URIs (about 250–300 KB of woff2); keep the jsdelivr CSS, which the CSP allows. | Cold first paint and first typeable moment drop from about 1.2 s toward about 0.3–0.5 s. | S |
| 11 | **The person's committed blocks become one text node** (they appear at once anyway, `addChars` then `.on`). Keep per-character spans only for the coach's own written notes while they animate, then collapse them. Put the chalk grain on one overlay instead of a `mask-image` on every `.chalk`. | DOM about 3–4× smaller (2,780 spans after 30 blocks today). Less paint from per-element masks. | S |
| 12 | **Consent at a natural moment.** The first Claude call (and so the consent dialog) is the problem card, fired when the first problem block is committed. The dialog then appears at the start instead of in the middle of a thought, and every later moment call runs immediately. | Avoids a stall of several seconds on the first real coaching moment. | S |

Not recommended:
- **`tools`.** Extra paid rounds and slower calls; all the state already fits in the prompt.
- **Racing `quick` and `default` in parallel on every ask.** Doubles the viewer's cost for a speed gain that recommendation 3 gets almost for free.
- **Sending uncommitted text.** The line being typed is the person's pencil; watching it would also cost a call per pause.
- **A page-side timeout.** The docs say not to build one: the platform already ends over-long calls, and a page timer would also count time spent reading the consent dialog.

## The call strategy, as pseudocode

```js
// ---------- state ----------
const S = { inflight: null, queued: null, lastHash: '', calls: [],           // timestamps of moment calls
            card: null, cardP: null, away: false, lastNoteAt: 0, lastKey: 0 };
const RATE = { perMin: 4, perHour: 40 };

// ---------- 0. once, when the problem is posed (first committed block) ----------
function onFirstBlock(text) {                       // also the first call, so consent appears here
  S.cardP = sample.json(CARD_PROMPT(text), { modelTier: 'default', effort: 'medium',
                                            fast: false, cache: { gcTime: 864e5 } })
    .then(c => S.card = sanitizeCard(c))            // {unknown, smallest:[...], answer, why, traps:[...], moves:[...]}
    .catch(e => handleError(e));                    // a missing card only makes quick less informed
}

// ---------- 1. the local gate (free, deterministic) ----------
function gate(trig) {
  if (trig.kind === 'ask') return 'call';                       // a direct question always goes through
  if (trig.kind === 'run_failed') return 'call';
  if (S.away) return 'skip';
  if (!underRate()) return 'skip';
  const h = hash(boardTail());  if (h === S.lastHash) return 'skip';   // nothing new since last call
  const sinceNote = now() - S.lastNoteAt;
  let score = 0;
  const b = trig.block?.text || '';
  if (/\?\s*$/.test(b)) score += 3;                              // a question to themself
  if (/\b(hmm|not sure|maybe|stuck|wait|idk)\b/i.test(b)) score += 2;  // hesitation words
  if (circling(b)) score += 2;                                   // high token overlap with an earlier block
  if (S.card && contradictsCard(b, S.card)) score += 3;          // a number or claim that matches a known trap
  if (S.card && looksDone(b, S.card)) score += 3;                // an answer-shaped line: time for look back
  if (trig.kind === 'stuck') score += 2;                         // quiet ≥ 25 s after a commit (one timer, not one per commit)
  if (trig.kind === 'ran') score += 1;
  score += Math.min(2, commitsSinceCall() - 1);                  // a little pressure as new work piles up
  if (sinceNote < 40e3) score -= 3;                              // he spoke recently: strongly prefer silence
  return score >= 3 ? 'call' : 'skip';
}

// ---------- 2. one in flight, one coalesced waiting ----------
function onMoment(trig) {
  if (gate(trig) !== 'call') return;
  if (S.inflight) {
    if (trig.kind === 'ask' && S.inflight.kind !== 'ask') S.inflight.ctl.abort();  // a question outranks a musing
    else { S.queued = trig; return; }                            // keep only the latest; no flood
  }
  run(trig);
}

// ---------- 3. quick, streamed, action-by-action ----------
async function run(trig) {
  const ctl = new AbortController(), me = { ctl, kind: trig.kind };
  S.inflight = me; S.calls.push(now()); S.lastHash = hash(boardTail());
  if (trig.kind === 'ask') turnToward(trig.block);               // attention within 0.1 s, before any token
  if (S.cardP && !S.card && trig.kind !== 'ask') await Promise.race([S.cardP, sleep(1500)]);
  const acts = [];  let buf = '', first = true;
  const onText = ({ delta }) => {
    const lines = (buf + delta).split('\n');  buf = lines.pop();
    for (const ln of lines) {
      const a = strictParse(ln);  if (!a) continue;
      if (first && a.do === 'rest') { ctl.abort(); return; }      // silence: stop paying at once
      first = false;
      if (a.do === 'defer') { escalate(trig, acts); continue; }  // hand off to the strong tier
      acts.push(a);  playWhenPaused(a, trig);                    // the butterfly starts on line 1
    }
  };
  try {
    await sample(PROMPT(trig, S.card), { modelTier: 'quick', signal: ctl.signal, onText, cache: false });
    const tail = strictParse(buf); if (tail) { acts.push(tail); playWhenPaused(tail, trig); }
  } catch (e) { if (e.code !== 'cancelled') handleError(e); }    // never retry from code
  finally { if (S.inflight === me) S.inflight = null;
            if (S.queued) { const q = S.queued; S.queued = null; onMoment(q); } }
}

// ---------- 4. escalation (asks only, in practice) ----------
async function escalate(trig, soFar) {
  holdGaze(trig.block);                                          // the 'think' glow; no words
  const ctl = new AbortController(); S.inflight = { ctl, kind: 'ask' };
  // same JSON-lines streaming as run(), on the strong tier
  await streamActions(PROMPT(trig, S.card, { already: soFar }), { modelTier: 'default', effort: 'medium',
                                                                   signal: ctl.signal, cache: false });
}

// ---------- 5. acting: never over the person's typing, never cancelled by it ----------
async function playWhenPaused(a, trig) {
  if (trig.kind !== 'ask') await pauseInTyping(1800, /*give up after*/ 30e3);
  if (stale(a)) return;                    // its target was retracted, or the person has since asked something
  await act(a, trig);                      // actions play in order through a small serial queue
}

// ---------- errors ----------
function handleError(e) {
  if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled'].includes(e.code)) hideMind();
  else if (e.code === 'rate_limited') S.backoffUntil = now() + 120e3;   // let the viewer, not a loop, try later
  // everything else: log to "his thinking" (B), stay silent
}
```

The prompt's output contract, which replaces today's `{"actions":[...]}`:

```
Reply with JSON lines only: one action object per line, at most 3 lines, no other text.
If nothing is worth doing, reply with exactly one line: {"do":"rest"}
Put the most important action first. A note's text is at most 25 words.
If this needs careful reasoning you cannot do in a moment, reply {"do":"look",...} then {"do":"defer"}.
```

## Cost to the viewer, for a 30-minute session (rough)

- **Today.** About 1 moment call per minute plus "stuck" timers: roughly 40–60 calls. Most are `quick` with ~1.5–4 k input tokens and a growing board. Every `?` costs a `default` call that thinks. Many quick calls are aborted after they have begun, and those are still paid for.
- **Proposed.**
  - 1 `default` problem-card call per problem; repeats of the same problem are free for 24 h.
  - About 10–25 gated `quick` calls of ~1.5–2.5 k input tokens each. Rests end after one line.
  - `default` only on deferred asks.
  - Roughly half the calls, much less output, and far fewer heavy-tier calls.

## Picks for the master demo

1. **Streamed JSON-lines actions**, with an early abort on `rest`. The butterfly moves on the first finished line.
2. **No cancel-on-keystroke**, plus one in flight and one coalesced waiting. Results wait for the person's pause, as now.
3. **Quick-first asks with `defer` to `default`.** He turns at once, and words follow in about 1–2 s.
4. **Problem card** in the background on the first block. It also brings the consent dialog to the start.
5. **Local gate.** Hesitation, circling, card traps, answer-shaped lines, recent-note damping, board hash, rate cap.
6. **Bounded, stable prompt.** Fixed prefix, last 8 blocks in full, older ones as one line each, bucketed times, under 8 KB.
7. **rAF butterfly loop that sleeps when settled, and transform instead of left/top.** Measured idle cost falls from ~58 to ~5 ms/s.
8. **Mark relayout only on real geometry change** (ResizeObserver plus rAF batch).
9. **Deferred or lazy KaTeX and an input that does not wait for fonts.**

## Addendum: fulfilling the person's requests fast, and Python

New brief from the user: Flutter is *"an interactive magical feeling problem solving environment with near zero unneeded friction and a coach that guides thinking."*

The person can now ask the coach to make anything on the board: move things around, draw a diagram, run a Python script, or explain a concept in writing. The person starts each request, so this fits "the person drives". Unlike the coaching moments above, a request has someone waiting, so the goal is to make the wait feel short.

### What decides the speed of a request

1. **Routing, with no call.** The verb decides the path, using local regular expressions plus the kind of block the request points at.
   - "run / execute / python" with code already on the board → no call to Claude. The board runs it.
   - "move / put / swap / group / next to" → one `quick` call that returns layout operations, then local animation.
   - "draw / diagram / graph / tree / table" → one `quick` call that returns a compact diagram description, drawn locally.
   - "explain / what is / why" → a streamed note. Use `quick` for a definition or intuition, `default` with effort `low` for a careful derivation.
   - "write a script that…" → `default` (effort `low`) streams code into a code block, then Run.

   Anything unclear goes to `quick` with every one of these output formats allowed.
2. **Output tokens, not thinking, set the time to a finished build.**
   - `quick` writes at roughly 100+ tokens per second once it starts. That rate is not stated in `sample.d.ts`; the docs only say text "starts almost at once".
   - So the format the coach writes in matters most. A diagram as raw SVG paths is about 1–2 k tokens, about 10–20 s. The same diagram as short lines (`node a "no 6 yet"`, `edge a b "6"`) is about 100–200 tokens, under 2 s. Layout and drawing happen locally in milliseconds.
   - Rule: Claude never writes geometry. It writes structure; the page draws it.
3. **Stream every build, one finished line at a time.** This is the same parser as the moment calls (`onText` → split on `\n` → strict parse → act).
   - Diagrams: each `node` line appears at once in a provisional spot and fades in with the existing `drawIn`. Each `edge` line draws when both ends exist. After the last line, one re-layout moves nodes to their final places with a short animation.
   - Layout operations: each `{"op":"move","block":"b3","after":"b5"}` animates as it arrives.
   - Explanations: the margin note writes as text arrives. The chalk writing pace (26 ms per character, about 38 characters per second) is slower than `quick` streams. Once the first token lands, the writing itself hides the remaining latency, and the hand never has to wait.
   - Code: lines stream into the code block. It runs only when the person presses Run. Auto-run would break "the person drives".
4. **Instant acknowledgement within 100 ms.** The butterfly turns to the request and shows a faint chalk placeholder where the build will go (a dotted frame for a diagram, a ghost line for a note) before any token arrives. Taking the build to the space-before-token stage is what makes the wait feel "magical".
5. **Overlap waits.** As soon as a request is routed to Python (or the person opens a ```` ```py ```` block), start the Pyodide Worker. Its download and boot then run alongside Claude writing the code. See below.

### Python: self-hosted Pyodide next to the page

**Core files** (Pyodide 314.0.7, Python 3.14.2, from npm `pyodide@314.0.7`; copies in `speed-proto/pyodide/`):

| File | Raw | Brotli (jsDelivr) | gzip -9 |
|---|---|---|---|
| `pyodide.asm.wasm` | 9.60 MB | 3.10 MB | 3.53 MB |
| `python_stdlib.zip` | 2.55 MB | (already zipped) 2.55 MB | 2.50 MB |
| `pyodide.asm.mjs` | 1.25 MB | — | 0.26 MB |
| `pyodide-lock.json` | 0.12 MB | 0.02 MB | — |
| `pyodide.mjs` | 0.02 MB | 0.006 MB | — |
| **Core total** | **13.5 MB** | **about 5.9 MB** | **about 6.3 MB** |

Each file is under the 15 MB limit per binary file in the Artifact `files` option.

Optional wheels, published only if wanted and loaded on demand with `loadPackagesFromImports`:

| Wheel | Size |
|---|---|
| numpy 2.4.6 | 2.96 MB |
| sympy 1.14.0 | 4.19 MB, plus mpmath |
| matplotlib | pulls in about 10 packages; skip it, the board draws the plots |

**Measured boot.** Local http server, headless Chrome, a blob **module Worker** doing `import(base+'pyodide.mjs')` and then `loadPyodide({indexURL: base})` (`speed-proto/py.html`, `pybench.mjs`):

| Step | Time |
|---|---|
| Boot after the bytes are local (compile and start) | 0.62–0.75 s on this Mac |
| First `sum(i*i for i in range(10**6))` | about 70 ms |
| Small script using `fractions` and `random` | about 18 ms |
| Stop runaway code (`while True`): `worker.terminate()` plus a fresh boot | about 0.65 s |

- CDP CPU throttling does not reach Workers, so I have no slow-laptop number. Expect roughly 2–3 s of boot on a slow machine.
- On a runaway loop there is no other way to stop it: Pyodide's interrupt needs a `SharedArrayBuffer`, which needs cross-origin isolation, which an artifact page almost certainly lacks.
- A run that rebooted from a brotli server measured 20 s. That was my test server compressing 9.6 MB on every request, not the browser. Ignore it.

**Download time dominates the first use and depends on the artifact host, which I could not check.** The open questions are whether the host compresses `.wasm` and `.mjs`, and what cache headers it sends.

| Connection | Compressed (about 5.9 MB) | Raw (13.5 MB) |
|---|---|---|
| 100 Mbps | about 0.5 s | about 1.1 s |
| 20 Mbps | about 2.4 s | about 5.4 s |

Then add about 0.7 s of boot. After the first use, the HTTP cache (or Cache Storage, if the artifact origin allows it) makes later boots about 0.7 s.

**Recommendation: yes, self-host the core, but lazily.**
1. Never load Python at page load. A 6–13 MB download for people who may never run Python is unneeded friction.
2. **Start the download on intent, not on Run:**
   - the first ```` ```py ```` fence;
   - a request routed to Python;
   - the person focusing a Python code block.

   Show a quiet graphite caption, "Python warming up", only if they press Run before it is ready.
3. One long-lived Worker owns the interpreter. The main thread only posts code and receives `{out, err, value}`. That keeps the butterfly and typing smooth while Python works: in the page tests above, the main thread stayed free.
4. **Runaway code:** a 3 s watchdog (as `runJS` has today), then `terminate()`, then reboot in the background. The caption says "Stopped after 3 seconds; Python restarting". A hot spare Worker would make the restart instant but doubles memory (Pyodide heap is tens of MB; not measured). Do this only if runaway loops turn out to be common.
5. **Packages on first import only.** Run `loadPackagesFromImports(code)` before each run, with the wheels published next to the page and the lock file pointing at relative URLs. numpy adds about 3 MB and about 0.5–1 s the first time.
6. **The JS runner stays** as the instant path for JavaScript.

**Risks to clear first.** Run `speed-proto/csp-probe.html` as a published artifact, with `probe.mjs` and `probe.txt` in `files`. It reports:
- whether WebAssembly may compile in the page and in a blob module Worker (it needs `'wasm-unsafe-eval'` or `'unsafe-eval'` in the artifact CSP);
- whether a blob Worker may `fetch` and `import()` the page's own published files;
- whether `crossOriginIsolated` is true;
- whether Cache Storage works.

If WebAssembly is blocked, Pyodide is impossible in any form, and the Brython path from `chalkboard.md` becomes the fallback (pure JavaScript, no wasm).

### Picks added for the master demo

10. **Request routing by verb**, plus a **structure-not-geometry output format** (diagram description lines, layout operations, JSON-lines notes), streamed and drawn line by line.
11. **Instant placeholder within 100 ms** where the build will appear, before the first token.
12. **Lazy, self-hosted Pyodide in a module Worker,** warmed on intent so boot overlaps Claude writing the code; terminate and reboot for runaway code; wheels on first import. Gated on the CSP probe.

## Sources

- `sample` capability type definitions, `artifact-capabilities/0.2.96/sample.d.ts`: tiers and timings, `onText`, `signal`, `cache`, `tools`, rate limits, consent, errors. Local file; the main source for every platform claim above.
- Anthropic, *Reducing latency*: https://docs.anthropic.com/en/docs/test-and-evaluate/strengthen-guardrails/reduce-latency
- Anthropic, *Streaming messages*: https://docs.anthropic.com/en/docs/build-with-claude/streaming
- Anthropic, *Prompt caching*: https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching (summary: https://webreference.com/ai/building/prompt-caching/)
- Ong et al., *RouteLLM: Learning to Route LLMs with Preference Data* (ICLR 2025): https://arxiv.org/abs/2406.18665
- Chen, Zaharia, Zou, *FrugalGPT*: https://arxiv.org/abs/2305.05176
- streaming-json-parser (partial JSON caveats): https://pypi.org/project/streaming-json-parser/
- Nielsen, *Response Times: The 3 Important Limits*: https://www.nngroup.com/articles/response-times-3-important-limits/
- web.dev, *Animations guide* and *Rendering performance*: https://web.dev/articles/animations-guide, https://web.dev/articles/rendering-performance
- MDN, `requestAnimationFrame`: https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame
- Chrome, *Timer throttling in Chrome 88*: https://developer.chrome.com/blog/timer-throttling-in-chrome-88
- Chrome, *Long Animation Frames API*: https://developer.chrome.com/docs/web-platform/long-animation-frames
- Opera Dev, *Better performance with requestAnimationFrame*: https://dev.opera.com/articles/better-performance-with-requestanimationframe
- Pyodide 314.0.7 on npm (file list and sizes): https://www.npmjs.com/package/pyodide, https://cdn.jsdelivr.net/npm/pyodide@314.0.7/. Wheel sizes from https://cdn.jsdelivr.net/pyodide/v314.0.7/full/
- Pyodide docs, *Using Pyodide in a web worker* and *Interrupting execution* (the interrupt needs SharedArrayBuffer): https://pyodide.org/en/stable/usage/webworker.html, https://pyodide.org/en/stable/usage/keyboard-interrupts.html

## Reproducing the measurements

```bash
cd coach/research/speed-proto
node bench.mjs "$PWD/coach-orig.html" 1     # second argument: CPU throttle factor (4 = slow laptop)
```

- `coach-raf.html`: the loop on `requestAnimationFrame`.
- `coach-noloop.html`: the loop stops 3 s after load (lower bound).

The harness launches headless Google Chrome with a temporary profile, loads the page with `#mock`, commits 30 blocks, adds 12 marks, flies, types in a line and in a code block, and reads CDP Performance metrics.
