# SL Roadmap

Planned work and known issues. Remove a line when it is done (and add it
to [[SL Updates]]).

## Known issues
- Lets try each and measure it: the recall-miss nudge (`recallMissNudge`
  via `lessonFound` in `lib/learn.mjs`) fires even when the request recalls
  nothing at all ("lets try each and measure it": only "measure" weighs, in
  25 of about 1,300 lines, under `TELLING_SHARE`), so no rewording can pass
  and the turn is wasted. Skip it when `recallText` of the request is empty.
  [[claude-smart-ideas-2026-12-20]]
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
- Write-back can land in a generated page: in the arena task both runs
  edited `WWW Creatures Code`, which `tools/wiki_code_map.py` rewrites,
  so the line is lost on its next run. [[arena-task-ab-2026-12-15]]
  Opus does not do this on the mock (0/3); a rule against it gave no
  gain there. Test it on Haiku with `ab.mjs`. [[generated-page-2026-12-18]]

## Planned
- From the 2026-12-15 research ([[research-2026-12-15]]), each to be
  measured with agents first: a shorter session start text (a 2026 study
  found context files add 20-23% cost for no gain; here all plugin text
  is about 3.5% of a session, [[limits-2026-12-18]]); the nudge worded
  as background facts, not orders (the SL Code line gave no gain,
  [[start-reads-2026-12-18]]). Lessons with a when-it-applies trigger and
  merging near-duplicates were measured with no gain
  ([[claude-smart-ideas-2026-12-20]]).
- Test it later on a local model: the correction nudge (PR #5) helps
  where a model keeps no corrections unasked (Haiku 0/3), ties on Sonnet;
  run `learn-ab.mjs --tasks learn-corrections.json` on the local model.
  [[claude-smart-ideas-2026-12-20]]
- `isCorrection` catches half the corrections held out (5/10); widen it
  only with a fresh labelled sample, scored on its held-out half.
  [[claude-smart-ideas-2026-12-20]]
- Model runs (`bench.mjs`, `ab.mjs`) on `law-probes.json`, so the paid
  bench also runs on every clone. [[SL Bench]]
