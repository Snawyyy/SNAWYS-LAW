#!/usr/bin/env node
// Offline recall check: for each probe, how many of its answer facts the
// recall lines alone already hold, and whether lines that share only common
// words stay out (`none`, `exclude`). No model runs, so it takes a second;
// use it to judge a recall change before spending on bench.mjs.
// --explain shows why a prompt recalls what it does: each word's topic
// weight and the best lines with their scores, those under the floor marked.
//
//   node bench/recall-check.mjs [probes.json holdout.json gaps.json noise.json]
//   node bench/recall-check.mjs --explain "<prompt>" [cwd]

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recallText, recallRanking } from '../lib/recall.mjs';

const EXPLAIN_LINES = 15;
const benchDir = dirname(fileURLToPath(import.meta.url));
const files = process.argv.slice(2);
if (files[0] === '--explain') {
  const cwd = files[2] || JSON.parse(readFileSync(join(benchDir, 'probes.json'), 'utf8')).cwd;
  const { weights, ranked, floor } = recallRanking(files[1], cwd);
  console.log([...weights].map(([word, weight]) => `${word} ${weight.toFixed(2)}`).join(', '));
  for (const { line, score, shared, evidence } of ranked.slice(0, EXPLAIN_LINES)) {
    const mark = score < floor ? '-' : '+';
    const numbers = `${score.toFixed(2)} topic ${shared.toFixed(2)} evidence ${evidence.toFixed(1)}`;
    console.log(`${mark} ${numbers} ${line.path}:${line.number}: ${line.text.slice(0, 100)}`);
  }
  process.exit(0);
}
const sets = files.length > 0 ? files : ['probes.json', 'holdout.json', 'gaps.json', 'noise.json'];
let found = 0;
let total = 0;
let noisy = 0;
let chars = 0;
let count = 0;
for (const file of sets) {
  const config = JSON.parse(readFileSync(join(benchDir, file), 'utf8'));
  for (const probe of config.probes) {
    const recall = recallText(probe.prompt, config.cwd);
    const hits = (probe.facts || []).map((fact) => new RegExp(fact, 'im').test(recall));
    const leaks = (probe.exclude || []).filter((line) => recall.includes(line));
    const isNoisy = (probe.none && recall !== '') || leaks.length > 0;
    found += hits.filter(Boolean).length;
    total += hits.length;
    noisy += isNoisy ? 1 : 0;
    chars += recall.length;
    count += 1;
    const lineCount = recall === '' ? 0 : recall.trim().split('\n').length - 1;
    const verdict = isNoisy ? `  NOISE ${leaks.join(' | ') || `${lineCount} lines`}` : '';
    console.log(`${probe.id.padEnd(14)} ${hits.map((hit) => (hit ? 'x' : '.')).join('').padEnd(6)} ${lineCount} lines${verdict}`);
  }
}
console.log(`facts in recall: ${found}/${total}, noisy probes: ${noisy}, mean recall ${Math.round(chars / count)} chars`);
