---
description: snooze rang once instead of the whole ring series; snooze now calls ringTimes
---
# Snooze series

Wiki: [[KT Alarm]]

- Bug: after snooze the alarm rang a single time and went quiet.
- Cause: `snooze` returned one ring time, not the series.
- Fix: `snooze` returns `ringTimes(now + SNOOZE_SECONDS)`.
