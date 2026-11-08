# Trial 8 findings: detect a cycle in a linked list with O(1) memory

22 interactions (`audit.md`). Eric went from a visited set to the full answer in his own words: slow/fast pointers, why they must meet (the gap shrinks by exactly 1, so it can't skip 0), and where the cycle starts (k is a multiple of L, so a steps from the meeting point = a steps from the head). On the way he noticed the O(n) memory himself, tried and refuted marking nodes and counting to n, drew a 5-step trace, and wrote and ran the code (False / True). He did not get Flutter's look-back: the bridge was saturated and the reply came 465 s late.

## Is the graph liquid?

Partly, and only locally. The board *did* follow the ideas in three places:
- the memory question's chain turned into a split once marking was refuted (counter | struck idea);
- the two-pointer question grew a clean left-to-right chain (question → diagram → gap argument) and folded into a claim;
- the cycle-start question drew a dashed `uses` curve to the closed claim it builds on. That was the one cross-branch dependency shown well.

It could not show these real relations:
- "rival to": marking and counting were alternatives to the set, not built on it, yet they were linked `uses #u1`;
- "violates the constraint": nothing showed that the set breaks O(1);
- "these two distances are equal" (head→start = meeting→start), which is the core of the second proof;
- "implements": the code implements the detection claim;
- "came from the hint": the two-pointer question's real parent.

The concrete rigid example is the problem's own chain. The set attempt and its example sat in a chain under the problem. When Eric asked "is my set even allowed?" (hung from the set attempt), the question was put where the chain's next card belonged. The solver pushed the set attempt *across the problem* to the top of the board, and it stayed clipped under the top bar for the rest of the session. The question's own ideas ended up sandwiched between the problem and its example. Later the memory question's split kept the refuted marking card on the "holding" side and the counter on the "failed" side, because the cards had to swap and the solver can't pass them through each other. Then Shape's second reply turned the split into a fan. The board reshaped often, but where cards landed depended on the order of agent replies, not on meaning.

Motion from Eric's seat: calm. Nothing shook, bounced or drifted. Every move was one ease-out glide after a structural change. Two glides moved things without a meaning reason: the set attempt jumping ~260 px over the problem (interaction 5), and split → fan (interaction 9).

## Findings, ranked

1. **Layout puts cards in places that say false things (structure).**
   - A question hung from a chain card takes the next chain slot, so the card is pushed across its own question: the set attempt ended up above the problem, its question below, the question's from-line crossing the problem card.
   - Split sides deadlock: the refuted card sat on the holding side; a live idea landed under the struck card.
   - The check harness (`layout-check.js`) reproduces wrong-side placements in 5 of 9 sessions (runs 1, 3, 4, 6, 8: 130 per-op errors).
   - Cause: the calm board's `solve()` runs the old forces from the old positions, and overlap resolution won't let cards pass.
2. **The Scribe's `attempt` is refused (8 trials running), and `from x import y` isn't code.** Seven refusals here: the set method, marking, counting, the gap argument, the start proof, the import line, and the answer's premises. Every proposal showed as "– OBSERVATION", so the board can't tell Eric's methods from his remarks. `from dataclasses import dataclass` + Enter placed a stray card, which then got the lead picture and Flutter's note.
3. **Flutter names the method.**
   - The hint said "track only two pointers: which one reaches the end, and how fast?" before Eric had either idea.
   - The next note said "fast gains one step per turn" before Eric asked why they meet.
   - In the re-test, his *opening* note said "how the two pointers move?" on a bare problem.
   - `OWN_WORDS` is in the Visualizer, Shape and suggested-claim prompts but doesn't stop Flutter's own notes or hints.
4. **Pictures lost to the 25 s race.** 5 of 9 automatic pictures were dropped: lines 599 (25.6 s), 617 (34.1 s), 632 (43.8 s), 639 (45.1 s), 647 (43.5 s); two more were dropped in the re-test (654, 659). They include the two best: a single loop with slow/fast/gap, and head–a–start–meet–(k−a) showing the equal legs. The junk import line's picture survived. Pictures view ended up mostly bullets.
5. **Flutter echoes instead of coaching.** "Walk the list, remember every node seen" and "Your 5→3 example shows the repeat" just restated Eric. No note mentioned the O(1) constraint until Eric found it. Tones were inverted: "Warmer" on the wrong marking idea, "Colder" on Eric's correct refutation of counting. Several notes asked what Eric had just shown ("Does it hold for any a?" after the general proof).
6. **Shape is asked before the Scribe's links and the last reply wins.** Split against [u5] (the correct counter) came before the refutes link existed. Later, split → fan dropped the failed side.
7. **Requested draw is correct but unreadable.** Five 28 px thumbnails of a 5-node loop; "small ring" vs "big ring" can't be told apart. The drawing shows the meeting even though the caption says "meet at step ?". Draw latency was 41 s with no placeholder.
8. **Claims on sub-questions aren't tidied or typeset** (recurring): "once both are in the loop, … no cycle → fast reaches null" stays lowercase and run-on, while the answer on #P is tidied.
9. **Text rendering:** inline code in backticks shows raw (`` `node.visited = true` ``); `plain()` drops `\to` in "about" lines ("Example: 1 2 3 4 5"); "One int $= O(1)$" floats an equals sign.
10. **A long example ending in "??" becomes a question.** Eric's 1→…→5→3 trace was filed as a sub-question, so it got no example glyph and no picture.
11. **Late replies are thrown away.** Flutter's answer to the final `answered` event (phase back + look-back) came after the timeout. The local fallback showed, and the phase stayed Exploring.
12. **UI:** pictures and captions under the Pen bleed through its hint line. The set attempt stayed clipped under the top bar for 15 interactions. The Pen silently lost focus on a pane resize mid-code.

## Top 2 to fix now

1. **Cards reach their shape's places, and a question grown from a card in a line branches sideways** (finding 1). This is the board's structure. It must be done inside `solve()` (calm board: no continuous physics). Two small changes:
   - seed the solve from slots and hang points;
   - `hangAt` branches sideways for chain/split anchors.
   Plus a consistent overlap rule: another question steps aside unless it's fixed, the card's own, or its ancestor.
2. **Kind by meaning** (finding 2): accept the Scribe's `attempt` for prose, and one shared code test (`CODE_START`) that knows `from x import y`, `class X:` and `@decorator`. Eight trials of evidence; small and local.

Not chosen, though high: finding 3 (Flutter names the method; prompt work in the coach, next trial) and finding 4 (the 25 s picture race; a one-line change, but it affects every agent's latency budget and deserves its own check).
