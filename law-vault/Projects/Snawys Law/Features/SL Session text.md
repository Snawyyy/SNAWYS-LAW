# SL Session text

What a session starts with, built by `lib/law.mjs` for every host.

- Codex adds the tool use rule at startup. Its PostToolUse hook repeats
  a short reminder every eight calls. `codexReminder` decodes the event
  before `lib/codex-tools.mjs` compares the last eight calls for repeated
  reads, Git checks and short polls. [[codex-tool-use]]
- Two parts, each under `PART_BUDGET` (9,500 characters): Claude Code
  shows a hook's text whole only up to 10,000 characters, Codex up to about
  2,500 tokens; past that the model gets a short preview.
- Rules part (`rulesText`): `rules/answering.md` (main sessions only, a
  subagent reports to an agent), `rules/work.md`, `rules/vault.md`, then
  `Vault: <vaultDir>. Projects: <names>.` For plugin work in any folder,
  `rulesText` points to the bundled [[SL Rules]], [[Snawys Law]] and
  [[SL Code]] under `pluginRoot`, bypassing the project question; when
  the session's project is the plugin and its notes load whole
  (`pluginNotesLine`, given the session `cwd`), it points only to
  [[SL Code]], since asking to read the loaded notes doubled about 4,900
  characters in context. [[recall-repeats-2026-12-15]] Wording it as a
  fact, and naming the project folder and its notes, gave no measured
  drop in tool calls. [[start-reads-2026-12-18]]
- Project part (`projectText`): the project whose working folder holds the
  session `cwd` (deepest folder wins, `projectForCwd`), as its
  `* Rules.md` pages then its hub (or `Read_First.md`). Too long: cut at a
  line with a notice naming the files and asking to split the note. No
  match: ask which project or offer a new one except for plugin work.
- Claude Code and Codex: `SessionStart` runs `session-start` then
  `project`; subagents get `subagent` and `subagent-project`. omp:
  `before_agent_start` appends `sessionText` to the system prompt once per
  session.
- The skill is not injected; sessions load it when they write notes.
- `rules/answering.md` lets an explicit table request, including "table"
  alone, override the one-line and yes/no limits for that reply only.
One plugin for Sonnet and Muse: lib/profiles.mjs profileFor uses ctx.model per prompt. Sonnet, unrecognized models and non-omp hosts use the original rules. Only Muse gets rules/muse-vault.md and omp/muse.md automatically. Host prompts stay intact. Switching profiles resets recall and replaces the active rules. SNAWYS_MUSE_MODE only affects Muse. [[muse-agent-bench]]
In omp, SNAWYS_MUSE_MODE=ask with --tools read is for lookups only. The tool_call hook rejects any non-read tool in this mode, and session_stop skips lessons. This is not file or network isolation.
SNAWYS_MUSE_MODE=patch in omp/snawys-law.mjs is for externally tested source edits. before_agent_start assigns testing to the reviewer after project rules, tool_call allows read and edit only, session_stop skips vault writes. Enforce read-only test paths outside omp. [[muse-agent-bench]]
