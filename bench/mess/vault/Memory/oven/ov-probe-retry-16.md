---
description: probe retry: `PROBE_RETRY` set to 87
---
# ov-probe-retry-16

Wiki: [[OV Updates]]
Date: 2026-08-17

- The probe retry looked wrong on the bench unit; it was the lock wire.
- `PROBE_RETRY` is now 87, in `preheatDone`; checked by hand on the bench.
