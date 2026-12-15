#!/usr/bin/env node
// Recall settings sweep, no model: runs recall-check.mjs (fresh prompts and
// --session) on copies of the plugin with one recall constant changed at a
// time, so a setting is kept only where no neighbour value finds more facts
// for fewer characters. The current value comes first in each row.
//
//   node bench/recall-sweep.mjs                 every constant below
//   node bench/recall-sweep.mjs CHUNK_RADIUS    one constant
//   node bench/recall-sweep.mjs CHUNK_RADIUS=8,16 [files]   chosen values
//   node bench/recall-sweep.mjs --together CHUNK_RADIUS=8 MAX_HITS=6
//       all the given values at once, against the current settings

import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const RECALL_FILE = join('lib', 'recall.mjs');
const COPIED = ['lib', 'bench', 'law-vault', 'rules'];
const TOTALS = /facts in recall: (\d+)\/(\d+), in context: (\d+)\/\d+, noisy probes: (\d+),.*total recall (\d+) chars/;
const SETTINGS = {
  TOPIC_FULL: [10, 15, 30, 40],
  MIN_TOPIC: [0.5, 0.75, 1.5],
  TELLING_SHARE: [0.005, 0.0075, 0.015, 0.02],
  CAUTION: [0, 0.5, 1.5, 2],
  SCORE_FLOOR: [0.3, 0.4, 0.6, 0.7],
  MAX_HITS: [4, 6, 10, 12],
  MAX_PER_NOTE: [1, 3, 4],
  CHUNK_RADIUS: [4, 6, 8, 10, 16],
  CHUNK_BUDGET: [3000, 4000, 5000, 8000],
  K1: [0.6, 0.9, 1.5, 2],
  B: [0.25, 0.5, 1],
};

function currentValue(source, name) {
  const match = source.match(new RegExp(`^const ${name} = ([^;]+);`, 'm'));
  if (!match) {
    throw new Error(`no const ${name} in ${RECALL_FILE}`);
  }
  return match[1];
}

function run(dir, args) {
  const result = spawnSync(process.execPath, [join(dir, 'bench', 'recall-check.mjs'), ...args], { encoding: 'utf8' });
  const match = (result.stdout || '').match(TOTALS);
  if (!match) {
    throw new Error(`recall-check failed in ${dir}: ${result.stderr}`);
  }
  const [, recalled, total, inContext, noisy, chars] = match.map(Number);
  return { recalled, total, inContext, noisy, chars };
}

function measure(changes, files) {
  const dir = mkdtempSync(join(tmpdir(), 'snawys-sweep-'));
  try {
    for (const part of COPIED) {
      cpSync(join(root, part), join(dir, part), { recursive: true });
    }
    const path = join(dir, RECALL_FILE);
    const source = readFileSync(path, 'utf8');
    const changed = changes.reduce((text, [name, value]) => text.replace(
      new RegExp(`^const ${name} = [^;]+;`, 'm'), `const ${name} = ${value};`), source);
    writeFileSync(path, changed);
    return { fresh: run(dir, files), session: run(dir, ['--session', ...files]) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function row(name, value, { fresh, session }) {
  return `${`${name}=${value}`.padEnd(22)} recall ${fresh.recalled}/${fresh.total}  context ${fresh.inContext}  `
    + `noise ${fresh.noisy}  chars ${String(fresh.chars).padStart(7)}  session context ${session.inContext}  `
    + `session chars ${String(session.chars).padStart(7)}`;
}

const args = process.argv.slice(2);
const isTogether = args.includes('--together');
const picks = args.filter((arg) => /^[A-Z_0-9]+(=|$)/.test(arg));
const files = args.filter((arg) => !picks.includes(arg) && arg !== '--together');
const source = readFileSync(join(root, RECALL_FILE), 'utf8');
if (isTogether) {
  const changes = picks.map((pick) => pick.split('='));
  console.log(row('current', '*', measure([], files)));
  console.log(row(picks.join(' '), '', measure(changes, files)));
  process.exit(0);
}
const names = picks.length > 0 ? picks.map((pick) => pick.split('=')[0]) : Object.keys(SETTINGS);
for (const name of names) {
  const pick = picks.find((arg) => arg.startsWith(`${name}=`));
  const values = pick ? pick.split('=')[1].split(',') : SETTINGS[name];
  const now = currentValue(source, name);
  console.log(row(name, `${now}*`, measure([], files)));
  for (const value of values) {
    console.log(row(name, value, measure([[name, value]], files)));
  }
}
