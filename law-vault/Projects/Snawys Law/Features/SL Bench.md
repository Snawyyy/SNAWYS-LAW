# SL Bench

Measuring the plugin.

- `node bench/recall-check.mjs [files]`: recall alone, no model, a second.
  Per probe, how many answer facts the leads hold; `noise.json` chat
  prompts must recall nothing or not pull unrelated lines. `--explain
  "<prompt>" [cwd]` shows word weights and the best lines with scores.
- `node bench/bench.mjs --label <name> [--reps 3] [--model haiku]
  [--only a,b] [--probes holdout.json] [--plugin <checkout>] [--chain N]`:
  headless omp sessions in the probe's `cwd` with this checkout's extension
  and a scratch copy of the vault; records facts found, tool calls (vault,
  code, other), characters read, cost, notes changed. `--chain` reruns each
  probe on the vault the last run left, to see if the vault learned. Runs
  go to `/tmp/snawys-bench/<label>/runs.jsonl`.
- Probes (`probes.json`, held out `holdout.json`, `gaps.json` for facts
  only code holds) point at the author's gamedev project: they run only on
  that machine.
- A/B on vs off (2026-12-15): a separate harness, outside the repo, ran the
  same hard PortsApp question with the plugin (extension, skill, vault MCP,
  scratch vault) and without (`--no-skills --only-mcp none`). Results and
  method: [[Memory/snawys-law/ab-test-2026-12-15|ab-test-2026-12-15]].
- Headless omp flags that matter: `-p --mode json --no-session
  --no-extensions --no-rules --no-context-files --approval-mode yolo
  -e <extension> --max-cost --max-time`; `message_end` events carry
  `usage` (input, output, cacheRead, cacheWrite, cost.total).
