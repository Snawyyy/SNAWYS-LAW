---
folders:
  - ..
memory: Memory/snawys-law
---
# Snawys Law

The snawys-law plugin: makes every Claude Code, Codex and omp session,
subagents included, start from what earlier sessions learned (rules,
project notes, matching vault lines) and leave the vault better than it
found it. Repo: `https://github.com/Snawyyy/SNAWYS-LAW`. Page names start
with `SL `; paths are relative to the repo root.

Memory notes: `Memory\snawys-law\`, index
[[Memory/snawys-law/MEMORY|MEMORY]].

## Start here
- [[SL Rules]] - the working rules: read before any work
- [[SL Updates]] - what changed, by day, newest first
- [[SL Roadmap]] - planned work and known issues
- [[SL Code]] - every file in the repo and its job

## What document is what
| Note | Path | What it holds |
|---|---|---|
| [[SL Rules]] | `SL Rules.md` | Branches, commits, managers, checks, versions |
| [[SL Updates]] | `SL Updates.md` | Changes by day, newest first |
| [[SL Roadmap]] | `SL Roadmap.md` | Planned work and known issues |
| [[SL Code]] | `SL Code.md` | Every file and its job |
| [[SL Session text]] | `Features\SL Session text.md` | Rules and project notes at session start, the 9,500 character parts |
| [[SL Recall]] | `Features\SL Recall.md` | The vault lines given with each prompt, how they are ranked |
| [[SL Learn nudge]] | `Features\SL Learn nudge.md` | The one reminder before stopping to write the vault line |
| [[SL Vault MCP server]] | `Features\SL Vault MCP server.md` | The `vault_*` tools |
| [[SL Law vault]] | `Features\SL Law vault.md` | How a repo carries its own vault (this one) |
| [[SL Bench]] | `Features\SL Bench.md` | Measuring the plugin: recall check, bench, A/B runs |
