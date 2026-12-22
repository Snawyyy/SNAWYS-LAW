# SL Updates

Changes that landed in the plugin, by day, newest first. Seeded
2026-12-15 from `git log`.

## 2026-12-22
- 1.11.0 joins the two lines that had grown apart: Codex-only tool advice
  and the wiki title fallback (1.9.1) with the Muse profile and shorter
  recall text (1.10.0). One clone now serves Claude Code, Codex and omp.
- A host's own notices (a background command that ended, a compaction
  summary) are no request: reminders quoting one fell from 13 to 0 over 25
  real sessions, and leads sent for them from 119,062 characters to 0.
  [[Memory/snawys-law/notices-2026-12-22|notices-2026-12-22]]
- No rewording is asked for after requests like "done" or "yes", which
  find no line whatever it says (`canRecall`): 172 to 157 reminders over
  40 real sessions. [[Memory/snawys-law/notices-2026-12-22|notices-2026-12-22]]

## 2026-12-21
- One plugin selects standard Sonnet or optimized Muse rules in omp at each prompt. [[muse-agent-bench]]
- Recall can find flags and named constants in the project wiki when normal search finds nothing. [[muse-agent-bench]]
- Muse benchmark: three new boundary cases and failure details from the offline grader. [[muse-agent-bench]]
- Opt-in Muse patch mode leaves tests to the reviewer and limits tools to read and edit. [[muse-agent-bench]]
- Muse: each recall lead now comes with note text up to 7 lines each side (`CHUNK_RADIUS`), 5,000 characters total (`CHUNK_BUDGET`), at most 7 leads. Separate instructions for local fixes and interface changes. Toaster and Fridge trials: [[muse-agent-bench]].
- Small vaults find a symbol-only snooze lesson after writing it: 3/3 replay locations vs none. [[muse-agent-bench]]
- Direct vault lesson sequence: 7/7 skill reads before writing vs 4/7, 7/7 recalled vs 6/7. Do not request corrections in append-only sessions. [[muse-agent-bench]]
- Muse branch: compact opt-in omp prompt, lookup-only mode, focused recall and one-read lesson reminders. Local agent benchmark and limits: [[muse-agent-bench]].

## 2026-12-20
- 1.10.0: recall sends each line's text once (a lead a chunk shows is its
  place alone) and writes paths relative to the vault: recall text -13%,
  agent facts 101/101, tool calls inside run-to-run spread. A lead header
  telling agents to trust the shown text gave no gain. [[usage-2026-12-20]]

## 2026-12-19
- Hard evals on a big messy vault (`bench/mess/`): stale notes, questions
  over two notes and other projects, long sessions. The plugin ties no
  plugin on facts (30/30) with half the tool calls (13 vs 25); a sibling
  project recall scope and a once-per-session lead header gave no gain.
  [[hard-evals-2026-12-19]]

## 2026-12-18
- 1.9.1 fixes Codex repeat detection at the hook entry point. Targeted
  reminders now fire for 3 of 3 repeat types, up from 0. [[codex-tool-use]]
- Where the measurable gains stand: facts at ceiling, 0.2 extra tool
  calls a question, plugin text about 3.5% of session tokens, and the
  runs that need a paid key or Codex. [[limits-2026-12-18]]
- Two start-text fixes for extra reads (project folder and note list;
  SL Code named as a fact, not an order) were gated with agents and gave
  no gain past run-to-run spread, so neither was taken.
  [[start-reads-2026-12-18]]
- 1.9.0: the young-vault recall floor below, plus the resume, Codex hooks
  and sorted listings changes of 2026-12-15.
- The tighter recall candidate (26% less recall text) used more tool calls
  than main with agents (35 vs 30), so it was not taken.
  [[recall-sweep-2026-12-15]]
- Recall in a young vault judges how telling a word is on at least 12
  lines (`MIN_TELLING_LINES`), so one-topic prompts get leads: young-vault
  probes 4 to 9 of 10, all sets 64 to 72 of 81, no new noise. New sets
  `mock-young.json` and `law-noise.json` run in `recall-check.mjs`.
  [[recall-floor-2026-12-18]]
