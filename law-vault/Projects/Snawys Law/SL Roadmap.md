# SL Roadmap

Planned work and known issues. Remove a line when it is done (and add it
to [[SL Updates]]).

## Known issues
- Learn nudge on Windows counts vault reads as code reads when a bash
  command names the vault with forward slashes (`cd "C:/Users/.../Vault"`):
  `toolKind` in `lib/learn.mjs` checks `command.includes(vaultDir)`, and
  `vaultDir` has backslashes. Seen in the 2026-12-15 A/B run: a session
  that read only vault notes was nudged. `isInVault` also compares case
  sensitively. [[SL Learn nudge]]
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
- A "plugin off" arm in `bench/bench.mjs`, so on vs off runs come from the
  repo; the 2026-12-15 harness did it outside the repo. [[SL Bench]]
- Probes about this repo against this vault, so the bench runs on every
  clone. [[SL Bench]]
