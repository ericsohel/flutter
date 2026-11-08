# Trial 1 audit: Longest substring without repeating characters

Viewport 1280x800 (emulated), `?live`. Eric's seat throughout.

## 1. Clicked "Your own problem" while the Two Sum demo was typing

- The board cleared and the title changed to "Flutter · your problem", but the Pen still held the demo's half-typed line "What exactly am I being as…" (the demo had been typing "What exactly am I being asked for" into the Pen). The placeholder "What do you want to understand or solve?" was hidden behind it. Nothing told me the Pen was dirty.
- UI in the way: `bNew` calls `clearAll()` which never resets `pen.value`.

## 2. Typed the problem and pressed Enter

Typed: `given a string find the length of the longest substring with no repeating chars`.
- My click landed inside the leftover text, so the problem card became: **"What exactly am I being asgiven a string find the length of the longest substring with no repeating charsked for"**. The Scribe is not run on the problem, so the garble stays as the board's anchor, and every later prompt to every agent carries it (calls.jsonl 16:56:57: `#P problem: What exactly am I being asgiven a string …charsked for`).
- Flutter (6.6 s) still answered sensibly: "Good. Before any method: what counts as a substring here? Try one string and its answer." Good Pólya opener, short, doesn't give anything away. But "Good." is odd praise for a garbled problem.
- I can't see a way to edit the problem card; to fix it I have to start over.
- Want: "Your own problem" empties the Pen; and the problem line should be tidied by the Scribe (or be editable) like other lines.

## 3. Clicked "Your own problem" again, retyped the problem, Enter

- Clean this time. Problem card: "given a string find the length of the longest substring with no repeating chars" (kept lowercase, untidied: the Scribe never sees the problem line).
- Flutter (4.6 s): "Good. What exactly must the answer return, and what does 'substring' mean here?" Right first rung (the unknown and the data). Clear what to read.

## 4. `substring = contiguous right? not subsequence?`

- Scribe (8.2 s): "Substring = contiguous, right? Not subsequence?" Kept my meaning. Placer put it on #P as a question. Correct.
- Flutter (7.2 s): WARMER "Sharp. You've pinned the object. Now, what's a small string you could check by hand?" Useful push to examples. But he never actually answers my definitional question (yes, contiguous). A definition is not the solution; a coach should just say "yes, contiguous" here. The "warmer" tag sort of implies yes, which is a riddle where a fact was wanted.
- Pen chip "on “substring = contiguous righ…”" shows my raw text, not the tidied card text: two spellings of the same question on screen.

## 5. `abcabcbb -> abc so 3. bbbbb -> 1. pwwkew -> wke = 3 (pwke isnt allowed bc not contiguous)`

- Scribe (10.9 s): "abcabcbb → abc, so 3. bbbbb → 1. pwwkew → wke $= 3$ (pwke isn't allowed because it's not contiguous)." Kept meaning, but three examples became one run-on paragraph; "so 3. bbbbb → 1." reads like broken prose. Separate lines (or three example cards) would be far easier to see.
- Placer: on #u1 (my contiguity question). Fine: the examples do answer it. Camera panned so the problem card is cut off at the left edge ("hars").
- Flutter (8.1 s): WARMER "All three hand-checked, and you caught why pwke fails." plus a suggested close on #u1: "close as: Substring means contiguous; pwke is excluded because it skips a letter." Useful and well timed.
- **Picture (Visualizer, 17.7 s)**: caption "A window slides over pwwkew and covers the contiguous run wke of length 3, while the gap-skipping pwke is rejected." I never said anything about a window, let alone a sliding one. *Sliding window is the whole solution.* The picture just handed it to me under my own example card, labelled "THE IDEA, AS IT STANDS". This is the single worst thing so far for "discover it yourself".
- Picture readability: the "pwwkew" label overlaps the first cell; the arc label "p to k skips so not contiguous" overlaps itself; the butterfly sits on top of the "THE IDEA, AS IT STANDS" label. The 6 cells with a box around "wke" are correct.

## 6. Clicked the suggested close "close as: Substring means contiguous; …"

