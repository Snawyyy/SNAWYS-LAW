// The ready alarm: how often it rings and how snooze works.
export const ALARM_REPEAT = 3;
export const ALARM_GAP_SECONDS = 10;
export const SNOOZE_SECONDS = 45;
export const ALARM_SOUND = 'sounds/chime.wav';

export function ringTimes(startSecond) {
  return Array.from({ length: ALARM_REPEAT }, (_, index) => startSecond + index * ALARM_GAP_SECONDS);
}

// Snooze restarts the whole ring series after SNOOZE_SECONDS.
export function snooze(nowSecond) {
  return ringTimes(nowSecond + SNOOZE_SECONDS);
}
