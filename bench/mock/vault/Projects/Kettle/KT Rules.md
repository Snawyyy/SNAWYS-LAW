# KT Rules

- Node built-ins only; ES modules.
- Tests: `node --test test/`. Every change to a timing or temperature
  table gets a test.
- Releases: bump `version` in `package.json`, add a line to [[KT Updates]].
- Never raise `OVERHEAT_C` without reading [[overheat-trip]].
