# snawys_law

Claude Code, Codex and omp plugin that makes every session, subagents
included, start from what earlier sessions learned and leave the vault
better than it found it.

## What a session gets

Ask for a table, or just say "table", to get one instead of a one-line reply.

- At start, two parts, each kept under 9,500 characters (Claude Code shows
  a hook's text whole only up to 10,000, Codex up to about 2,500 tokens):
  - the rules: answering (main sessions only: a subagent reports to an
    agent, not the user), work and vault rules, and where the vault is;
  - the project: the notes of the vault project that lists the working
    folder (its `* Rules.md` first, then the hub). Notes too long are cut
    with the path of the rest and a request to split them.
  - For work on Snawy's Law itself, startup instructions point to the
    plugin's own `law-vault` even outside the repo, without asking which
    project to use.
- With each prompt, the vault lines that share its words (BM25 over the
  project wiki, its memory folder and `Memory/global`), as `file:line`
  leads (paths relative to the vault, each line's text sent once) followed
  by the note text around them (12 lines each side, up to
  6,000 characters by default), so most answers need no note read at all. A word
  counts by how much more often the vault uses it than everyday English
  does (`lib/english-words.txt`, OpenSubtitles counts from
  [FrequencyWords](https://github.com/hermitdave/FrequencyWords), CC BY-SA
  4.0), so chat like "continue" or "great, go ahead" recalls nothing.
  If no lines qualify, a strong topic word that names a single wiki
  page can still bring up that page, for example "clouds" for "WWW Clouds".
  In small vaults a topic can appear in up to 12 lines and still be
  specific enough to find a lesson from a single keyword.
  Note text a session was already shown is not sent again; its lead
  says so.
- A resumed session (`--resume`, `--continue`, a fork) gets neither start
  part again while its replayed context still holds it, and keeps its
  record of shown note text; a clear or a compaction gets both again.
- By default a task with two or more code reads and no vault write is
  asked once to add the line that would have led it straight there,
  starting with what was asked. If the line it wrote would not come back
  in the leads for that same request, it is asked once to reword it. The
  next session asked the same thing finds that line in its leads.
- The `vault` MCP server (`mcp/vault-server.mjs`, no packages): list
  projects and notes, read a note, a section or its outline, search, find
  backlinks, create a note, append under a heading, replace text. Paths
  cannot leave the vault.
- The `snawys-law` skill: where each kind of note goes, loaded when a
  session writes notes.

### Large logs

In omp, reads of `.log` files and pasted logs show repeated `HH:MM:SS`
messages once in model context. `[=1]` refers to the first message with
that label. Repeats show recognized severity and worker IDs alongside
the label. Timestamps, order and distinct messages stay intact. This
only applies at 10,000 characters or more and at least 10% savings.
The file and saved transcript are unchanged. Use `:raw` for exact text.
Claude Code and Codex can request the same view explicitly with
`node hooks/snawys.mjs log < run.log` from the plugin folder.

The vault is `SNAWYS_VAULT`, else a `law-vault` folder (one holding
`Projects/`) in the working folder or above it, else `~/Vault`. A repo
that carries a `law-vault` keeps what sessions learn about it with its
code: this repo carries one for the plugin itself. A project is
`Projects/<name>.md` or a folder `Projects/<name>/` whose entry note
(`Read_First.md`, else the hub `<name>.md`) names its working folders with
`project: <path>` or a `folders:` list; a relative folder is read from the
vault folder, so `..` is the repo that carries it. Its memory folder is
`memory: <vault path>` when the entry note gives one, else
`Memory/<parent>-<folder>`, named after the working folder.

## Claude Code

```bash
claude --plugin-dir /path/to/snawys_law
```

Or as a marketplace, from a clone of this repo:

```
/plugin marketplace add /path/to/snawys_law
/plugin install snawys_law@snawys-law
```

Hooks: `SessionStart` (rules, project), `UserPromptSubmit` (leads), `Stop`
(the vault line, and a check that the same request finds it),
`SubagentStart` (subagent rules, project).

## Codex

```bash
codex plugin marketplace add /path/to/snawys_law
codex plugin add snawys-law@snawys-law
```

Codex asks the model to inspect only relevant code, batch independent
calls, limit output, test the requested behavior and stop once verified.
Only Codex gets a short reminder every eight calls and targeted advice
after repeated reads, Git checks or polls under 10 seconds. These hints
never block a call.
The session stamp stores short hashes instead of command text.

Codex loads its hooks from `hooks/codex-hooks.json`, which sends the
start parts as `additionalContext` and raises Codex's hook output limit
(about 2,500 tokens by default, past which the model sees only the head
and tail) to 6,000 tokens, so a full start part or set of leads arrives
whole. It runs the vault
server from `mcp.codex.json`, which passes `SNAWYS_VAULT` through. Open
`/hooks` once to trust the plugin's hooks.

## omp

omp loads the same skill and `vault` MCP server. It does not run command
hooks, so `omp/snawys-law.mjs`, an omp extension, does their work: the
session text in the system prompt, the leads as a message with each prompt,
the vault line before the session stops. omp names cannot hold `_`, so the
omp catalog (`.omp-plugin/marketplace.json`) names the plugin `snawys-law`.

```bash
omp plugin marketplace add Snawyyy/SNAWYS-LAW
omp plugin install snawys-law@snawys-law
```

From a clone, `install-omp.ps1` (Windows PowerShell) or `install-omp.sh`
(bash) points the `snawys-law` marketplace at that clone and installs the
plugin from it, replacing an installed copy:

```bash
powershell -ExecutionPolicy Bypass -File install-omp.ps1
bash install-omp.sh
```

### Local Muse in omp

Install once. At each prompt omp selects the profile for the active model.
Sonnet, unknown models, Claude Code and Codex use standard Snawys Law.
`llama.cpp/glimmer`, `muse` and `Muse-Glimmer` model IDs (including version
suffixes) get the Muse coding instructions and vault rules automatically.
Switch models without changing plugins. Do not set a global `--system-prompt`
for Muse: explicit host instructions stay in effect across model switches.

Muse uses up to seven leads, seven lines on each side and 5,000 characters.
Its small-vault threshold is 14 lines. If no lead qualifies it checks
project flags and underscored identifiers. One code read can prompt a
lesson when vault writing is available. Only Muse uses the modes below.

```bash
SNAWYS_MUSE_MODE=ask omp --model llama.cpp/glimmer --thinking medium --tools read
```

Use this for questions. `ask` blocks non-read tool calls and skips
lesson writes even if another tool is offered. For coding, start a new
session in a disposable checkout without `SNAWYS_MUSE_MODE=ask` and
replace `--tools read` with `--tools read,edit --approval-mode always-ask`.
Review edits and run tests independently. These modes are not a sandbox:
read can still access files and URLs. Host tool limits such as `--tools`
continue to apply even if you switch models.

If a reviewer will run the tests and the test files are mounted read-only,
use `SNAWYS_MUSE_MODE=patch` with `--tools read,edit --approval-mode always-ask`.
This mode blocks other tools and skips lesson writes. It tells Muse to stop
after editing and report that tests were not run. It does not restrict
paths: enforce write limits outside omp. Leave the mode unset when Muse
should write or run tests.

When omp offers a direct vault append tool, Muse gets the order of steps
for saving a missing fact. It should read the source and skill first, then
write the question and answer together. With only append permission it
does not get asked to reword a missed lesson by adding a second copy.

To benchmark from the clone on Linux with Node, omp, bubblewrap, prlimit
and local llama.cpp serving `glimmer`:

```bash
for suite in train learn hold audit; do
  node bench/muse.mjs "$suite" . medium
done
```

Use `--muse` with `bench/recall-check.mjs` or `bench/learn-check.mjs`
to measure that profile offline. Without it they measure standard behavior.

Compare `node bench/muse.mjs transfer . medium`
with the same command prefixed by `SNAWYS_MUSE_MODE=patch`. This suite
grades one change per project. Only coding trials use patch mode.
Use `symbols` for read-only questions about command flags and thresholds.
Use `boundaries` to check signed input, zero overrides and null arguments.
On failure `gradingError` reports the changed files or a short diagnostic
from the isolated checks. Treat that output as untrusted text.

Use `toaster` and `fridge` to test a larger vault with stale notes and
overlapping project names. Each suite asks three questions and grades
two source edits. `firstInput` includes cached input on the first turn.
Review answers for stale claims even when the expected value is present.

Use `lessons` for five more missing facts and `known` to check that
already documented answers cause no writes. `skillBeforeWrite` records
whether the skill was supplied before the first append attempt. Inspect
`lessonsAttempted` for repeated or inaccurate entries, not proof of success.

For stock, omit `MUSE_PROMPT` and replace `.` with a trusted main checkout.
Each JSON line records one session, capped at 55 seconds. `correct`
scores a fact or an independently checked patch; `complete` also matters
because an agent may time out after editing. `learned` checks a fresh
recall for the fact, path and symbol together. Review the answers separately
for scope, formatting and claims about testing. The harness gives omp
network access for inference, no shell tool, an empty home and only scratch
writes. Generated code runs separately without a network. No live vault is used.

## Statusline

Statusline badge (green when the plugin is live in this session, red when it
is not), in `settings.json`:

```json
"statusLine": {
  "type": "command",
  "command": "node \"/path/to/snawys_law/hooks/snawys.mjs\" statusline"
}
```

Set `SNAWYS_LAW_STATUSLINE=0` to hide it.

## Check the checker

```bash
node hooks/snawys.mjs --self-test
node mcp/vault-server.mjs --self-test
node bench/recall-check.mjs
node bench/recall-check.mjs --explain "<prompt>"
```

`recall-check.mjs` scores recall alone, without a model: the facts the
leads hold for each question, and chat prompts (`bench/noise.json`) that
must recall nothing or must not pull given unrelated lines. `--explain`
shows each prompt word's topic weight and the best lines with their scores.

`bench/bench.mjs` measures the plugin end to end: it runs headless omp
sessions on questions about a real project (`bench/probes.json`, the held
out `bench/holdout.json`, and `bench/gaps.json` for facts only the code
holds) with a scratch copy of the vault, and reports per question the
facts found, the characters read, tool calls, cost and notes written.
`--chain 3` reruns each question on the vault the last run left, which
shows whether the vault learned.

`bench/ab.mjs` asks the same question with the plugin on and off
(`bench/ab-portsapp.json`) and compares facts found against cost, time,
context size and tool calls. `bench/` is the plugin's folder for its own
experiments and test scripts; their findings go in the law vault.

### Pick tests from local omp history

In omp JS eval, set `url` to the checkout's `file:///.../bench/` URL:

```js
const { analyze, rank } = await import(url + 'history.mjs');
const turns = await analyze(archive, { since: '7d', limit: 20 });
const groups = rank(turns);
print(groups);
```

Read groups separate pastes, web pages, files and other URIs. Match
`example.callId` to the call and result in `archive.messages` for that session.
Defaults to this project, main sessions only. Inspect examples before
calling anything waste. Counts are result characters, not billed tokens.
`turns` also lists the largest prompts by result size, with tool counts.
Select an example, verify its answer independently, and convert it:

```js
const { cases } = await import(url + 'cases.mjs');
const suite = await cases(archive, scratchDir, [{ ...groups[0].example, facts }]);
print(suite);
```

`facts` is an array of expected regex strings. Set `question` on a
selection to rewrite a sensitive or context-dependent prompt. Keep cases
local. Review every question before saving `JSON.stringify(suite)` to a
private file. Only replay safe questions in an isolated disposable project:
`ab.mjs` runs with automatic approvals and costs money.

Run `node bench/ab.mjs --probes <absolute-file> --base <old-checkout>`
then `node bench/compare.mjs <run-folder>/results.json`. Positive savings
mean lower usage. Tokens include cache reads and writes. Missing pairs,
failed runs and lost facts produce a nonzero exit; check individual
regressions even when the overall score improves.

Codex alone aims for 10 calls per change and 1,000 output tokens per call. It skips previews duplicated in vault excerpts after the first match.

Use `node bench/codex-usage.mjs rollout.jsonl` to inspect a local Codex log.
It reports model token totals and ranks returned text by character count.
Only response IDs with usage records count. Tool results have no individual billing data.
