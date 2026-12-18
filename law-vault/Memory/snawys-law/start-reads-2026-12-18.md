---
description: two start-text fixes for extra reads, gated with agents: the project folder and note list (25 vs 26 tool calls), and "SL Code.md lists every file" in place of "Read SL Code.md" (37 vs 43 over 2 reps, inside run-to-run spread); neither taken
---
# Start text and extra reads 2026-12-18

Wiki: [[SL Session text]]

## Question
A diagnostic run (4 sessions told to list every read beyond the leads)
gave these causes: the mock start text names [[KT Code]] with no folder,
so the agent ran find first; the plugin start text says "Read SL Code.md
... for the files", an order, so law sessions opened it; a chunk started
after the needed lines; a clipped lead; missing recall (`1.4.3`); and
checking the exact code wording. Do the first two fixes cut tool calls?

## Method
`bench/agent-ab.mjs prepare/score`, Opus subagents, 11 sessions per arm
(law-holdout, law-probes, mock-holdout, mock-probes). Arm b is
round2-optimize as pushed.
- c: the project line adds "Its folder: <path>, with <notes>." for up to
  40 notes (`noteMap` in `lib/law.mjs`).
- d: "SL Code.md in <folder> lists every file and its job." in place of
  "Read SL Code.md in <folder> for the files." Only the 7 law sessions
  carry this line, so only they ran, twice.

## Results
| Run | Arm | Facts | Tool calls | Seconds | Tokens |
|---|---|---|---|---|---|
| run6 (11 sessions) | b | 70/71 | 26 | 128 | 1,886,209 |
| run6 | c | 71/71 | 25 | 132 | 1,886,498 |
| run7 (7 law) | b | 50/51 | 24 | 111 | 1,229,497 |
| run7 | d | 51/51 | 17 | 98 | 1,226,929 |
| run8 (7 law) | b | 51/51 | 19 | 101 | 1,229,403 |
| run8 | d | 50/51 | 20 | 102 | 1,229,282 |

Tool calls here count every call but the brief read.

## Findings
- c: the mock arm, where the folder was missing, gave the same calls in
  both arms (8 and 8); the one-call gap is a law session. It adds 3,107
  start chars (+4.9%) for nothing measured, so not taken.
- d: four samples of the 7 law sessions with the old line gave 18, 17,
  24 and 19 calls (mean 19.5, spread about 3); d gave 17 and 20 (18.5).
  A gap of one call in a spread of three is noise, and runs 7 and 8 point
  opposite ways. Not taken. Telling one-call effects apart would take
  about 36 reps per arm, and a one-call gain over 7 sessions is about
  0.1 tool call a session.
- What is left of the extra reads is the agent checking wording the lead
  header tells it to check ("check the text below before relying on
  one"), so it is not a fault to remove. See [[limits-2026-12-18]].
