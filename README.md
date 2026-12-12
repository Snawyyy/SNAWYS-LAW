# snawys_law

Codex skill, Claude Code plugin and omp plugin that enforce Snawy's Law.

## Codex

Install `skills/snawys-law` in the Codex skills directory. Codex loads the
rules automatically for C and C++ work.

```bash
cp -R skills/snawys-law "${CODEX_HOME:-$HOME/.codex}/skills/snawys-law"
```

Install the general answering and multi-part work rules as always-on Codex
instructions:

```bash
cp codex/AGENTS.md "${CODEX_HOME:-$HOME/.codex}/AGENTS.md"
```

The Codex skill provides agent-level enforcement. The Claude plugin below
keeps its product-specific prompt and post-edit hooks.

## Claude Code

- `SessionStart` hook injects the answering and work rules once per session
  (again after a clear or a compaction), and `SubagentStart` hands the same
  rules to each agent. They are not repeated on every prompt: that cost
  context and attention for no gain.
- The same hooks inject the skill, whose vault section says project rules,
  notes and lessons live in one Obsidian vault (`~/Vault`, or
  `SNAWYS_VAULT`), one folder per project under `Projects/`. The hook
  matches the working folder against the `folders:` list or `project:` path
  in each project's entry note (`Read_First.md`, or a folder's hub note plus
  its `* Rules.md`, or a single `Projects/<name>.md`) and injects the
  matching one.
- `vault` MCP server (`mcp/vault-server.mjs`, no packages) gives Claude
  tools to work the vault: list projects and notes, read a note, a section
  or its outline, search every project, find backlinks, create a note,
  append under a heading, replace text. Paths cannot leave the vault.
- `snawys-law` skill carries the vault rules and the C++ design rules.

## Install

```bash
claude --plugin-dir /path/to/snawys_law
```

Or as a marketplace, from a clone of this repo:

```
/plugin marketplace add /path/to/snawys_law
/plugin install snawys_law@snawys-law
```

## omp

omp loads the same skill and `vault` MCP server. It does not run Claude Code
command hooks, so `omp/snawys-law.mjs`, an omp extension, adds the session
text to the system prompt instead, in every session and subagent. omp names
cannot hold `_`, so the omp catalog (`.omp-plugin/marketplace.json`) names
the plugin `snawys-law`.

```bash
omp plugin marketplace add Snawyyy/SNAWYS-LAW
omp plugin install snawys-law@snawys-law
```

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
```
