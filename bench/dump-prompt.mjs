// Bench helper extension: writes the session's final system prompt to the
// file named by SNAWYS_BENCH_DUMP, once, after the first agent turn starts.
// Loaded only by bench/bench.mjs (`omp -e`), never by the plugin.

import { writeFileSync } from 'node:fs';

export default function dumpPrompt(pi) {
  const target = process.env.SNAWYS_BENCH_DUMP;
  let isDumped = false;
  pi.on('turn_start', (_event, ctx) => {
    const isPending = Boolean(target) && !isDumped;
    if (!isPending) {
      return;
    }
    isDumped = true;
    writeFileSync(target, String(ctx.getSystemPrompt()));
  });
}
