---
description: young vaults judge telling words on at least 12 lines (MIN_TELLING_LINES); young-vault probes 4 to 9 of 10, all sets 64 to 72 of 81 in recall, no new noise
---
# Young-vault recall floor 2026-12-18

Wiki: [[SL Recall]]

## Question
`rank` in `lib/recall.mjs` wants the shared words as telling as one word
in one line of a hundred. In a vault under 100 lines that means one line,
so "Which file handles the alarm?" (alarm in about 7 lines of the mock)
got nothing. [[SL Roadmap]] asked for more young-vault probes first.

## Method
- New probes written before the sweep: `bench/mock-young.json` (10
  one-topic questions and 4 chatty ones on the mock vault) and
  `bench/law-noise.json` (6 chatty follow-ups on the law vault, which
  must recall nothing).
- `node bench/recall-check.mjs` with the floor at 1, 2, 3, 5, 8, 12, 20.

## Results
| Floor | Young: recall / context | All sets: recall / context | Noisy | Mean chars |
|---|---|---|---|---|
| 1 (was) | 4/10 / 5/10 | 64/81 / 70/81 | 0 | 2,499 |
| 5 | 5/10 / 6/10 | | 0 | |
| 8 | 8/10 / 8/10 | | 0 | |
| 12 (now) | 9/10 / 9/10 | 72/81 / 77/81 | 0 | 2,776 |
| 20 | 9/10 / 9/10 | more chars, same facts | 0 | |

Per set at 12 vs 1: law-probes 25/29 both, law-holdout 19 to 20/22,
mock-probes 7 to 8/8, mock-holdout 9 to 10/12, young 4 to 9/10.

## Findings
- 12 is the smallest floor that reaches 9/10 on the young probes; 20 adds
  characters and no facts. No set lost a fact and no chatty prompt got a
  lead.
- A vault over about 1,200 lines is not touched (1% of its lines is
  already more than 12), so large vaults keep their ranking.
- Offline only; the gamedev sets do not run on this machine.
