---
description: recall leads carry the note text around them; PortsApp A/B Sonnet cost -49% and 70s to 17s, Haiku cost -26%, turns 5-7 to 2.75, same facts
---
# Recall chunks 2026-12-15

Wiki: [[SL Recall]]

## Change
- `recallText` in `lib/recall.mjs` adds, after the `file:line` leads, the
  note text around them (`chunksOf`, `spansOf`): `CHUNK_RADIUS` 12 lines
  each side, spans of one note merged, best lead first, all under
  `CHUNK_BUDGET` 6,000 characters. The header says to check that text
  and open a note only when it is not enough. Replaces the ask to read
  40 lines around each lead
  ([[Memory/snawys-law/recall-range-2026-12-15|recall-range-2026-12-15]]),
  which Haiku answered by searching code.

## Method
- `node bench/ab.mjs --base <worktree of 15ea2ec> --reps 4 --label
  chunks-sonnet`, and the same with `--model haiku --label chunks-haiku`:
  the `ab-portsapp.json` question, 8 runs per model. Base is the plugin
  before the range header: leads only, "open the note".

## Results
| Model | Arm | Facts | Cost $ | Read k chars | Peak context k | Seconds | Turns |
|---|---|---|---|---|---|---|---|
| Sonnet 5.5 | base | 27/28 | 0.126 | 36.0 | 37.3 | 70 | 5.0 |
| Sonnet 5.5 | chunks | 28/28 | 0.065 | 8.2 | 26.1 | 17 | 2.75 |
| Haiku | base | 27/28 | 0.091 | 68.3 | 39.7 | 41 | 6.75 |
| Haiku | chunks | 26/28 | 0.068 | 54.1 | 34.7 | 32 | 2.75 |

- Sonnet chunk runs cost $0.057 to $0.067 each; base runs $0.089 to
  $0.149.
- Real misses: one each on Haiku. Base run 3 missed the clash mechanism;
  chunk run 1 missed the clash partner `גבולות_שיפוט` (not in the chunks,
  and it did not open the note). Its other miss is the regex: it wrote
  "the PR is still open", which the fact pattern does not match.
- Recall for this question is 6.2k characters (leads plus chunks), part
  of every prompt's injected message.
