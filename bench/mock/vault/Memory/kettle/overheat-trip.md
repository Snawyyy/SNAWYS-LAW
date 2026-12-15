---
description: heater tripped the breaker at 105 C because the sensor lags the water; cutoff lowered to 98 C
---
# Overheat trip

Wiki: [[KT Heating]]

- Symptom: on a full kettle the breaker tripped before the heater stopped.
- Root cause: the temperature sensor reads about 7 C below the water
  (`SENSOR_LAG_C`), so a cutoff at 105 C let the water pass 110 C.
- Fix: `OVERHEAT_C` 105 to 98 in `src/heat.js`; do not raise it again.
