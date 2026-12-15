---
description: SUPERSEDED by recall-chunks. Recall leads asking for 40 lines around each line; Sonnet cost -21%, Haiku cost +79% and 4x turns
---
# Recall range reads 2026-12-15

Status: superseded by
[[Memory/snawys-law/recall-chunks-2026-12-15|recall-chunks-2026-12-15]],
which puts the text around each lead in the leads instead of asking the
session to read it. Better on Sonnet, worse on Haiku, 4 runs each.

Wiki: [[SL Recall]]

## Change
- The header `recallText` in `lib/recall.mjs` puts over the leads now
  says to read about 40 lines around each lead (20 before, 20 after), not
  the whole note, and to widen only if that part is not enough.

## Why
- In the no-match runs of 2026-12-15 every session given leads opened the
  whole 504-line, 33k-character `PA Hebrew service names` page for an
  answer in a few lines, so leads cost more than they saved.

## Method
- `node bench/ab.mjs --base <worktree of 15ea2ec> --reps 4 --label
  recall-range`: the `ab-portsapp.json` question, Sonnet 5.5, 8 runs.

## Results
| Arm | Facts | Cost $ | Read k chars | Peak context k | Seconds | Turns |
|---|---|---|---|---|---|---|
| base | 28/28 | 0.117 | 31.7 | 34.9 | 42 | 5.5 |
| range | 27/28 | 0.092 | 17.7 | 29.3 | 29 | 5.75 |

- Base read a whole page in 2 of 4 runs (50k and 41k read); range runs
  read 16k to 20k each, with `sed -n` ranges around the leads.
- Haiku (`--model haiku --label recall-range-haiku`, same base):

| Arm | Facts | Cost $ | Read k chars | Peak context k | Seconds | Turns |
|---|---|---|---|---|---|---|
| base | 25/28 | 0.090 | 69.3 | 39.9 | 43 | 6.25 |
| range | 26/28 | 0.161 | 53.7 | 39.8 | 93 | 25.5 |

- On Haiku 3 of 4 range runs ran 27 to 38 turns: given 40 lines, it went
  on to search the repos (one run made 28 code calls) instead of widening
  the note read.
- The missed fact: run `with-2` named "the P-DroneArchive widget's
  `config.json`" in prose, not as the path the regex wants; the fact was
  in the answer.
