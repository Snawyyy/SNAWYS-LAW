---
description: recall stops repeating text the session already holds; law-probes, no model: repeated recall text per fresh prompt 5,206 to 63 chars, same facts
---
# Recall repeats 2026-12-15

Wiki: [[SL Recall]], [[SL Bench]]

## Method
- `node bench/recall-check.mjs law-probes.json` (each prompt a fresh
  session) and `--session law-probes.json` (the 18 probes in order as one
  session), on this checkout and on a worktree of the commit before each
  change. No model: facts are regexes on the recall text, `in start text
  or recall` also counts the session start text. "Already held": recall
  lines of 20 characters or more the session held before (start text, or
  recall earlier in the session).

## Leads skip notes loaded at start
- `recallRanking` drops leads into `loadedNotes` (the Rules page and hub
  the start text holds whole); they still count toward word weights, so
  every other ranking stays as it was. Dropping them from the corpus
  instead changed word weights in small vaults: the self-test vault then
  recalled "great, you know?".

| Measure | Base | Change |
|---|---|---|
| Facts in recall | 25/29 | 25/29 |
| Facts in start text or recall | 28/29 | 28/29 |
| Recall chars, 18 fresh prompts | 80,221 | 80,822 |
| Of those, already held | 5,206 | 63 |

- Same budget, so the freed room goes to notes the session lacks.
