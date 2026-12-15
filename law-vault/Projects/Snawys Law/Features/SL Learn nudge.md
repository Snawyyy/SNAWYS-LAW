# SL Learn nudge

Before a task stops, one reminder to write the vault line that would have
led it straight to the answer. `lib/learn.mjs`.

- `needsLesson(calls)`: at least `MIN_CODE_READS` (2) code reads and no
  vault write in the task's tool calls.
- `toolKind`: `vault-write` for the `vault_create|append|replace` tools,
  or a file write inside `vaultDir` or any `law-vault/`; `other` for any
  vault tool or path (either slash, any case on Windows), `skill://`
  reads and `law-vault/` paths;
  `code-read` for read, grep, glob, find, lsp, ast_grep, search, or bash
  running rg, grep, cat, sed, head, tail, find, fd, awk, less.
- Sent once per task: Claude Code `Stop` hook (`stop`, skipped when
  `stop_hook_active`), omp `session_stop` returning `LEARN_NUDGE`.
- Cost: about $0.01 a task on Sonnet in the 2026-12-15 A/B run.
- Judge a change with `node bench/nudge-replay.mjs <base> <ab label>`:
  both versions' decision on the same recorded runs.
  [[Memory/snawys-law/nudge-fix-2026-12-15|nudge-fix-2026-12-15]]
