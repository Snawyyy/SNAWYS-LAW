// The crumb tray alarm sounds when the tray holds this many grams.
export const TRAY_FULL_GRAMS = 40;
export function isTrayFull(grams) {
  return grams >= TRAY_FULL_GRAMS;
}
