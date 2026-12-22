# KT Heating

How hot the water gets and when the heater stops. `src/heat.js`.
- Green tea 80 C, black and herbal to boiling.
- `OVERHEAT_C` is 98 C; the sensor lags the water by 7 C (`SENSOR_LAG_C`). Why: [[kt-overheat-trip]].