- #u1 folded into the claim "Substring means contiguous; pwke is excluded because it skips a letter." with "claim · 1 ideas folded" (grammar: "1 ideas"). The fold is right and the claim reads well.
- **Wrong turn by the app, not by me**: closing my *first, definitional* question fired `allclosed` → `setPhase('back')` and Flutter (7.3 s) said "Look back: where else would a contiguous window with a no-repeat rule matter?" I haven't solved anything yet. The session thinks it's over after one clarification. And this is the second time the word "window" is put in front of me (I never wrote it). Prompt evidence (calls.jsonl 16:59:15): `Event: Every question is closed. Help them look back: what was the key idea, and where else does it work?`
- Board now has no open question and nothing tells me what to do next; the Pen chip says "on the problem".

## 7. (tool miss, not counted) I clicked the Pen by coordinate and missed; my line went nowhere. Re-sent via the Pen.

## 7. `ok but how do i actually find the longest one fast?`

- Scribe (≈8 s): "Ok, but how do I actually find the longest one fast?" Good. Placer: question on #P. Right.
- Layout: the new question went to the LEFT of the problem; the closed claim got pushed to the right edge and now sits under Flutter's margin (only its "!" and dot are visible at the margin's edge). The problem card itself moved to the middle. I lost sight of my one claim.
- Flutter: tag "WARMER" then text "Warmer: that's the right question. What would checking every substring cost?" — says warmer twice. The rung itself is perfect (cost of brute force).
- Phase is still `back` (recording phases: gathering, gathering, exploring, back). Flutter's prompt now tells him it's look-back time while I'm just starting the real question.

## 8. `every pair i,j and check s[i..j] for dupes w a set -> n^2 substrings times n to check = O(n^3)`

- Scribe: "Every pair $i,j$, check $s[i..j]$ for dupes with a set → $n^2$ substrings times $n$ to check $= O(n^3)$". Meaning kept, maths nicely set.
- Kind: **example**. It's my brute-force attempt/cost analysis, not an example. The ◇ EXAMPLE label is wrong.
- Placer: on #u3, right.
- Flutter: WARMER "Exact: $O(n^3)$ is what checking everything costs. Which of those checks repeat work?" Excellent rung: points at redundancy without naming the window. Exactly what Pólya would ask.
- Layout: now the problem card is cut off at the right edge behind the Flutter margin ("THE PROB… given a s… longest s…"). The camera follows the newest card but the board keeps sliding under the margin.

## 9. Wrong turn: `what if i sort the string first, then repeats are next to each other and easy to spot`

- Scribe: "What if I sort the string first? Then repeats are next to each other and easy to spot." Kept. Kind: conjecture (right). Placer: #u3 (right).
- Flutter: COLDER "Colder: after sorting, which letters still sit next to each other?" Again the tag and the text both say colder. The question is a good nudge: it makes me notice sorting destroys adjacency, without saying so.
- Picture under my brute-force card arrived (≈18 s after the line): i/j arc over "abcabcbb", "s[i..j] checked for dupes with a set / every pair i,j → n² substrings each checked in n → O(n³)". Accurate. Caption: "Their brute-force idea on abcabcbb: one window s[i..j] is highlighted, and every pair i,j makes another window to scan." — "Their" (the Visualizer talking about me in the third person on my own board), and "window" yet again.
- Layout: problem card now clipped behind the Flutter margin on the right (only "THE PROBLE… given a strin… longest subs…").

## 10. `oh wait sorting wrecks the order, abcabcbb -> aabbbbcc, the substrings arent the same anymore. scrap that`

