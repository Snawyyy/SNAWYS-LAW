---
description: run node's test runner on a folder, not a quoted glob
---
# node-test-runner

Date: 2026-09-01

- `node --test test/` runs every test file; a quoted glob like `"test/*.js"` ran nothing on Node 20.
