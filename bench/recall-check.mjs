#!/usr/bin/env node
// Offline recall check: for each probe, how many of its answer facts the
// recall lines alone already hold, and how many the context holds once the
// start text (rules and project notes), and in a session the recall of
// earlier prompts, is counted too, and whether lines
// that share only common words stay out (`none`, `exclude`). No model runs,
// so it takes a second; use it to judge a recall change before spending on
// bench.mjs.
// A probe file whose `cwd` is relative is read from bench/; one whose cwd
// does not exist on this machine is skipped, so the default run works on
// every clone (`law-probes.json` asks about this repo's own law vault,
// `mock-probes.json` about the mock project in bench/mock). A file naming a
// `vault` (read from bench/) runs in a child process with SNAWYS_VAULT set
// to it, since the vault is fixed when the plugin's modules load.
// --session sends each file's probes in order as one session, sharing what
// recall has already shown, and reports the characters the session got.
// --explain shows why a prompt recalls what it does: each word's topic
// weight and the best lines with their scores, those under the floor marked.
//
//   node bench/recall-check.mjs [--session] [law-probes.json probes.json ...]
//   node bench/recall-check.mjs --explain "<prompt>" [cwd]

import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recallText, recallRanking } from '../lib/recall.mjs';
import { sessionText } from '../lib/law.mjs';
import { MUSE, STANDARD } from '../lib/profiles.mjs';

const EXPLAIN_LINES = 15;
// A recall line this long that the session already holds (start text, or
// recall earlier in the same session) counts as repeated text.
const REPEAT_MIN_CHARS = 20;
const DEFAULT_SETS = ['law-probes.json', 'law-holdout.json', 'law-noise.json', 'mock-probes.json', 'mock-holdout.json', 'mock-young.json', 'mess-toaster.json', 'mess-fridge.json', 'probes.json', 'holdout.json', 'gaps.json', 'noise.json'];
const benchDir = dirname(fileURLToPath(import.meta.url));
const profile = process.argv.includes('--muse') ? MUSE : STANDARD;
const args = process.argv.slice(2).filter((arg) => arg !== '--muse');
const isSession = args.includes('--session');
const isChild = args.includes('--child');
const files = args.filter((arg) => arg !== '--session' && arg !== '--child');
const STATS_MARK = '@@stats ';

function probeCwd(config) {
  return resolve(benchDir, config.cwd);
}

if (files[0] === '--explain') {
  const cwd = files[2] || probeCwd(JSON.parse(readFileSync(join(benchDir, 'law-probes.json'), 'utf8')));
  const { weights, ranked, floor } = recallRanking(files[1], cwd, profile);
  console.log([...weights].map(([word, weight]) => `${word} ${weight.toFixed(2)}`).join(', '));
  for (const { line, score, shared, evidence } of ranked.slice(0, EXPLAIN_LINES)) {
    const mark = score < floor ? '-' : '+';
    const numbers = `${score.toFixed(2)} topic ${shared.toFixed(2)} evidence ${evidence.toFixed(1)}`;
    console.log(`${mark} ${numbers} ${line.path}:${line.number}: ${line.text.slice(0, 100)}`);
  }
  process.exit(0);
}
const sets = files.length > 0 ? files : DEFAULT_SETS;
let found = 0;
let inContext = 0;
let total = 0;
let noisy = 0;
let chars = 0;
let startChars = 0;
let count = 0;
let repeated = 0;

// Characters of recall lines the session already held, adding the new ones.
function repeatedChars(recall, held) {
  let chars = 0;
  for (const line of recall.split('\n').map((text) => text.trim())) {
    const isLong = line.length >= REPEAT_MIN_CHARS;
    if (!isLong) {
      continue;
    }
    chars += held.has(line) ? line.length : 0;
    held.add(line);
  }
  return chars;
}

// Runs one probe file with its own vault, adding its numbers to the totals.
function runInChild(file, vault) {
  const childArgs = [fileURLToPath(import.meta.url), '--child', ...(isSession ? ['--session'] : []), file];
  if (profile === MUSE) childArgs.push('--muse');
  const run = spawnSync(process.execPath, childArgs, {
    encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: vault },
  });
  const lines = run.stdout.trimEnd().split('\n');
  const statsLine = lines.find((line) => line.startsWith(STATS_MARK));
  lines.filter((line) => !line.startsWith(STATS_MARK)).forEach((line) => console.log(line));
  if (!statsLine) {
    process.stderr.write(run.stderr);
    process.exit(1);
  }
  const stats = JSON.parse(statsLine.slice(STATS_MARK.length));
  found += stats.found;
  inContext += stats.inContext;
  total += stats.total;
  noisy += stats.noisy;
  chars += stats.chars;
  startChars += stats.startChars;
  count += stats.count;
  repeated += stats.repeated;
}

for (const file of sets) {
  const config = JSON.parse(readFileSync(join(benchDir, file), 'utf8'));
  const cwd = probeCwd(config);
  const hasVault = Boolean(config.vault) && !isChild;
  if (hasVault) {
    const isPresent = existsSync(cwd);
    if (isPresent) {
      runInChild(file, resolve(benchDir, config.vault));
    } else {
      console.log(`${file}: skipped, ${config.cwd} is not on this machine`);
    }
    continue;
  }
  const isHere = existsSync(cwd);
  if (!isHere) {
    console.log(`${file}: skipped, ${config.cwd} is not on this machine`);
    continue;
  }
  const start = sessionText(cwd, { profile });
  startChars += start.length;
  // One session per file with --session, else a fresh session per probe.
  const startLines = start.split('\n').map((text) => text.trim());
  let session = { shown: new Set(), profile };
  let seenLines = new Set(startLines);
  let context = start;
  for (const probe of config.probes) {
    if (!isSession) {
      session = { shown: new Set(), profile };
      seenLines = new Set(startLines);
      context = start;
    }
    const recall = recallText(probe.prompt, cwd, session);
    repeated += repeatedChars(recall, seenLines);
    const hits = (probe.facts || []).map((fact) => new RegExp(fact, 'im').test(recall));
    // In a session the context also holds what recall gave earlier prompts.
    context = `${context}\n${recall}`;
    const held = (probe.facts || []).map((fact) => new RegExp(fact, 'im').test(context));
    const leaks = (probe.exclude || []).filter((line) => recall.includes(line));
    const isNoisy = (probe.none && recall !== '') || leaks.length > 0;
    found += hits.filter(Boolean).length;
    inContext += held.filter(Boolean).length;
    total += hits.length;
    noisy += isNoisy ? 1 : 0;
    chars += recall.length;
    count += 1;
    const lineCount = recall === '' ? 0 : recall.trim().split('\n').length - 1;
    const verdict = isNoisy ? `  NOISE ${leaks.join(' | ') || `${lineCount} lines`}` : '';
    const marks = hits.map((hit, index) => (hit ? 'x' : (held[index] ? 's' : '.'))).join('');
    console.log(`${probe.id.padEnd(14)} ${marks.padEnd(6)} ${String(recall.length).padStart(5)} chars${verdict}`);
  }
}
if (isChild) {
  const stats = { found, inContext, total, noisy, chars, startChars, count, repeated };
  console.log(`${STATS_MARK}${JSON.stringify(stats)}`);
  process.exit(0);
}
console.log(`facts in recall: ${found}/${total}, in context: ${inContext}/${total}, `
  + `noisy probes: ${noisy}, mean recall ${Math.round(chars / Math.max(count, 1))} chars, `
  + `total recall ${chars} chars (${repeated} already held), start text ${startChars} chars`);
