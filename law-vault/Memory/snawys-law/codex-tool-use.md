# Codex tool use

Wiki: [[SL Session text]]

A prior Codex session made 46 tool calls on one fix. Its growing context
was counted repeatedly, mostly as cached input. Repeat the rule every
eight calls to reach long tasks without filling every result with advice.
For 16 sequential calls, the old hooks delivered no reminders and the new
hook delivers two instead of 16 for a per-call reminder. This measures
reminder frequency, not savings in model usage.

1.8.3 Codex only. Offline recall-check --session across seven suites before gating measured 150691 to 124697 recall characters at equal 70/100 context facts. Live usage savings unknown.

1.8.4 replay of 96 cloud-session exec inputs as tool_input gave 16 reminders,
six targeted, 1055 characters total instead of 12 full startup rules.
Repeated Git status, read and short poll fired once per burst. Long waits stayed silent.
A reminder follows the duplicate and cannot undo it. This measures text only.

The cloud rollout returned 276108 characters across 99 results. Session totals were 138018 uncached input, 10352843 cached and 28656 output tokens. Earlier per-tool token figures assigned input to the next call and are invalid.
1.9.1 tested the real PostToolUse entry point with four pairs of calls.
In hooks/snawys.mjs, codexReminder passed raw JSON to reminder, so
fingerprint could not read tool_input. Decoding the stamped event raised
targeted reminders from 0/3 to 3/3 for a repeated Read, git status and
300 ms poll. A 30 s poll got no targeted advice. The eighth call still
got the periodic reminder. codexHooksSelfTest covers all three repeats.
