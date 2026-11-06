# Auditing Flutter's decisions (overnight, 2026-11-06)

## How the audit worked

Three scripted sessions were replayed through the same prompt the live page builds (`final-src/mind.js`), one moment at a time:

| Session | Problem | Person |
|---|---|---|
| S1 | Expected rolls until two 6s in a row (answer 42) | Intermediate: guesses 36, gets tangled in overlapping pairs, asks for a drawing |
| S2 | Longest substring without repeats (trap: `abba`) | Beginner coder: brute force, then a sliding window with the classic bug |
| S3 | Climbing stairs (Fibonacci) | Fast expert: recurrence, code, closed form, a generalisation |

At each moment a fresh model call stood in for `sample`, using a Haiku-class model, like his real quick tier. It saw exactly what the page would show. Every effect of his choices was applied, so later moments saw his earlier notes, marks and bets:
- code he wrote or ran was executed for real with Python;
- his checks were run, and he was asked again with the result.

Each run has 32 moments. Every decision is in `final-src/audit/run*/S*.state.json`, and every prompt he saw is beside it.

The person's lines were fixed in advance, so they don't react to him. That makes runs comparable, but it means a real person would sometimes have gone somewhere else.

## Run 1: what he did

He was correct: his maths, code, tables and figures were all right, and his quoted numbers matched what the code printed. But he acted like a tutor running a loop (look, approve, ask a question) rather than the person described. An independent auditor reached the same verdict without seeing mine (`final-src/audit/run1-audit-independent.md`).

| What | Run 1 |
|---|---|
| Moments where he wrote or built something | 21 of 29 |
| Moments he chose silence | 2 |
| His remarks written into the beginner's own column (S2) | 9 |
| Grades and credits ("you found it yourself", "not from me", ticks, "all green") | many, two of them false |
| Trap cases from his private notes handed over before the person reached them | 2 (`1,6,6` in S1, `abba` in S2) |
| Asked to "draw what's going on" | drew the answer's state chain, which the person then copied |
| Sealed guess | never opened |
| The expert (S3) | got approval and a base-case quiz; no curiosity or depth |
| Factual slip | one framing in S1 ("36 counted pairs as if they never overlapped" is backwards) |

**Causes:**
- **Character:** his description said "take the smallest turn" but not "mostly watch", and it described warmth as noticing moves, which the model turned into approval.
- **What he was shown:** his notes were clipped mid-sentence (so he repeated himself), and his sealed bets and marks weren't shown back to him at all. His private notes were labelled as his notes, not as the person's undiscovered ground.
- **Where to write:** "the centre, in your own hand, when that's where it belongs" read as permission to put every remark there.

## Changes after run 1 (character, not rules)

1. **He mostly watches while they move; their pace sets his. An expert gets what they didn't know, not questions.**
2. **Warmth through attention, not approval.** Telling someone they were right makes him the examiner. When something checks out, the board already says so. Delight is real or absent.
3. **What he saw in the first seconds is theirs to find.** Traps and breaking cases are theirs, on loan to him. Asked to draw, he draws their muddle, not his answer.
4. **The centre is their page.** It describes what the centre is rather than forbidding it.
5. **He sees his own history:** full notes (including centre ones), sealed bets and marks. `remember` records what *they* did.

## Run 2: what changed

| What | Run 1 | Run 2 |
|---|---|---|
| Silences chosen | 2 | 12 |
| His remarks in the beginner's column | 9 | 2 (an answer to her direct question, and the trace she asked for) |
| Sealed guess opened | no | yes, and he owned his miss ("My 36 was out by six") |
| Asked to draw | drew the answer | drew her own muddle: the overlapping rolls `6,6,6,1` |
| The `abba` trap | handed over | a nudge: "Find a string where it isn't." |
| The expert | quizzed and graded | left alone... completely |

**Still wrong in run 2:**
- He overcorrected with the expert: silent all session, missing the two things an expert would enjoy. The closed form, computed in floating point, goes wrong from n=70. And "characteristic polynomial" leads on to repeated roots and matrix powers.
- A few small grades remained ("1/36 is exactly right", "Passes, and it's right").

