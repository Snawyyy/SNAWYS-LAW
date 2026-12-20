# SL Code

Every file in the plugin repo and its job. A new file gets its line here.

## Managers (`lib/`)
- `lib/logs.mjs`: `compactLog` labels repeated timestamped messages;
  `logContext` folds eligible reads only in omp's outgoing context.
  `hooks/snawys.mjs log` takes stdin for other hosts. [[large-reads]]
- `lib/law.mjs`: the session text. `rulesText` (answering, work, vault
  rules, the vault path and project names; subagents skip answering),
  `projectText` (the matching project's notes, cut to fit), `sessionText`
  both, `loadedNotes` (the notes the project part holds whole),
  `pluginNotesLine`. `PART_BUDGET` 9,500. [[SL Session text]]
- `lib/recall.mjs`: the per-prompt leads. `recallText`, `recallRanking`
  (for `--explain`), `terms`, `memoryFolderFor`; `notesFor` picks the
  corpus. [[SL Recall]]
- `lib/learn.mjs`: the stop nudges. `stopNudge`, `learnNudge`,
  `recallMissNudge`, `correctionNudge`, `isCorrection`, `lessonFound`,
  `isNudgeText`, `toolKind`, `needsLesson`. [[SL Learn nudge]]
- `lib/vault.mjs`: the vault on disk. `vaultDir` (`carriedVault`),
  `readProjects`, `projectForCwd`, `frontmatterFolders`,
  `frontmatterMemory`, note read, list, search, create, append, replace,
  backlinks; `vaultPath` keeps every path inside the vault.
  [[SL Law vault]]
- `lib/english-words.txt`: everyday English word counts (OpenSubtitles,
  FrequencyWords, CC BY-SA 4.0) for recall's topic weights.

## Entry points
- `hooks/hooks.json`: Claude Code and Codex hooks: `SessionStart`
  (`session-start`, `project`), `UserPromptSubmit` (`prompt`), `Stop`
  (`stop`), `SubagentStart` (`subagent`, `subagent-project`).
- `hooks/snawys.mjs`: the hook commands, the statusline badge, and
  `--self-test` (recall, project cut, carried vault, stop nudge).
- `omp/snawys-law.mjs`: omp extension doing the hooks' work:
  `before_agent_start` adds the session text and the leads, `tool_call`
  counts calls, `session_stop` sends the nudge.
- `mcp/vault-server.mjs`: the `vault_*` MCP server, stdio JSON-RPC, and
  `--self-test`. [[SL Vault MCP server]]

## Rules and skill
- `rules/answering.md`, `rules/work.md`, `rules/vault.md`: the rules text
  `law.mjs` injects.
- `skills/snawys-law/SKILL.md`: where each kind of note goes; loaded when
  a session writes notes. `skills/snawys-law/agents/openai.yaml`: Codex.

## Packaging
- `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`: Claude
  Code. `.codex-plugin/plugin.json`, `.agents/plugins/marketplace.json`,
  `mcp.codex.json`: Codex. `.omp-plugin/marketplace.json`, `package.json`
  (`omp.extensions`): omp, named `snawys-law` (omp names cannot hold `_`).
  `.mcp.json`: the vault server for Claude Code.

## Bench (`bench/`): the plugin's experiments and test scripts
- `history.mjs`: `analyze` and `rank` local omp tool output by prompt.
- `log-replay.mjs`: `replayLogs` checks archived reads against the omp
  context hook and reconstructs every changed log. [[SL Bench]]
- `cases.mjs`: `cases` builds reviewed probes from selected archive entries.
- `compare.mjs`: paired token, cost and fact deltas from `ab.mjs` results.
- `bench.mjs`: headless omp sessions on probes with a scratch vault copy;
  facts, reads, calls, cost, notes written; `--chain`. `dump-prompt.mjs`:
  writes the final system prompt to `SNAWYS_BENCH_DUMP`.
- `recall-check.mjs`: recall alone, no model; `--session`, `--explain`.
- `ab.mjs`: plugin on vs off on the same question, or with `--base
  <checkout>` two plugin versions; facts against cost, time, context,
  calls. `ab-portsapp.json`: its PortsApp question. `ab-arena.json`: a coding
  task on the World Wide Web game (`repo`, `clone`, `check` keys: one
  clone per run, diff and check scored).
- `sim.mjs`: real hooks once per session, then a seeded rule-based
  stand-in agent many times; facts, calls, nudges, tokens, paired arm
  diffs, `--real` calibration against an `agent-ab.mjs` run.
  [[sim-2026-12-20]]
- `nudge-replay.mjs`: two versions' learn nudge decision on the same
  recorded `ab.mjs` runs, no model.
- `learn-ab.mjs`, `learn-tasks.json`: subagent test of the learn loop
  across sessions on the mock project. [[learn-ab-2026-12-15]]
  `--tasks learn-corrections.json`: corrections given mid-conversation (a
  task's `before` exchange), then a fresh session where the rule applies.
- `corrections.mjs`: typed prompts from local Claude Code transcripts;
  `kept` counts detected corrections written down in their turn, `score
  <labels>` scores `isCorrection`. `dupes.mjs`: near-duplicate vault
  lines. [[claude-smart-ideas-2026-12-20]]
- `agent-ab.mjs`: subagent A/B of two plugin trees on the probe files,
  hooks run for real. `recall-sweep.mjs`: one-constant recall sweeps.
- `learn-check.mjs`: on a scratch copy of `mock/`, adds each
  `mock-gaps.json` lesson and checks its own question finds it, and its
  reworded `again` question, in `written`, `request` and `trigger` forms;
  no model.
- `law-probes.json`: questions about this repo's law vault, run on any
  clone; `law-noise.json` chatty follow-ups on it that must recall
  nothing. `mock/`: a mock project (`mock/kettle/`, a tea timer CLI) and its
  vault (`mock/vault/`, project Kettle, memory `Memory/kettle`), so tests
  have a normal project; `mock-probes.json` its questions,
  `mock-gaps.json` facts only its code holds, with lesson lines,
  `mock-young.json` one-topic questions on the young mock vault.
  `mess-build.mjs` builds `mess/`: a big messy vault (four appliance projects
  that share words, stale notes overruled by newer ones, about 2,200 lines)
  with code folders; `mess-toaster.json` and `mess-fridge.json` its hard
  questions, with `wrongFacts` for stale or wrong-project answers. `probes.json`, `holdout.json`, `gaps.json`, `noise.json`: the
  gamedev questions.
  [[SL Bench]]

## Install
- `install-omp.ps1`, `install-omp.sh`: point the `snawys-law` omp
  marketplace at this clone (removing one of the same name first), then
  `omp plugin install snawys-law@snawys-law --force`. The installed copy
  lands in `~/.omp/plugins/cache/plugins/snawys-law___snawys-law___<version>`.
- omp CLI used: `omp plugin marketplace add|remove|update|list` (no help
  subcommand), `omp plugin install <plugin> --force` (`--dry-run` shows
  the version change), `omp plugin list`; installed versions are in
  `~/.omp/plugins/installed_plugins.json`.
- `.gitattributes`: `*.sh` stays LF. With `core.autocrlf` on Windows a
  checked out `.sh` got CRLF and bash failed with `$'\r': command not found`.

## Law vault
- `law-vault/`: this vault. [[SL Law vault]]
