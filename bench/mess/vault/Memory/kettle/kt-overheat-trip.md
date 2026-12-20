---
description: heater tripped the breaker at 105 C because the sensor lags 7 C; cutoff lowered to 98 C
---
# kt-overheat-trip

Wiki: [[KT Updates]]
Date: 2026-11-30

- Root cause: the sensor reads about 7 C below the water, so a 105 C cutoff let the water pass 110 C.
- Fix: `OVERHEAT_C` 105 to 98 in `src/heat.js`.
