---
description: plugin on vs off on a coding task (arena time limit in World Wide Web), Haiku 5.5, 2 runs each: all pass, cost -37%, seconds -43%
---
# Arena task A/B 2026-12-15

Wiki: [[SL Bench]]

## Method
- `bench/ab.mjs --probes ab-arena.json --reps 2 --model
  anthropic/claude-haiku-5-5`, `SNAWYS_VAULT` the Claude Brain vault.
  First coding task for the bench: each run edits its own clone of the
  game (cloned from GitHub, since the game's drive gives I/O errors), at
  `<run>/gamedev/World_Wide_Web_C` so the memory folder still resolves;
  the vault copy has the real game path rewritten to the clone.
- Task: add `WWC_ARENA_LIMIT=<seconds>` for the arena's fixed 300 s bout
  timeout, with a unit test, no commit. The prompt names no file.
- Score: 4 regex facts on reply plus diff (env var added, `t > 300.0`
  removed, a `#[test]` added, `src/enemy/arena/mod.rs` named) and the
  check `cargo test --quiet arena` passing, run after all sessions.

## Results
| Arm | Score | Check | Cost $ | Seconds | Turns | Code calls | Vault calls | Read K chars | Input K tokens |
|---|---|---|---|---|---|---|---|---|---|
| with, run 1 | 5/5 | pass | 0.015 | 233 | 14 | 10 | 1 | 20.3 | 447 |
| with, run 2 | 5/5 | pass | 0.012 | 230 | 9 | 5 | 1 | 23.5 | 294 |
| without, run 1 | 5/5 | pass | 0.025 | 470 | 23 | 22 | 0 | 55.5 | 891 |
| without, run 2 | 5/5 | pass | 0.018 | 348 | 16 | 16 | 0 | 44.3 | 524 |

Means with vs without: cost 0.0135 vs 0.0215 (-37%), seconds 232 vs 409
(-43%), turns 11.5 vs 19.5, code calls 7.5 vs 19, read 21.9K vs 49.9K
characters (-56%), input tokens 371K vs 708K (-48%). System prompt 28.0K
vs 14.5K characters.

## Findings
- Haiku does this task right either way; the plugin's gain is getting
  there: the with arm went straight to `src/enemy/arena/` (the Code page
  and leads name it), the without arm grepped for it.
- Seconds include cargo builds that shared one target dir and its lock
  across all four runs, so they are noisy.
- Both with runs wrote the vault line back, but into `WWW Creatures
  Code`, a page `tools/wiki_code_map.py` writes and says not to edit by
  hand: the next run of the tool drops it. Open issue: the learn nudge or
  skill should point at the system's part page, not the generated map.
- 2 runs per arm, one task: a direction, not a proof.
