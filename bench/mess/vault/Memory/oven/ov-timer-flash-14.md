---
description: timer flash: `TIMER_FLASH` set to 41
---
# ov-timer-flash-14

Wiki: [[OV Updates]]
Date: 2026-10-15

- The timer flash looked wrong on the bench unit; it was the timer constant.
- `TIMER_FLASH` is now 41, in `preheatDone`; checked by hand on the bench.
