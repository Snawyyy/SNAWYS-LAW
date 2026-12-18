// The thermistor reads 3 C below the element; the reading is corrected first.
export const THERMISTOR_LAG_C = 3;
export const CUTOFF_C = 240;
export function shouldCut(readingC) {
  return readingC + THERMISTOR_LAG_C >= CUTOFF_C;
}
