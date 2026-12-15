# SL Roadmap

Planned work and known issues. Remove a line when it is done (and add it
to [[SL Updates]]).

## Known issues
- Needs more testing: the recall header asking to read 40 lines around
  each lead (`recallText` in `lib/recall.mjs`) cut Sonnet's cost 21% but
  raised Haiku's 79%. More reps and questions before it counts as proven.
  [[Memory/snawys-law/recall-range-2026-12-15|recall-range-2026-12-15]]
- The vault is picked once, at module load, from the process working
  folder (`vaultDir` in `lib/vault.mjs`), not from the session's `cwd`.
  A host that starts the MCP server or the hooks from another folder will
  not see the law vault. Not yet checked for Claude Code and Codex plugin
  MCP servers. [[SL Law vault]]
- The skill names `sync.sh`, `Docs\`, `Global\` and an `Index.md` that
  `sync.sh` rebuilds; the plugin ships no `sync.sh`, so vaults keep
  `Index.md` by hand.
- The bench probes (`bench/*.json`) point at the author's gamedev project
  (`/mnt/DataVault/gamedev/World_Wide_Web_C`): they run only on that
  machine. [[SL Bench]]

## Planned
- Probes about this repo against this vault, so the bench runs on every
  clone. [[SL Bench]]