- `bench/learn-ab.mjs --generated` marks the mock's Code page as
  tool-written and counts lessons written into it. Opus wrote none there
  with or without a rule against it, so no rule landed.
  [[generated-page-2026-12-18]]
- Removed a stray FUSE copy of the arena note; `.fuse_hidden*` is ignored.
- 1.8.2 reminds Codex to limit tool output and stop once the requested
  behavior is verified. [[codex-tool-use]]
- 1.8.1 finds a unique feature title when word frequency hides every
  match. Three more facts on the alarm and cloud prompts. [[topic-page]]

## 2026-12-15
- `bench/ab.mjs` runs coding tasks: a probe file with `repo` gives each
  run its own clone, rewrites the vault copy to it, and scores the diff
  and a `check` command. First task `ab-arena.json` on Haiku: all pass,
  cost -37%, seconds -43% with the plugin. [[arena-task-ab-2026-12-15]]
- Codex reads `hooks/codex-hooks.json`: start parts as additionalContext
  and a 6,000-token hook output limit, so parts and leads past Codex's
  default 2,500 tokens are not cut to head and tail. [[research-2026-12-15]]
- A resumed or forked session is not sent the start text again while its
  replayed context holds it, and a resume keeps its shown-note record:
  7,227 chars less per resume on the law vault. [[research-2026-12-15]]
- Gate of main against 1.8.0 with agents, 3 reps: facts tie (196/213),
  tool calls -19%, seconds -14%, tokens -1.3%. `agent-ab.mjs claude`
  runs the same test in real Claude Code; not run yet.
  [[agent-ab-2026-12-15]] [[SL Bench]]
- `bench/learn-ab.mjs`: agent test of the learn loop across sessions; a
  fresh session found every lesson the last one left (3/3, main and
  1.8.0). [[learn-ab-2026-12-15]] [[SL Bench]]
- Recall constants swept with agents checking the best point: 26% less
  recall text offline, but fewer facts in agent answers, so the 1.8.0
  values stay. `recall-sweep.mjs --together` compares a set of values.
  [[recall-sweep-2026-12-15]] [[SL Recall]]
- `bench/law-holdout.json`, `bench/mock-holdout.json`: held-out recall
  probes in looser wording, in the default `recall-check.mjs` run (71
  facts: 60 in recall, 65 in context). [[SL Bench]]
- 1.8.0: the recall, session text and learn loop changes below.
- The learn nudge quotes the request and asks the line to start with it;
  a second nudge comes when the line written would not come back for the
  same request. Lessons found by their own question 6/8 to 7/8.
  [[learn-loop-2026-12-15]] [[SL Learn nudge]]
- `bench/mock/`: a mock project and vault for tests on any clone;
  `recall-check.mjs` runs probe files that name a `vault` in a child.
  [[SL Bench]]
- Inside the repo the start text no longer asks to reread the Rules page
  and hub it already holds (4,870 characters). [[SL Session text]]
- Recall sends each note's text once per session; an 18-prompt session
  80,221 to 52,011 recall characters, facts in context 28/29 both.
  [[recall-repeats-2026-12-15]] [[SL Recall]]
- Recall gives no leads into notes the session start loaded whole;
  repeated recall text per fresh prompt 5,206 to 63 characters, same
  facts. [[recall-repeats-2026-12-15]] [[SL Recall]]
- `bench/law-probes.json`: recall probes on this repo's law vault, so
  `recall-check.mjs` runs on any clone; `--session` mode. [[SL Bench]]
- Allow tables on explicit request, including "table" alone. [[SL Session text]], [[behavior-checks]]
- Keep severity and worker IDs visible on repeated log events. [[large-reads]]
- Show repeated timestamped log messages once without dropping events.
  [[large-reads]]
- Separate large reads by source and link each example to the exact call.
  [[large-reads]]
- Startup points plugin work to its own vault from any folder.
  [[SL Session text]], [[plugin-vault-startup]].
- Rank history candidates, build reviewed probes and compare paired costs
  and facts. [[history-profile]]
