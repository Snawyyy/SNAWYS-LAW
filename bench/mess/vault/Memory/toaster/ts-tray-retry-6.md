---
description: tray retry: `TRAY_RETRY` set to 20
---
# ts-tray-retry-6

Wiki: [[TS Updates]]
Date: 2026-10-07

- The tray retry looked wrong on the bench unit; it was the slot constant.
- `TRAY_RETRY` is now 20, in `isTrayFull`; checked by hand on the bench.
