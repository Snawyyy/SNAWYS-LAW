---
description: recall constant sweep and agent check 2026-12-15: radius 6, 4 per note, 6 hits, B 1 cut recall text 26% offline with the same facts, but agents gave fewer facts, so 1.8.0 values stay
---
# Recall sweep 2026-12-15

Wiki: [[SL Recall]], [[SL Bench]]

## Offline sweep
- `node bench/recall-sweep.mjs` over every recall constant, then the
  neighbours of the best point, on all 8 probe sets (71 facts plus noise).
- 1.8.0 values (radius 12, 2 per note, 8 hits, B 0.75): 60 facts in
  recall, 65 in context, 195,451 chars; session mode 68 in context,
  128,148 chars.
- Best point (radius 6, 4 per note, 6 hits, B 1): 61 and 66 at 143,663
  chars (-26.5%), session 68 at 104,609 chars (-18%), noise 0.
- Radius 5 keeps the facts, radius 4 loses one; `CHUNK_BUDGET` 5000 to
  7000 changes nothing; `CAUTION` 0 adds a fact but opens noise on big
  vaults, so not taken.

## Agent check (agent-ab, same briefs layout as [[agent-ab-2026-12-15]])
| Arm | Facts | Tool calls | Seconds | Tokens | Recall chars |
|---|---|---|---|---|---|
| b 1.8.0, run 1 | 67/71 | 33 | 138 | 1,838,815 | 177,831 |
| c sweep point, run 1 | 63/71 | 35 | 150 | 1,823,193 | 131,239 |
| b, 2 more reps of 2 sessions | 35/38 | 6 | 52 | 675,191 | 94,552 |
| c, same | 31/38 | 6 | 46 | 664,881 | 73,172 |

- The facts c lost were constant names and numbers (`CHUNK_RADIUS`,
  `PART_BUDGET`, 98 C, at least 2 code reads) that the wider spans carry
  next to the line that matched.
- Tokens fell under 1%, since about 150k per agent is fixed prompt.
- Lesson: the offline check counts a fact once it is anywhere in recall
  text; agents answer better when the fact sits close to the words that
  answer it, so a narrower span loses answers that the offline count
  keeps. Judge span changes with agents, not with `recall-check.mjs`.
- Result: lib/recall.mjs keeps the 1.8.0 values.

## Re-gate after the scorer fix (2026-12-18)
- Once right answers in other words counted, candidate c (radius 6, 4 per
  note, 6 hits, `B` 1) tied on facts with 26% less recall text, so it got a
  2-rep gate against main (run5 vs run4, same sessions and law vault).
- The first rep alone settled it: tool calls 35 vs 30, tokens 1,820,635
  vs 1,833,808 (-0.7%). More tool calls is the costlier side, so c did not
  land and the second rep was not run.
