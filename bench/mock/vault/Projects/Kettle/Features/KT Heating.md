# KT Heating

How hot the water gets and when the heater stops. `src/heat.js`.

- Green tea is heated to 80 C, black and herbal to boiling.
- `shouldCut` stops the heater at `OVERHEAT_C` (98 C) or when the kettle
  is boiling dry. Why 98: [[overheat-trip]].
