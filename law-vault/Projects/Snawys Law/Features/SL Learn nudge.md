# SL Learn nudge

Before a task stops, one reminder to write the vault line that would have
led it straight to the answer, and one more if that line would not come
back for the same request. `lib/learn.mjs`.

- `needsLesson(calls)`: at least two code reads by default, one code read for Muse, and no vault write. For Muse only, skip the stop reminder if neither a vault write command nor bash is available. Bash can expose MCP commands but does not guarantee the server exists. The reminder returns to the original request. [[muse-agent-bench]]
- `toolKind`: `vault-write` for the `vault_create|append|replace` tools,
  or a file write inside `vaultDir` or any `law-vault/`; `other` for any
  vault tool or path (either slash, any case on Windows), `skill://`
  reads and `law-vault/` paths;
  `code-read` for read, grep, glob, find, lsp, ast_grep, search, or bash
  running rg, grep, cat, sed, head, tail, find, fd, awk, less.
- `stopNudge({ calls, prompt, cwd, sent })` decides, for both hosts:
  `lesson` (`learnNudge(prompt)`) when `needsLesson`; `miss`
  (`recallMissNudge(prompt)`) when the task did write but `lessonFound`
  says none of its new lines (`writtenLines`, 20 characters or more)
  comes back in `projectText` plus `recallText(prompt)` for the same
  request. Both nudges quote the request and ask the line to start with
  it, since recall finds lines by the next prompt's words.
- Each kind once per prompt. Claude Code `Stop` hook (`stop`): the
  prompt is the transcript's last user text that is not meta and not a
  nudge (`isNudgeText`); what was sent is kept in
  `<config>/.snawys-law-recall/<session>.learn.json`; with no record,
  `stop_hook_active` counts as both sent. omp `session_stop` keeps it in
  the extension and returns the text as `additionalContext`.
- Host notices: [[Memory/snawys-law/notices-2026-12-22|notices-2026-12-22]]
- Measure with `node bench/learn-check.mjs` (no model): is each
  `mock-gaps.json` lesson found by its own question, in the old written
  form and in the request form. [[learn-loop-2026-12-15]]
- Cost: about $0.01 a task on Sonnet in the 2026-12-15 A/B run.
- Judge a change with `node bench/nudge-replay.mjs <base> <ab label>`:
  both versions' decision on the same recorded runs.
  [[Memory/snawys-law/nudge-fix-2026-12-15|nudge-fix-2026-12-15]]
lessonWorkflow names a direct vault_append tool in omp outside ask mode. stopNudge skips rewording with canReplace=false: a second append leaves duplicates. Bash may expose replacement commands. [[muse-agent-bench]]
