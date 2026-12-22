export const STEEP_SECONDS = { green: 120, black: 240, oolong: 180, herbal: 300, white: 150 };
export function steepSeconds(kind) {
  return STEEP_SECONDS[kind];
}
