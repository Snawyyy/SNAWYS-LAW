// User settings: ~/.kettlerc as JSON, merged over the defaults.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const CONFIG_PATH = join(homedir(), '.kettlerc');
export const DEFAULTS = { kind: 'black', strength: 'normal', units: 'celsius', quiet: false };

export function loadConfig() {
  try {
    return { ...DEFAULTS, ...JSON.parse(readFileSync(CONFIG_PATH, 'utf8')) };
  } catch {
    return { ...DEFAULTS };
  }
}
