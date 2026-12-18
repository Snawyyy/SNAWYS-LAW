# SL Vault MCP server

`mcp/vault-server.mjs`: stdio, newline-delimited JSON-RPC, no packages.
Every tool is a thin call into `lib/vault.mjs`.

- Tools: `vault_projects(cwd?)`, `vault_list(project?, folder?)`,
  `vault_read(note, project?, section?, outline?)`,
  `vault_search(query, project?, regex?, limit?)`,
  `vault_backlinks(note, project?)`, `vault_create(path, content,
  project?)` (refuses to overwrite), `vault_append(note, text, project?,
  section?)`, `vault_replace(note, old, new, project?)` (old must appear
  once).
- Each tool's arguments open its description, so hosts that show only the
  description still show them.
- Paths cannot leave the vault: every path goes through `vaultPath`.
- `vault_projects` prints `vault: <vaultDir>` first: the quick way to see
  which vault (law vault or `~/Vault`) a session got.
- Wiring: `.mcp.json` (Claude Code), `mcp.codex.json` (Codex, passes
  `SNAWYS_VAULT`), omp loads `.mcp.json` from the plugin.
- `node mcp/vault-server.mjs --self-test` drives a scratch vault through
  the protocol.
- Codex starts the bundled server in the plugin cache (`cwd` in
  `mcp.codex.json`). With no SNAWYS_VAULT it finds the plugin's own vault.
  For a local checkout, set `[mcp_servers.vault]` in Codex config to run
  node with the absolute path to `mcp/vault-server.mjs` and
  `env_vars = ["SNAWYS_VAULT"]`. Omit cwd so it starts in the session
  folder. Point ~/Vault at the shared vault for projects without a
  carried vault. Check `vault_projects` in a fresh session.
