# SL Roadmap

Planned work and known issues. Remove a line when it is done (and add it
to [[SL Updates]]).

## Known issues
- The vault is picked once, at module load, from the process working
  folder (`vaultDir` in `lib/vault.mjs`), not from the session's `cwd`.
  A host that starts the MCP server or the hooks from another folder will
  not see the law vault. Not yet checked for Claude Code and Codex plugin
  MCP servers. [[SL Law vault]]
- The skill names `sync.sh`, `Docs\`, `Global\` and an `Index.md` that
  `sync.sh` rebuilds; the plugin ships no `sync.sh`, so vaults keep
  `Index.md` by hand.
- The bench probes (`bench/*.json`) other than `law-probes.json` point at
  the author's gamedev project (`/mnt/DataVault/gamedev/World_Wide_Web_C`):
  they run only on that machine. [[SL Bench]]

- omp: recall's once-per-session memory is not emptied on compaction (no
  hook for it here), so afterwards "shown earlier" leads need the note
  opened. [[SL Recall]]
- Young vaults: `rank` in `lib/recall.mjs` needs shared words as telling
  as a word in one line in a hundred, which in a vault under 100 lines
  means one line. On the mock vault "Which file handles the alarm?"
  (alarm in about 7 lines) recalls nothing. A floor of 8 lines fixed it
  (facts 32 to 33 of 37, no new noise), 3 and 5 did not; one probe is too
  little to land it. Needs more young-vault probes. [[SL Recall]]

- Write-back can land in a generated page: in the arena task both runs
  edited `WWW Creatures Code`, which `tools/wiki_code_map.py` rewrites,
  so the line is lost on its next run. [[arena-task-ab-2026-12-15]]
  Opus does not do this on the mock (0/3); a rule against it gave no
  gain there. Test it on Haiku with `ab.mjs`. [[generated-page-2026-12-18]]

## Planned
- Model runs (`bench.mjs`, `ab.mjs`) on `law-probes.json`, so the paid
  bench also runs on every clone. [[SL Bench]]