- Scribe: kept, "$abcabcbb \to aabbbbcc$" (sort is correct). Kind: counter. Placer: #u3; a link curve runs to the sorting conjecture. Good structure.
- **Red misuse**: my *counter* (the correct observation) is drawn in red, while the wrong idea it kills (the sort conjecture) stays plain white and unstruck. "Red only means wrong" — here red sits on the right idea. Reading the board, it looks like I'm the one who's wrong.
- Sorting picture (under the conjecture): "pwwkew" → "ekpwww" with crossing arrows; correct and readable; caption "Sorting pwwkew groups the three w's into one run, but the letters leave their original order." Good — it shows why sorting fails, and the conjecture card's picture appeared only after I'd already said so, so it doesn't spoil.
- Flutter: WARMER "Good catch. Which part of the window must survive any rearrangement?" Muddled question (I'm abandoning rearrangement, why ask what survives it?) and a third unprompted "window".
- Shape agent: #u3 now tagged "split".

## 11. Clicked HINT

- Flutter (≈8 s): "Try $abba$ by hand. When the second $b$ arrives, what can you keep?" The best note so far: a tiny case aimed exactly at the repeated-char moment, asks what to *keep* without saying "move the left end". Clear what to read.
- In the board-text read (innerText) the KaTeX renders as one letter per line ("𝑎\n𝑏\n𝑏\n𝑎"); visually it is fine.

## 12. `abba: a, ab, then 2nd b comes -> ab has a b already so i have to drop the first a and b, keep just b. then a -> ba. longest = 2`

- Scribe (11.4 s): kept, capitalised "Abba" (it's a string, not a word: should stay `abba`). Scribe said kind **attempt**; the page refuses Scribe kind changes to "attempt" (line 760), so the card stays "EXAMPLE". Fine here.
- Placer: #u3. Right.
- Flutter (8 s): only an `insight` move → a "!" next to my card, margin says "listening · He speaks when there is something worth saying." The "!" is the right signal (this is the key moment) and silence is OK — but nothing on screen says what "!" means unless I open Key.
- Shape agent (8.7 s): split, order u4,u6,u7,u5, against u5; why: "Sorting refuted; brute force and window example stand." — the agents keep calling my stuff a "window".
- Picture (Visualizer, 19 s): three rows a b b a: [a b] highlighted "ab" → "2nd b" → [b] → "+a" → [b a] "ba = 2". Correct, readable, and shows exactly what I described, not more. Good one.

## 13. Clicked "Pictures" (top bar)

- Board turns into pictures; button becomes "Words". The three pictures (sort, brute force, abba) side by side read nicely as a story.
- But text-only cards collapse to a label: my counter becomes just "× COUNTER tidied" with no content (no picture, no text), so the reason sorting fails vanishes. The claim card on the right is under the margin. Pictures are small at 1280×800 (cell letters ≈6 px tall in screenshot).
- The problem card is still clipped by the Flutter margin.

## 14. Clicked "Words", then `so when a char repeats i dont restart from scratch, i just move the start to right after the old copy of that char. keep a left and right end`

- Scribe: kept, split into tidy sentences. Kind: conjecture. Placer: #u3. Right. The "!" insight mark landed on it — this is my key idea and the board marks it.
- Flutter (13 s): WARMER "Warmer. Run it on abba's final a. Where is the old copy versus your left end?" Superb: aims straight at the stale-index trap (left must never move back) without saying it.
- Picture under the abba card (22 s) now shows "old b / new b", "ab dropped", "ba = 2". Correct. Caption: "On the second b, the window's start jumps past the old b…". Window again, but by now I had said "start" and "left/right end" myself, so it's less of a leak here.
- Layout: new card went far left, half-overlapping the abba picture area; the problem card on the right is now mostly under the Flutter margin ("given a string f… longest substri…" with the note text overlapping its right half). The board is getting crowded on the left while the right is hidden.

## 15. `draw abba with left and right pointers, last seen index of each char`

- **Wrong picture**: the diagram reads "s = bba", cells b b a, indices 0 1 2, "last[b] = 1, last[a] = 2", caption "window ba: L=1, R=2, length 2". My string is abba. Cause, from the log: the diagram prompt says `Draw: "bba with left and right pointers, …"`. The page's `drawDiagram` strips an optional article with `/^(draw|sketch|diagram|picture)\s*(me|a|an|the)?\s*/i`, which eats the leading "a" of "abba". Any string starting with a/an/the/me ("aab", "anagram", "these") gets mangled.
- Flutter (7 s): WARMER "Good picture. Where does the old b sit against your left end?" He praises a picture of the wrong string. He also repeats his previous rung (old copy vs left end) with b instead of a — and for b the answer is trivial; the interesting case was the final a.
- Card text: "Draw abba with left and right pointers, last seen index of each char" (kept, fine). Kind diagram, on #u3. Fine.
- Shape agent why: "Sorting idea refuted; sliding-window idea survives." — the label "sliding window" is all over the agents' reasoning; it hasn't reached the board text this time, but it has reached captions and Flutter's notes before.

## 16. `hmm thats bba not abba?? anyway on abba's final a: old a is at 0 but left is already at 2 (after the b jump). so left shouldnt go back to 1. left = max(left, last[a]+1)`

- Scribe (15.5 s): kept meaning; set the formula nicely, but wrote the bare numbers as `$0$`, `$2$`, `$1$`, and `rich()` deliberately refuses to render all-digit maths (currency guard, line 202), so the card shows literal "$0$", "$2$", "$1$." with dollar signs. Scribe + renderer disagree.
- Placer: #u3 with a "uses" link to my left/right conjecture (#u8). Right.
- Flutter (9.3 s): `insight` "!" + suggested close on #u3: "close as: Slide a window: move left to max(left, last[c]+1) on repeats." He ignores my complaint that his drawing is wrong. The suggested claim puts "Slide a window" in my mouth again.
- Picture (19.6 s): a b b a with left/right arrows, "last[a]=0", "left = max(2, 0+1) = 2", "window = s[2..3] = ba"; caption "On the final a of abba, the old a at index 0 would pull left back to 1, so the max keeps left at 2." Correct and genuinely clarifying — this one is the best picture of the session.
- Flutter margin went to "listening" (no note) — after the hardest insight a short "yes, that's the trap" would have been welcome; the "!" is the only acknowledgement.

## 17. Wrote code with an off-by-one (`best = max(best, right - left)`), ⌘+Enter

- Flutter (11.6 s) switched phase to building and red-penned the exact line: RED PEN "Run longest('ab'). It returns 1. How many characters are in 'ab'?" Perfect: a failing test, not the fix. Squiggle sits on `best = max(best, right - left)`.
- **The code card was placed under the Pen at the bottom of the screen** (card top at y=750 of 800); I could not see my code or the red squiggle without dragging the board. Dragging the board also selects code text (blue highlight).
- Margin reference reads "about “attempt”" — code cards are referred to by their kind, not their first line.

## 18. Clicked "▶ run" on the buggy code

- Output "2 1" (correct for the buggy code). Flutter (9.1 s): COLDER "Your left jumps hold up. Check how you measure the window's size." — a second red pen move with the same test was dropped; the note is fine but says "window" again.
- After the run, the camera snapped back and the code card went under the Pen again. My manual pan was thrown away.

## 19. Wrote the fixed code (`right - left + 1`, five test calls), ⌘+Enter

- The old attempt was struck out and marked "against" by the Shape agent. Good.
- **Flutter hallucinated a run**: before I pressed run he said WARMER "Every case you ran comes out right, including the tricky pwwkew." (calls.jsonl 17:07:39, event "The learner just wrote #u12 (attempt)"). I hadn't run anything; the card showed only "▶ run". He also set phase `back` and suggested close "Slide a window; jump left past the last copy; track the max width."
- New code card placed bottom-left, off-screen (run button centre at x=-132); the problem card moved up into the top bar, overlapping "Key / Light" and the FLUTTER heading.

## 20. Panned, clicked "▶ run" on the fixed code

- Output "3 2 1 3 0". All correct. Flutter: WARMER "All five cases pass, empty string included. The jump-left idea carried the run." Accurate this time; nice that he credits my words ("jump-left").
- Camera snapped back again; card hidden.

## 21. `claim: keep left/right ends + last index of each char. on a repeat jump left to max(left, last[c]+1), never back. best = max(best, right-left+1). one pass O(n)`

- #u3 closed: "claim · 9 ideas folded"; the board collapses to problem + two claims, very calm, and I can read my whole result. This is the payoff, and it works.
- The claim is not run through the Scribe: it stays lowercase with "O(n)" as plain text, while every other line is tidied. My best line is the scruffiest on the board.
- Flutter (look back): "Where else could a window that only jumps forward, never back, help?" Right phase now, good question.
- Overall: I reached the full O(n) solution in my own words. The coaching notes were mostly excellent (cost of brute force → what repeats → tiny case abba → stale index on final a → failing test 'ab'). What got in the way: the agents named the solution ("window slides") before I found it, the session jumped to "look back" after my first clarifying question, the draw command drew the wrong string, Flutter claimed a run that never happened, and the camera kept hiding my code under the Pen.
