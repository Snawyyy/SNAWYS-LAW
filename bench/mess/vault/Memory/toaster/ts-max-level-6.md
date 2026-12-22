---
description: browning capped at level 6 because the 900 W element overheats at level 7
---
# ts-max-level-6

Wiki: [[TS Updates]]
Date: 2026-10-02

- Level 7 ran the 900 W element past its rating for more than a minute.
- Fix: `MAX_LEVEL` 9 to 6 in `src/brown.js`.
