// Water temperature per tea and the heater cutoff.
export const TARGET_CELSIUS = { green: 80, white: 85, oolong: 90, black: 100, herbal: 100 };
// The kettle sensor reads 7 C below the water.
export const SENSOR_LAG_C = 7;
export const OVERHEAT_C = 98;
export function shouldCut(readingC) {
  return readingC + SENSOR_LAG_C >= OVERHEAT_C + SENSOR_LAG_C;
}
