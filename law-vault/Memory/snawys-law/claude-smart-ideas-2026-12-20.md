---
description: five ideas from claude-smart tried and measured; only the correction nudge landed (next session followed 2/3 corrected rules vs 0/3); index-only recall, when-to-apply triggers, merging near-duplicates and citing lessons showed no gain
---
# claude-smart ideas 2026-12-20

Wiki: [[SL Learn nudge]], [[SL Recall]], [[SL Bench]]

## Question
claude-smart (ReflexioAI) learns rules from corrections, gives each prompt a
one-line index per hit, writes "when to apply" triggers, merges repeats and
has replies cite what they used. Which of these make this plugin better?

## 1. Corrections: landed
- Real use: `node bench/corrections.mjs kept` on 87 local Claude Code
  transcripts (1,175 typed prompts): 38 corrections detected, 6 written
  down in their turn, 32 lost. One lost rule ("when i say done ...") was
  given again later.
- Detector `isCorrection` in `lib/learn.mjs`: 300 prompts sampled and hand
  labelled (20 corrections, about 7%), patterns tuned on the even half only.
  Held-out odd half: 5/10 caught, 0 false alarms (precision 1.00, recall
  0.50). Labels hold the user's words: kept out of the repo.
- `stopNudge` gives a correction the lesson slot's one nudge with no code
  read (`correctionNudge`: keep it as a rule line saying when it applies,
  or finish if it was one-off).
- Agents: `node bench/learn-ab.mjs ... --tasks learn-corrections.json`,
  Haiku subagents, a = HEAD eaf4e5b, b = this change, one rep. No s1
  session wrote the rule unasked in either arm.

| Arm | Rule written | Next session followed it | s2 tokens | s2 tool calls |
|---|---|---|---|---|
| a | 0/3 | 0/3 | 121,203 | 5 |
| b | 2/3 | 2/3 | 119,830 | 4 |

- b's miss is the detector: "Don't give durations ..." has no listed verb.
- Test with Sonnet (same run, Sonnet subagents, one rep): a tie. Sonnet
  wrote the rule unasked in 2/3 s1 sessions in each arm (units in a, name
  in both); b's nudge rescued the units one it skipped; mmss missed by
  the detector in both. Rule written 2/3 vs 2/3, next session followed
  2/3 vs 2/3, s2 tokens 115,967 vs 116,326, tool calls 3 vs 5. The gain
  is for models that do not keep corrections unasked (Haiku 0/3).
  Cost: one extra turn per detected correction, about 3% of prompts.

## 2. When-to-apply trigger: no gain
- `learn-check.mjs` `trigger` form (request words plus `(When asked ...)`)
  against the request form, with a reworded `again` question per
  `mock-gaps.json` probe, written before the triggers: found 7/8 asked in
  other words both, recall 11,588 to 12,508 chars. The request form stays.

## 3. One-line index per hit: no gain
- `recall-sweep.mjs CHUNK_BUDGET=0`: recall chars 252,709 to 70,164 but
  facts in recall 96 to 74/111 (context 103 to 84). The chunks it would
  drop cut Sonnet cost 49% ([[recall-chunks-2026-12-15]]).

## 4. Merge near-duplicates: no gain
- `node bench/dupes.mjs`: about 9-10% of vault chars sit in near-duplicate
  pairs, mostly structure (hub vs Index, table headers, paths).
- Law vault git history, 53 commits: 28 of 724 added lines (3.9%, 1,874
  chars) repeat a kept line, and those are table headers, command
  templates and cross-links, not repeated lessons.

## 5. Cite lessons used: not built
- Recall sends only lines that match a prompt: 946/1,299 law vault lines
  were sent across 48 probes; a line never sent costs nothing, so pruning
  uncited lines saves no tokens, while citing costs output every reply.
