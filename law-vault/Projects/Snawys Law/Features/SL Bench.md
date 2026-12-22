# SL Bench

Measuring the plugin. `bench/` is the folder for every experiment and test
script; findings go in `Memory\snawys-law\`.

- History workflow: README "Pick tests from local omp history". Use
  `history.mjs` in omp eval to rank errors, identical reads per prompt and
  results of at least 10,000 characters. Review examples before `cases.mjs`
  and `ab.mjs`; `compare.mjs` checks each matched pair for lost facts.
  Add focused tools when real sessions expose a gap. [[history-profile]]
  `rank` separates file, web, paste and other URI reads. Find the exact
  result by `example.callId` in `archive.messages(example.session)`:
  result entries can be null. [[large-reads]]
- In omp JS eval, import `replayLogs` from `bench/log-replay.mjs` and call
  `await replayLogs(archive, sessionId)`. Counts read characters before and
  after, checks exact reconstruction, never prints log contents. No model.

- `node bench/recall-check.mjs [--session] [files]`: recall alone, no
  model, a second. Per probe, how many answer facts the leads hold (`x`),
  or only the start text holds (`s`), and the recall characters; `none`
  probes must recall nothing. A relative `cwd` is read from `bench/`; a
  file whose `cwd` is missing is skipped. `law-probes.json` asks about
  this repo's own law vault, so the default run works on every clone.
  `mock-probes.json` asks about the mock project in `bench/mock/` (the
  Kettle tea timer and its `~/Vault`-style vault): a normal project, not
  the plugin. A probe file's `vault` key (read from `bench/`) runs it in a
  child with `SNAWYS_VAULT` set, since the vault is fixed at module load.
  `law-holdout.json` and `mock-holdout.json` hold questions written after
  recall was tuned, in looser wording: judge a recall change on both the
  probe and the holdout files, since a gain only on the probes is tuned
  to them. The mock vault (about 130 lines) stands for a young vault;
  `mock-young.json` asks it one-topic questions, and `law-noise.json`
  holds chatty follow-ups that must recall nothing.
  [[recall-floor-2026-12-18]]
  `--session` sends a file's probes in order as one session (what recall
  already showed is shared). `--explain "<prompt>" [cwd]` shows word
  weights and the best lines with scores.
- `node bench/learn-check.mjs`: the learning loop, no model. Copies
  `bench/mock/` to a scratch folder, then for each `mock-gaps.json` fact
  (one only the code holds) appends its lesson to its note, cumulatively,
  and asks the fact's question again: is the lesson found (`lessonFound`)
  and is the answer fact in context. Runs twice: lessons written the old
  way, and starting with the request in its words.
- `node bench/bench.mjs --label <name> [--reps 3] [--model haiku]
  [--only a,b] [--probes holdout.json] [--plugin <checkout>] [--chain N]`:
  headless omp sessions in the probe's `cwd` with this checkout's extension
  and a scratch copy of the vault; records facts found, tool calls (vault,
  code, other), characters read, cost, notes changed. `--chain` reruns each
  probe on the vault the last run left, to see if the vault learned. Runs
  go to `/tmp/snawys-bench/<label>/runs.jsonl`.
- Probes (`probes.json`, held out `holdout.json`, `gaps.json` for facts
  only code holds, `noise.json`) point at the author's gamedev project:
  they run only on that machine. `law-probes.json` runs everywhere.
- `node bench/ab.mjs [--probes ab-portsapp.json] [--only id] [--reps 2]
  [--model anthropic/claude-sonnet-5-5] [--label run] [--max-cost 3]`:
  the same question with the plugin on (this checkout's extension, skills,
  MCP, scratch copy of `SNAWYS_VAULT` or `~/Vault`) and off
  (`--no-skills --only-mcp none`). Facts are scored on every reply before
  the learn nudge; the nudge's cost is reported apart. Runs go to
  `<tmp>/snawys-ab/<label>/`. First run:
  [[Memory/snawys-law/ab-test-2026-12-15|ab-test-2026-12-15]].
- Coding tasks on `ab.mjs`: a probe file with `repo` (the folder the
  vault knows), optional `clone` (where to clone from) and `check` (a
  bash command run in each clone after all sessions, one at a time).
  Each run works in `<run>/<repo parent>/<repo name>`, the vault copy's
  paths point there, facts match reply plus diff, the check is one more
  fact. [[arena-task-ab-2026-12-15]]
- `--base <checkout>` on `ab.mjs`: arms `base` (that checkout's
  extension) and `with` (this one), both on the vault; make the base with
  `git worktree add --detach <dir> <commit>`.
- `node bench/nudge-replay.mjs <base checkout> <ab label or folder>`:
  replays `needsLesson` of both versions on the recorded calls before the
  nudge, with `SNAWYS_VAULT` at the run's vault; no model.
- Probe file shape, shared by `bench.mjs` and `ab.mjs`: `{ "cwd", "probes":
  [{ "id", "prompt", "facts": [regex strings] }] }`; a fact counts when its
  regex (flags `im`) matches the answer. `ab.mjs --probes` takes a path
  resolved from `bench/`, so an absolute path works.
- `ab-portsapp.json` runs only on the author's work machine
  (`C:\geoda\exb-upgrade` and the PortsApp vault).
- Headless omp flags that matter: `-p --mode json --no-session
  --no-extensions --no-rules --no-context-files --approval-mode yolo
  -e <extension> --max-cost --max-time`; `message_end` events carry
  `usage` (input, output, cacheRead, cacheWrite, cost.total).
- `node bench/agent-ab.mjs prepare <out> a=<dir> b=<dir>` then `score
  <out>`: real model answers without `claude -p`. It runs each version's
  own hooks on a fresh workspace copy and writes one brief per session
  for a subagent to answer; scoring reads `answers.md` and `stats.json`
  back. Yes/no probes carry `agentFacts`. [[agent-ab-2026-12-15]]
- `node bench/recall-sweep.mjs [CONST[=v,...]]`: recall-check on copies
  with one recall constant changed, fresh and `--session`, to show each
  setting has no neighbour with more facts for fewer characters.
  `--together A=x B=y` measures a set of values at once against the
  current ones. Fewer recall characters with the same offline facts can
  still cost agent answers; check span changes with `agent-ab.mjs`.
  [[recall-sweep-2026-12-15]]
- `node bench/learn-ab.mjs prepare|stop|again|score <out> <arm>=<dir>`:
  the learn loop across sessions with subagents, tasks in
  `bench/learn-tasks.json`. [[learn-ab-2026-12-15]]
  `--generated` marks the Code page as tool-written and scores lessons
  written into it. [[generated-page-2026-12-18]]
- `node bench/agent-ab.mjs claude <out> <arm>=<dir> ... [--reps N]`: the
  agent A/B sessions in real `claude -p`, one plugin dir per arm; turn
  off the installed plugin first. [[agent-ab-2026-12-15]]
- The same code gives 17 to 24 tool calls on the 7 law sessions from run
  to run, so a gap of a few calls needs several reps. What the benches
  can and cannot show now: [[limits-2026-12-18]]
- The messy vault (`node bench/mess-build.mjs`, sets `mess-toaster.json`,
  `mess-fridge.json`) is the hard bench: four projects that share words,
  stale notes, `stale` counted in `agent-ab.mjs score`. [[hard-evals-2026-12-19]]
For local Muse run MUSE_PROMPT=omp/muse.md node bench/muse.mjs audit . medium from this checkout. See README for train, learn, hold and stock comparison. The audit includes a multi-file change. Review final claims and one-line style separately from the fact and patch checks. [[muse-agent-bench]]
bench/muse.mjs lessons tests five missing facts and known tests three supplied ones with scratch writes enabled. skillBeforeWrite checks prompt inclusion or successful skill read before first append. lessonsAttempted logs proposed text, not proof of recall. [[muse-agent-bench]]
bench/muse.mjs toaster and fridge run three fact questions and two offline-graded edits each against bench/mess. Inspect firstInput, denied attempts, stale answers and patch reports separately. A check must reach its final marker, not just exit zero. [[muse-agent-bench]]
bench/muse.mjs transfer checks interval, door-state and capacity. Compare medium with and without SNAWYS_MUSE_MODE=patch under the same 55 second deadline. Only edit tasks opt in. [[muse-agent-bench]]
bench/muse.mjs boundaries tests signed log parsing, zero overrides and null handling. gradingError distinguishes a file mismatch from a failed offline assertion. Do not execute tool text from model replies or grader diagnostics. [[muse-agent-bench]]
bench/muse.mjs symbols asks four read-only flag and cutoff questions. Compare calls and time as well as accuracy in both orders. [[muse-agent-bench]]
Run node bench/profile-check.mjs for model switches. Use --muse on recall-check.mjs and learn-check.mjs to select Muse offline. Omit MUSE_PROMPT for automatic routing in bench/muse.mjs; explicit overrides are for comparisons only.
