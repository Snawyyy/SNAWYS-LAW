# Mock project for the bench

A made-up project and its vault, so the bench has a normal (non-plugin)
project on every clone: the plugin needs a vault project that lists the
working folder.

- `kettle/`: Kettle, a tea kettle timer CLI. Never run; only read.
- `vault/`: a `~/Vault`-style vault holding the Kettle project wiki
  (`Projects/Kettle/`), its memory folder (`Memory/kettle/`) and
  `Memory/global/`. The hub lists `../kettle` as the working folder.
- `../mock-probes.json`: recall probes on it; `../mock-gaps.json`: facts
  only the code holds, each with the lesson line a session would write,
  for `learn-check.mjs`.

Point a session at it with `SNAWYS_VAULT=<this folder>/vault`, working in
`kettle/`.
