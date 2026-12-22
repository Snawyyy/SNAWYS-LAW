---
description: door stayed locked after self-clean; release now at 280 C with hysteresis
---
# ov-lock-stuck

Wiki: [[OV Updates]]
Date: 2026-11-08

- The release check used one threshold (300 C), so the lock chattered and then stuck when the reading hovered at 300.
- Fix: release at `LOCK_RELEASE_C` 280 C, lock at 300 C: hysteresis of 20 C.
