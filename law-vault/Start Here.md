# Start Here

The law vault: the snawys-law plugin's own vault, kept in the plugin repo
so what sessions learn about the plugin travels with its code. A session
working anywhere in the repo uses this vault instead of `~/Vault` (unless
`SNAWYS_VAULT` is set): `carriedVault` in `lib/vault.mjs` finds the nearest
`law-vault/` holding `Projects/`, from the working folder up.

## Layout
- [[Index]]: the projects in this vault.
- `Projects\Snawys Law\`: the plugin's wiki. The hub [[Snawys Law]] lists
  the working folder as `..` (the repo, read from the vault folder) and the
  memory folder as `memory: Memory/snawys-law`. Page names start with `SL `.
  [[SL Rules]] the rules, [[SL Updates]] the changes by day,
  [[SL Roadmap]] planned work and known issues, [[SL Code]] every file;
  one page per feature in `Features\`.
- `Memory\snawys-law\`: memory notes of the plugin (decisions, findings,
  root causes), index [[Memory/snawys-law/MEMORY|MEMORY]].
- `Memory\global\`: lessons for every project. Lessons that hold beyond
  this repo belong in the user's own vault too.

## Keeping it
- It is part of the plugin repo: notes are committed with the repo's rules
  (a branch per change, one commit per change), not straight on `main`.
- Paths in notes are relative to the repo root unless they say otherwise,
  so they hold on every clone. A machine-specific path is marked as such.
