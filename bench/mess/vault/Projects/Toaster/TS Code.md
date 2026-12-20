# TS Code

Every file in the toaster repo and its job.

- `src/brown.js`: Browning time per level. The 1200 W element allows levels up to 8.
- `src/heat.js`: The thermistor reads 3 C below the element; the reading is corrected first.
- `src/bagel.js`: Bagel mode heats only the inner elements, for the cut side, and runs longer.
- `src/tray.js`: The crumb tray alarm sounds when the tray holds this many grams.
