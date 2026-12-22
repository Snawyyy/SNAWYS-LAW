---
description: on a big messy vault (4 projects, stale notes, cross-note questions, long sessions) the plugin ties no-plugin on facts (30/30) with half the tool calls; a sibling-project recall scope and a once-per-session lead header gave no gain, so neither was taken
---
# Hard evals 2026-12-19

Wiki: [[SL Bench]]

## The bench
- `bench/mess-build.mjs` builds `bench/mess/`: four appliance projects
  (kettle, toaster, fridge, oven) that share words like cutoff, sensor,
  alarm and timer, about 2,200 vault lines, stale memory notes that a newer
  note or the code overrules, and filler with distractor numbers.
- `mess-toaster.json`, `mess-fridge.json`: 24 questions, with stale values,
  answers spread over two notes, another project's lesson and roadmap items.
  `wrongFacts` count an answer that misses a fact and gives the stale or
  wrong-project value (`stale` in `agent-ab.mjs score`).

## Results (Opus subagents)
- On vs off, 4 sessions of 7 questions: facts 30/30 both, stale 0 both,
  tool calls 13 vs 25, seconds 87 vs 131. Long sessions (14 questions):
  30/30 both, tool calls 5 vs 16, seconds 37 vs 73.
- The one recall gap that changed agent work was the plugin's own rule:
  `No.` alone on a yes/no question, which the scorer now accepts.

## Tried and not taken
- Recall also searching a sibling project the prompt names by its hub name
  ("the oven lock" asked in the fridge repo): recall-check found the oven
  note (f-ovenlock 0 to 2 facts) with no new noise, but over 12 paired
  sessions tool calls were 36 vs 35 and seconds 223 vs 216: no gain, and
  25% more recall text.
- The lead header in full once per session, its first sentence after:
  9% less recall text in a session (108,274 to 98,913 chars), but tool
  calls 3.75 vs 3.25 a session over 8 sessions. One extra call costs more
  than the about 600 tokens saved, so it stays in full on every prompt.

## Left
- "heater cutoff temperature" in the toaster repo recalls nothing: cutoff
  is in 29 of 486 lines there, under the evidence bar, and the toaster
  pages say element, not heater. Agents find it with one search; a fix
  would lower the bar that keeps chatty prompts silent.
- Still not reachable here: real Claude Code (`claude -p` is not signed in
  in this container), Codex and omp hosts, and models other than Opus.
  See [[limits-2026-12-18]].
