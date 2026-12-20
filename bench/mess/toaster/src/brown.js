// Browning time per level. The 1200 W element allows levels up to 8.
export const MAX_LEVEL = 8;
export const BASE_SECONDS = 40;
export const SECONDS_PER_LEVEL = 20;
// Frozen bread toasts this much longer.
export const FROZEN_EXTRA_SECONDS = 40;
export function brownSeconds(level, frozen = false) {
  const capped = Math.min(Math.max(level, 1), MAX_LEVEL);
  return BASE_SECONDS + capped * SECONDS_PER_LEVEL + (frozen ? FROZEN_EXTRA_SECONDS : 0);
}
