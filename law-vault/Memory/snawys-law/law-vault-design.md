---
description: the law vault, a vault carried in the repo; found by folder name law-vault, SNAWYS_VAULT wins, memory key in the hub
---
# Law vault design (2026-12-15)

Wiki: [[SL Law vault]]

- The user's ask: a standalone vault inside the plugin repo, called the
  law vault, so work and learning on the plugin travel with the plugin.
- Found by name: `carriedVault` in `lib/vault.mjs` takes the nearest
  `law-vault/` holding `Projects/` from the working folder up. Any repo can
  carry one; a stray folder without `Projects/` is not taken.
- `SNAWYS_VAULT` still wins over the carried vault: the bench and the
  self-tests point sessions at scratch vaults with it. A user who sets it
  globally will not see a carried vault.
- Relative `folders:` are read from the vault folder, so the hub lists
  `..` and matches on any clone path.
- `memory:` in the hub exists because `memoryFolderFor` names the memory
  folder after the working folder's parent (`Downloads-SNAWYS-LAW` on one
  machine, something else on the next), which cannot travel.
- On this machine (2026-12-15) the working clone is
  `C:\Users\eitan_k\Downloads\SNAWYS-LAW`; `C:\Users\eitan_k\Documents\SNAWYS-LAW`
  is an old clone at 1.4.3.
