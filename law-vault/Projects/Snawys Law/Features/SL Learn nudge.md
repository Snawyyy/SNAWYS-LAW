# SL Learn nudge

Before a task stops, one reminder to write the vault line that would have
led it straight to the answer. `lib/learn.mjs`.

- `needsLesson(calls)`: at least `MIN_CODE_READS` (2) code reads and no
  vault write in the task's tool calls.
- `toolKind`: `vault-write` for the `vault_create|append|replace` tools,
  or a file write inside `vaultDir`; `other` for any vault tool or path;
  `code-read` for read, grep, glob, find, lsp, ast_grep, search, or bash
  running rg, grep, cat, sed, head, tail, find, fd, awk, less.
- Sent once per task: Claude Code `Stop` hook (`stop`, skipped when
  `stop_hook_active`), omp `session_stop` returning `LEARN_NUDGE`.
- Cost: about $0.01 a task on Sonnet in the 2026-12-15 A/B run.
- Known issue: on Windows a bash command naming the vault with forward
  slashes counts as a code read. [[SL Roadmap]]
