# KT Code

Every file in the kettle repo and its job.

- `src/cli.js`: the `kettle` command: `brew`, `heat`, `list`.
- `src/brew.js`: steep times per tea kind (`STEEP_SECONDS`) and
  `steepSeconds(kind, strength)`. [[KT Brewing]]
- `src/heat.js`: water temperature per tea (`TARGET_CELSIUS`,
  `targetCelsius`) and the heater cutoff (`shouldCut`). [[KT Heating]]
- `src/alarm.js`: the ready alarm (`ringTimes`, `snooze`). [[KT Alarm]]
- `src/config.js`: user settings (`loadConfig`, `DEFAULTS`).
- `test/brew.test.js`: steep time tests.