- Recall added surrounding text (original limits superseded on the Muse branch, see [[SL Recall]]), replacing the ask
  to read 40 lines around each lead. PortsApp A/B vs 15ea2ec: Sonnet
  cost $0.126 to $0.065, Haiku $0.091 to $0.068, turns to 2.75 on both.
  [[Memory/snawys-law/recall-chunks-2026-12-15|recall-chunks-2026-12-15]]
  [[SL Recall]]
- Recall leads ask the session to read about 40 lines around each lead,
  not the whole note. Needs more testing: Sonnet cost -21%, Haiku
  cost +79% with 4x the turns.
  [[Memory/snawys-law/recall-range-2026-12-15|recall-range-2026-12-15]]
  [[SL Recall]]
- The skill keeps each vault note near 250 lines, split by topic past
  that.
- Learn nudge no longer counts vault reads as code reads when the path
  uses forward slashes or another case, nor `skill://` reads or a
  repo's `law-vault/`; a write to a `law-vault/` counts as a vault
  write. Replay on 8 runs: 8 nudges to 5, the 3 dropped all false.
  [[Memory/snawys-law/nudge-fix-2026-12-15|nudge-fix-2026-12-15]]
  [[SL Learn nudge]]
- `bench/ab.mjs --base <checkout>` compares two plugin versions;
  `bench/nudge-replay.mjs` replays the nudge decision of two versions on
  recorded runs. [[SL Bench]]
- 1.7.0: `install-omp.ps1` and `install-omp.sh` install a clone into omp.
  [[SL Code]]
- The law vault: a repo can carry its own vault in `law-vault/`, used by
  sessions working in it; relative `folders:` read from the vault folder,
  `memory:` key names the memory folder. This vault is the plugin's own.
  [[SL Law vault]]
- First A/B run, plugin on vs off, on a hard PortsApp question; the
  harness is now `bench/ab.mjs`, and `bench/` is the folder for the
  plugin's experiments. [[SL Bench]],
  [[Memory/snawys-law/ab-test-2026-12-15|ab-test-2026-12-15]]

## 2026-12-14
- 1.6.1: recall words weighed by how much more the vault uses them than
  everyday English (`lib/english-words.txt`); noise check on chat prompts;
  `recall-check.mjs --explain`. [[SL Recall]]
- 1.6.0: Codex packaging with the vault MCP server (`mcp.codex.json`).
- Rules and project notes loaded as two parts, each under the hook limit.
  [[SL Session text]]
- Lines naming a file that matches the task ranked higher; offline recall
  check; failed model calls left out of bench scores. [[SL Recall]],
  [[SL Bench]]
- The learn nudge: a task that read code is asked once to leave the vault
  line. [[SL Learn nudge]]
- Each prompt gets the vault lines that share its words. [[SL Recall]]
- Statusline badge stamped per session; MCP server reports the package
  version; first bench. [[SL Bench]]
- 1.5.0: the C and C++ rules removed; answering, work and vault rules kept.

## 2026-12-12
- Rule to commit the vault when the user says "done" put back; the skill
  describes the vault layout; package version matches the plugin (1.4.5);
  the omp branch merged.

## 2026-12-09
- 1.4.3: `drop_results` rule deferring to the vault note; each vault
  tool's arguments at the start of its description.
- omp support (`omp/snawys-law.mjs`); session text moved into the law
  manager (`lib/law.mjs`). [[SL Session text]]

## 2026-12-01
- Vault projects found by their `project:` path and hub notes; the vault
  MCP server; vault rules moved into the skill; vault committed on `main`
  when the user says done; vault rules and project notes injected at
  session start (1.3.2). [[SL Vault MCP server]]

## 2026-10-21 and before
- Rules injected once per session instead of every prompt; linter,
  delegation and diff review rules dropped (2026-10-21).
- Workflow rules (2026-09-15); Codex skill packaging and answer rules
  (2026-08-19); hooks run through node so Windows works, first plugin
  (2026-08-12).

## 2026-12-18 (1.8.3)
- Limit Codex reads and repeated previews. [[codex-tool-use]]

## 2026-12-18 (1.8.4)
- Advise Codex about repeats and separate usage from tool text. [[codex-tool-use]]
