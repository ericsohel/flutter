# Chalk figures v0: reliability run (2026-11-06)

12 board moments (cases.txt), one pass each, no retries, no tools. Haiku stands in for the `quick` tier and Sonnet for `default`.
Validator: validate.mjs (checks schema, sizes, index ranges, edge targets, that sim.trial runs, and rejects layout or style keys).

| | schema-valid | semantically right | notes |
|---|---|---|---|
| Haiku | 12/12* | 11/12 | LRU "after" step can't rewire links, so it only lights k2 |
| Sonnet | 12/12* | 11/12 | same LRU gap; its caption describes the move the figure can't show |

*c12 "don't draw": both returned {"kind":"none"}, which is correct. The validator didn't know `none` yet.

What held up: pointer indices and the order of steps (two-sum steps are right: 1+11>10 → j--, 1+8<10 → i++), the fib(4) call tree (9 nodes, depth 4),
the DP table shape and the lit cell, the states/edges of the dice chain, and runnable `sim.trial` code (IIFEs included). Neither model emitted coordinates or colours.

Gaps found in the spec:
1. `links` steps need `next` overrides, so a figure can show a pointer being rewired.
2. Add `{"kind":"none"}` as the explicit "no figure" choice.
3. `sim.n` varied (2000-5000). The board should own n (for example 10,000) and ignore the model's.
4. Hazard: c09 asked for a plot of f(x)=x²-5x+6, and the plot itself reveals the roots 2 and 3. A figure can give the answer away just as a sentence can, so figures must pass the same leak check as notes.
