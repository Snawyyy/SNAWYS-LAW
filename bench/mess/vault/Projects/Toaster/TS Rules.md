# TS Rules

- Node built-ins only; ES modules.
- Tests: `npm test` (it runs `node --test test/`).
- Releases: bump `firmware/VERSION`, then tag `ts-v<version>` ([[release-tags]]).
- Never raise `CUTOFF_C`; read [[ts-crumb-fire]].
