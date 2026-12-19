---
description: every appliance sensor reads low; each project corrects it in its own heat file, no shared library
---
# sensor-lag-pattern

Date: 2026-11-02

- Lags: kettle 7 C, toaster 3 C (thermistor), fridge 1 C, oven 10 C (PT100 probe).
- A shared sensor library was rejected on 2026-11-02: the sensors are different parts with different curves, so each project keeps its own constant.
