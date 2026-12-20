// Every temperature in the log is in tenths of a degree, as temp_dC.
export function logLine(name, celsius) {
  return `${name} temp_dC=${Math.round(celsius * 10)}`;
}
