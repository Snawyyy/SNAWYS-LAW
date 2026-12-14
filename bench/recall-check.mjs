#!/usr/bin/env node
// Offline recall check: for each probe, how many of its answer facts the
// recall lines alone already hold. No model runs, so it takes a second;
// use it to judge a recall change before spending on bench.mjs.
//
//   node bench/recall-check.mjs [probes.json holdout.json gaps.json]

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recallText } from '../lib/recall.mjs';

const benchDir = dirname(fileURLToPath(import.meta.url));
const files = process.argv.slice(2);
const sets = files.length > 0 ? files : ['probes.json', 'holdout.json', 'gaps.json'];
let found = 0;
let total = 0;
let chars = 0;
let count = 0;
for (const file of sets) {
  const config = JSON.parse(readFileSync(join(benchDir, file), 'utf8'));
  for (const probe of config.probes) {
    const recall = recallText(probe.prompt, config.cwd);
    const hits = probe.facts.map((fact) => new RegExp(fact, 'im').test(recall));
    found += hits.filter(Boolean).length;
    total += hits.length;
    chars += recall.length;
    count += 1;
    console.log(`${probe.id.padEnd(14)} ${hits.map((hit) => (hit ? 'x' : '.')).join('')}`);
  }
}
console.log(`facts in recall: ${found}/${total}, mean recall ${Math.round(chars / count)} chars`);
