---
description: recall stops repeating text the session already holds; law-probes, no model: one 18-prompt session 80,221 to 52,011 recall chars (-35%), repeats 33,792 to 4,414, facts in context 28/29 both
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

- Same budget in that trial, so the freed room goes to notes the session lacks. Current Muse limits: 7 lines each side, 5,000 characters total ([[SL Recall]]).

## Note text sent once per session
- `recallText(prompt, cwd, session)` keeps `session.shown`, keys of note
  lines (path and line text, so an edited line counts as new); `chunksOf`
  sends only the runs of a span the session has not seen, and a lead
  whose line was shown says `(shown earlier this session)`. Claude Code
  and Codex keep it in `<config>/.snawys-law-recall/<session>.json`,
  emptied by `session-start` (SessionStart also fires on resume, clear and
  compaction); omp in the extension, per session.
- Facts "in context" count the start text and every earlier prompt's
  recall in the session: a fact shown once stays in view.

| Measure, 18 prompts as one session | Base | Change |
|---|---|---|
| Facts in context | 28/29 | 28/29 |
| Recall chars | 80,221 | 52,011 |
| Of those, already held | 33,792 | 4,414 |

- Base is the commit before both changes. Facts in recall alone drop (25
  to 15) by design: those facts were sent earlier in the session.
## Start text stops asking to reread loaded notes
- Inside the repo the start text loads [[SL Rules]] and [[Snawys Law]]
  whole, yet `rulesText` told the session to read both first: 4,870
  characters (3,196 and 1,674) read a second time each plugin session that
  follows it. `pluginNotesLine` in `lib/law.mjs` now asks only for
  [[SL Code]] then; outside the repo the line is as before.
  `pluginNotesSelfTest` checks both. Guidance only: no model run here.

- Risk: omp gives no compaction signal here, so after one the
  "shown earlier" leads point at notes to open, as before chunks.
  [[SL Roadmap]]
