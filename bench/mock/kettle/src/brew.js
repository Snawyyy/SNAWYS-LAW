// Steep times per tea kind, and how strength changes them.
export const STEEP_SECONDS = { green: 120, black: 240, oolong: 180, herbal: 300, white: 150 };
// A strong brew steeps this much longer; a mild one this much shorter.
export const STRONG_EXTRA_SECONDS = 60;
export const MILD_LESS_SECONDS = 30;

export function steepSeconds(kind, strength = 'normal') {
  const base = STEEP_SECONDS[kind];
  if (base === undefined) {
    throw new Error(`unknown tea: ${kind}`);
  }
  if (strength === 'strong') {
    return base + STRONG_EXTRA_SECONDS;
  }
  if (strength === 'mild') {
    return Math.max(30, base - MILD_LESS_SECONDS);
  }
  return base;
}