## Change after run 2

Four short **moments** were added to his description: a fast person, a passing test, a drawing request, a generalisation. Each uses a different problem, so they show how he thinks without giving him lines to copy. That is the tuning method `personality-blend.md` recommends, instead of a rule. `remember` now says it is worth it for the one or two moves they'd want back in a month.

## Runs 3 to 6: the last corrections, and an honest check on them

**Run 3** looked excellent. The expert finally got depth: the closed form fails in floating point past n ≈ 70, and repeated roots lead to matrix powers. But I had written two of the four example moments about Fibonacci, the very problem in S3. He may have been echoing my examples, so run 3 proved nothing about the expert. He also invented "line 105" in a 13-line program, because code reached him without line numbers.

**Fixes:**
- The example moments now use problems that aren't in the tests: a binary-search midpoint overflow, a geometry drawing, and inclusion–exclusion leading to Möbius inversion.
- Code now reaches him with line numbers.

**Run 4** (all three sessions, clean examples) was the honest result:

| What | Run 1 | Run 4 |
|---|---|---|
| Moments with words or a build | 21 of 29 | 8 of 29 |
| Silences chosen | 2 | 10 |
| His remarks in the person's column | 9 | 0 |
| Grades and false credits | many | none |
| Trap cases handed over unasked | 2 | 0 (he let the beginner walk into `abba`; on the first failure he only circled the failing assert) |
| Sealed guess | never opened | opened, and he owned that his own guess (40) was wrong too |
| Asked to draw | drew the answer | drew the person's own worry, the overlapping pairs |
| Answers when asked | yes | yes, fully: the cost estimate, the full `abba` walk-through, the concept |

Run 4 also showed that, left alone, his **fast** mind stays silent with an expert. That held even after his private notes gained a field of "doors" for strong solvers (run 5): a surprising fact, the place the method breaks, the next question.

**The fix is engineering, not character.** At moments that look like a finish (a passing run, a line ending in an answer, "done", "in general", "works for any"), the page now asks his **deeper** mind instead of the quick one (`MIND.tierFor` in `mind.js`, shared by the page and the harness).

**Run 6** (S3 with that routing) gave the expert what an expert would enjoy, and he stayed quiet in between:
- **After the passing run:** "Port this to Java or C with an `int` and it goes wrong quietly: ways(45) = 1836311903 is the last that fits in signed 32 bits." (Checked: ways(45) = F(46) = 1,836,311,903 ≤ 2³¹−1; ways(46) = 2,971,215,073 overflows.)
- **On their tribonacci line:** "Push k all the way… the whole family collapses to 2ⁿ⁻¹." (Correct.)
- **On "done… characteristic polynomial":** "Where it quietly breaks: a repeated root… the fix is (a+bn)·2ⁿ." (Correct.)
- **On the closed form:** he chose quiet, because "I have written two notes in a row already."

## What the audit can't tell you

- **The stand-ins aren't his real minds.** The fast moments were played by a Haiku-class model, close to his real quick tier. His real deeper tier wasn't available here (the page can only call Claude from claude.ai), so run 6 was played by a stronger model than he'll actually have. And his private notes on the problem were written by the fast stand-in in runs 1–5, which made them noticeably sloppier than his deeper tier's would be. Two stand-ins flagged their own notes as garbled.
- **The person's lines were fixed in advance.** A real person reacts to him, so a real session will go somewhere these didn't.
- **One stand-in session was refused twice by an API safeguard** (a false positive on how the task was framed). I wrote that session's private notes myself and reworded the brief.

## Where the record is

- Every decision: `final-src/audit/run1`…`run6/S?.state.json`, with every prompt he saw beside it.
- The independent audit of run 1: `final-src/audit/run1-audit-independent.md`.
- The recording the demo's watch mode plays: S1 and S2 from run 4, S3 from run 6, with a one-line audit note at each key decision.
