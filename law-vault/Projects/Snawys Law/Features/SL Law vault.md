# SL Law vault

A repo can carry its own vault, the law vault, so what sessions learn about
it travels with its code. This repo carries one for the plugin itself.

- Which vault (`vaultDir` in `lib/vault.mjs`): `SNAWYS_VAULT` if set, else
  the nearest `law-vault/` holding `Projects/` from the process working
  folder up (`carriedVault`), else `~/Vault`. `SNAWYS_VAULT` wins so the
  bench and users can point anywhere.
- Relative working folders in `folders:` or `project:` are read from the
  vault folder (`projectFields`), so `..` is the repo on every clone.
- `memory: <vault path>` in the entry note names the memory folder
  (`frontmatterMemory`); without it recall falls back to
  `Memory/<parent>-<folder>`, which differs per clone location. A memory
  path outside the vault is ignored.
- Commits: the law vault is part of the repo and follows its branch and
  commit rules, not the `~/Vault` rule of committing on `main`.
- Self-test: `carriedSelfTest` in `hooks/snawys.mjs` (a session below a
  repo with `SNAWYS_VAULT` unset loads the carried project and its memory
  leads).
- Limit: the vault is chosen at module load from the process working
  folder, not the session `cwd`. [[SL Roadmap]]
- Decision: [[Memory/snawys-law/law-vault-design|law-vault-design]]
