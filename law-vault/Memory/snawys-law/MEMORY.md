# MEMORY - Snawys Law

Memory notes for [[Snawys Law]]: decisions, findings and root causes, one
note per topic as `<slug>.md`, one line each below. Each note links its
wiki page with a `Wiki: [[page]]` line.

- [[codex-tool-use]] - Codex tool reminders and their frequency.
- [[behavior-checks]] - Test what the model answers, not just what the hook sends.
- [[plugin-vault-startup]] - Finding the plugin's own notes outside its repo.
- [[large-reads]] - Pasted logs and web pages outweigh large file reads.
- [[history-profile]] - Large tool results dominate the first history sample.

- [[Memory/snawys-law/ab-test-2026-12-15|ab-test-2026-12-15]] - plugin on vs off on a hard PortsApp question: 7/7 vs 4/7 facts, same cost, 8x faster
- [[Memory/snawys-law/law-vault-design|law-vault-design]] - why the law vault is found by folder name, `SNAWYS_VAULT` wins, and `memory:` exists
- [[Memory/snawys-law/nudge-fix-2026-12-15|nudge-fix-2026-12-15]] - learn nudge ignores vault, skill and law-vault reads: replay 8 to 5 nudges, 3 false ones gone
- [[Memory/snawys-law/recall-range-2026-12-15|recall-range-2026-12-15]] - superseded: leads asking for 40 lines around each line; Sonnet cost -21%, Haiku +79%
- [[Memory/snawys-law/recall-chunks-2026-12-15|recall-chunks-2026-12-15]] - leads carry the note text around them: Sonnet cost -49%, Haiku -26%, turns 5-7 to 2.75
- [[agent-ab-2026-12-15]] - subagents as Claude Code sessions, real hooks, main vs 1.8.0, 3 reps: facts tie 196/213, tool calls -19%, seconds -14%
- [[learn-loop-2026-12-15]] - lessons start with the request and are checked against its recall: found by their own question 6/8 to 7/8
- [[recall-repeats-2026-12-15]] - recall stops repeating text the session holds: start-loaded notes give no leads, note text once per session (-35% chars)
- [[research-2026-12-15]] - papers and vendor docs turned into tested changes; resume stops resending start text
- [[arena-task-ab-2026-12-15]] - plugin on vs off on a coding task, Haiku: all pass, cost -37%, seconds -43%, code calls 19 to 7.5
- [[Memory/snawys-law/generated-page-2026-12-18|generated-page-2026-12-18]] - lessons into a generated Code page: Opus 0/3 with or without a rule against it; Haiku untested
- [[Memory/snawys-law/recall-floor-2026-12-18|recall-floor-2026-12-18]] - young vaults judge telling words on at least 12 lines: young probes 4 to 9 of 10, no new noise
- [[Memory/snawys-law/start-reads-2026-12-18|start-reads-2026-12-18]] - project folder in start text, SL Code as a fact: tool calls inside run-to-run spread, neither taken
- [[Memory/snawys-law/limits-2026-12-18|limits-2026-12-18]] - why the measurable gains are used up on Opus agents, and what needs a paid key or Codex
- [[Memory/snawys-law/hard-evals-2026-12-19|hard-evals-2026-12-19]] - big messy vault: plugin ties no-plugin on facts with half the tool calls; two fixes gave no gain
- [[Memory/snawys-law/usage-2026-12-20|usage-2026-12-20]] - where leftover tool calls go; recall text -13% with no loss, trust-the-vault header no gain
- [[muse-agent-bench]] - Local Muse in omp: redundant reads, missing lessons, deadlines and paired scores.
- [[topic-page]] - Why the cloud and alarm prompts needed a wiki title fallback.
- [[Memory/snawys-law/notices-2026-12-22|notices-2026-12-22]] - background and compaction notices are no request: reminders quoting one 13 to 0, their leads 119,062 characters to 0
