# SL Rules

Working rules for the plugin repo: read before any work. The map of the
notes is on the hub, [[Snawys Law]].

## Branches and commits
- No branches, for the plugin or this vault: work and commit straight on
  `main`, pulled fresh first. This overrides the global rule.
- One commit per change. Subject starts with a verb, plain words, no
  conventional prefixes, no attribution lines.
- Plain keyboard punctuation everywhere: no em dash, en dash, curly quotes
  or ellipsis character.
- Notes in this vault go in with the change they describe.
- Make the pr when asked: a PR needs a branch (PR #4 `round5-usage`, #5
  `correction-nudge`). This Windows machine has no `gh`: push the branch,
  then POST to `https://api.github.com/repos/Snawyyy/SNAWYS-LAW/pulls`
  with the token from `git credential fill` (host github.com).

## Code
- No code change and no vault note lands unless it is proven to make the
  plugin better: faster, more accurate, more tasks done, fewer turns or
  tokens, less money spent. Measure before and after with the bench
  (`bench/ab.mjs`, `bench/bench.mjs`, or `bench/recall-check.mjs` for
  recall), put the numbers in a memory note, and link it from the
  commit's [[SL Updates]] line. No gain shown: it does not land.
- Each concern has one manager in `lib/`: `law.mjs` the session text,
  `recall.mjs` the per-prompt leads, `learn.mjs` the stop nudge,
  `vault.mjs` the vault layout on disk. `hooks/snawys.mjs`,
  `omp/snawys-law.mjs` and `mcp/vault-server.mjs` are thin entry points
  that go through them. Put a change in the manager that owns it.
- A behavior change must reach all three hosts: Claude Code
  (`hooks/hooks.json`), Codex (`.codex-plugin/plugin.json`, same hooks) and
  omp (`omp/snawys-law.mjs`, which does the hooks' work).
- Node built-ins only, no packages: the hooks run with whatever node the
  host has.
- Each session text part stays under `PART_BUDGET` (9,500 characters):
  Claude Code shows a hook's text whole only up to 10,000.
- Code style as in `lib/`: named booleans (`const isX = ...; if (isX)`),
  named constants at the top, a header comment per file saying its job.

## Checks
- Every change: `node hooks/snawys.mjs --self-test` and
  `node mcp/vault-server.mjs --self-test`.
- A recall change: `node bench/recall-check.mjs` (no model, a second), and
  `--explain "<prompt>"` to see why a prompt recalls what it does.
- End to end, costs money: `bench/bench.mjs`, and `bench/ab.mjs` for
  plugin on vs off ([[SL Bench]]).
- Experiments and test scripts for the plugin go in `bench/`, never in a
  temp folder; each run's findings go in a memory note.

## Releases
- The version is the same in `package.json`, `.claude-plugin/plugin.json`
  and `.codex-plugin/plugin.json`; bump all three together.
- The README describes every user-visible behavior: change it in the same
  commit as the behavior.
- The installed omp copy is a cache (`~/.omp/plugins/cache/plugins/`
  `snawys-law___snawys-law___<version>`): never edit it, work in a clone,
  and install the clone with `install-omp.ps1` or `install-omp.sh`.

## Keeping the vault
- A change that lands goes in [[SL Updates]], newest first; planned work
  and known issues in [[SL Roadmap]]; a new file gets its line in
  [[SL Code]]; a feature change fixes its page in `Features\`.
- A decision, finding or root cause goes in `Memory\snawys-law\<slug>.md`
  with a line in [[Memory/snawys-law/MEMORY|its MEMORY]], and a
  `Wiki: [[page]]` line.
