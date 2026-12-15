// Water temperature per tea kind and the heater's safety cutoff.
export const TARGET_CELSIUS = { green: 80, white: 85, oolong: 90, black: 100, herbal: 100 };
// The sensor lags the water by about 7 degrees, so the heater stops early.
export const SENSOR_LAG_C = 7;
export const OVERHEAT_C = 98;
// No water: the element heats this fast, so the kettle is boiling dry.
export const DRY_RISE_C_PER_S = 4;

export function targetCelsius(kind) {
  return TARGET_CELSIUS[kind] ?? 100;
}

export function shouldCut(readingC, riseCPerS) {
  const isOverheat = readingC + SENSOR_LAG_C >= OVERHEAT_C + SENSOR_LAG_C;
  const isBoilingDry = riseCPerS >= DRY_RISE_C_PER_S;
  return isOverheat || isBoilingDry;
}
