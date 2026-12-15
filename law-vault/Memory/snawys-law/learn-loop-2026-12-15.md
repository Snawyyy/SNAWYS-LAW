---
description: the learning loop checks lessons can be found again; mock vault, no model: lessons found by their own question 6/8 written the old way, 7/8 starting with the request; answer facts in context 2/8 before, 7/8 after
---
# Learn loop 2026-12-15

Wiki: [[SL Learn nudge]], [[SL Bench]]

## Problem
- The learn nudge asked for the line that would have led the task there,
  but never checked that recall brings it back. Recall finds lines by the
  next prompt's words; a lesson written as "`brew.js` STEEP_SECONDS holds
  the times" shares few words with "How long does oolong steep?".

## Change
- Both nudges quote the request and ask the line to start with it.
- After a task that dug and wrote, `lessonFound` runs the request's
  recall (and the project start text) and looks for the first 60
  characters of each new line; none found gives one `miss` nudge to
  reword it. Each kind once per prompt; Claude Code keeps it per session
  in `<session>.learn.json` beside the recall state.

## Measured
- `node bench/learn-check.mjs`, 8 code-only facts in `mock-gaps.json`:
  written the old way, 6/8 lessons found by their own question; starting
  with the request, 7/8. Answer facts in context 2/8 before any lesson,
  7/8 after.
- Still missed: g-snooze. "snooze" is in about 8 of 100 lines of the
  young mock vault, so the evidence gate drops the prompt (the young
  vault issue in [[SL Roadmap]]). The miss nudge is the backstop for it.
- No model run here (no sign-in in this container): the nudge text
  itself is untested on a model; `bench/ab.mjs` with a learning chain is
  the next check.
