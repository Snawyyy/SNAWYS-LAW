#!/usr/bin/env node
// Nudge replay: runs two versions of the learn nudge's decision on the same
// recorded sessions, so a change to `needsLesson` is judged on identical
// tool calls instead of on new, noisy model runs. No model runs.
//
//   node bench/nudge-replay.mjs <base checkout> <ab label or run folder>
//
// Each run folder holds an `events.jsonl` from bench/ab.mjs and a `vault/`
// the session worked on; the tool calls before the nudge are replayed with
// SNAWYS_VAULT at that vault, as in the run. Prints, per run, whether the
// base and this checkout would nudge, and the nudge cost the run paid.

import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const NUDGE_MARK = 'You read code for this task';
const pluginRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const [baseArg, runsArg] = process.argv.slice(2);
const isUsage = !baseArg || !runsArg;
if (isUsage) {
  console.error('usage: node bench/nudge-replay.mjs <base checkout> <ab label or run folder>');
  process.exit(2);
}
const runsRoot = existsSync(runsArg) ? resolve(runsArg) : join(tmpdir(), 'snawys-ab', runsArg);

function runFolders(dir) {
  const entries = readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  const isRun = existsSync(join(dir, 'events.jsonl'));
  return isRun ? [dir] : entries.flatMap((entry) => runFolders(join(dir, entry.name)));
}

// The tool calls the session made before the nudge, and the cost after it.
function callsBeforeNudge(events) {
  const calls = [];
  let nudgeCost = 0;
  let isAfterNudge = false;
  for (const event of events) {
    const message = event.type === 'message_end' ? event.message : null;
    if (!message) {
      continue;
    }
    const body = typeof message.content === 'string' ? message.content : JSON.stringify(message.content || '');
    const isInjected = message.role === 'custom' || message.role === 'user';
    if (isInjected) {
      isAfterNudge ||= body.includes(NUDGE_MARK);
      continue;
    }
    if (message.role !== 'assistant') {
      continue;
    }
    nudgeCost += isAfterNudge ? message.usage?.cost?.total || 0 : 0;
    for (const part of message.content || []) {
      const isCall = part.type === 'toolCall' && !isAfterNudge;
      if (isCall) {
        calls.push({ name: part.name, input: part.arguments });
      }
    }
  }
  return { calls, nudgeCost, wasNudged: isAfterNudge };
}

// vaultDir is fixed at module load, so each decision runs in its own node.
function wouldNudge(checkout, calls, vault) {
  const learn = pathToFileURL(join(checkout, 'lib', 'learn.mjs')).href;
  const code = `const { needsLesson } = await import(${JSON.stringify(learn)});`
    + 'let input = ""; for await (const chunk of process.stdin) input += chunk;'
    + 'console.log(needsLesson(JSON.parse(input)));';
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    input: JSON.stringify(calls), encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: vault },
  });
  return result.stdout.trim() === 'true';
}

const rows = runFolders(runsRoot).map((dir) => {
  const events = readFileSync(join(dir, 'events.jsonl'), 'utf8').split('\n').filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
  const { calls, nudgeCost, wasNudged } = callsBeforeNudge(events);
  const vault = join(dir, 'vault');
  return {
    run: dir.slice(runsRoot.length + 1),
    calls: calls.length,
    wasNudged,
    nudgeCost: nudgeCost.toFixed(3),
    base: wouldNudge(resolve(baseArg), calls, vault),
    now: wouldNudge(pluginRoot, calls, vault),
  };
});
console.table(rows);
const count = (key) => rows.filter((row) => row[key]).length;
console.log(`nudges on ${rows.length} runs: base ${count('base')}, this checkout ${count('now')}`);
