#!/usr/bin/env node
// Bench: measures how much a session must read before it answers right.
//
// Each probe is a question about the project the vault describes. Every run
// starts a headless omp session in the project folder with this working
// copy's extension (not the installed plugin) and a scratch copy of the
// vault, so notes the session writes are kept apart and counted.
//
//   node bench/bench.mjs --label base [--reps 3] [--model haiku] [--only trace,locate]
//                        [--probes holdout.json] [--plugin <another checkout>] [--chain 2]
//
// Per run it records: facts found in the answer, tool calls (vault, code,
// other), characters read from tool results, cost, and notes changed. The
// summary per probe goes to stdout; every run goes to
// /tmp/snawys-bench/<label>/runs.jsonl.

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, createWriteStream, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const benchDir = dirname(fileURLToPath(import.meta.url));
const pluginRoot = dirname(benchDir);
const VAULT_TOOL = 'mcp__snawys_law_vault_';
const CODE_TOOLS = new Set(['read', 'grep', 'glob', 'find', 'lsp', 'ast_grep', 'search']);
const SHELL_READ = /(^|[\s;|&(])(rg|grep|cat|sed|head|tail|find|fd|ls|awk)\s/;

function options() {
  const args = process.argv.slice(2);
  const value = (name, fallback) => {
    const at = args.indexOf(`--${name}`);
    return at === -1 ? fallback : args[at + 1];
  };
  return {
    label: value('label', 'run'),
    reps: Number(value('reps', '3')),
    model: value('model', 'haiku'),
    only: value('only', ''),
    probes: value('probes', 'probes.json'),
    plugin: value('plugin', pluginRoot),
    chain: Number(value('chain', '1')),
    jobs: Number(value('jobs', '7')),
    maxCost: value('max-cost', '0.6'),
    vault: process.env.SNAWYS_VAULT,
  };
}

function isVaultPath(text, vault) {
  return text.includes(vault) || text.includes('Claude Brain');
}

// Sorts one tool call into vault, code or other.
function classify(call, vault) {
  const args = call.arguments || {};
  const text = JSON.stringify(args);
  const isVaultTool = text.includes(VAULT_TOOL) || call.name.startsWith(VAULT_TOOL);
  if (isVaultTool || isVaultPath(text, vault)) {
    return 'vault';
  }
  const isCodeTool = CODE_TOOLS.has(call.name);
  const isShellRead = call.name === 'bash' && SHELL_READ.test(String(args.command || ''));
  return isCodeTool || isShellRead ? 'code' : 'other';
}

function measure(events, probe, vault) {
  const calls = [];
  let readChars = 0;
  let cost = 0;
  let turns = 0;
  let answer = '';
  let error = null;
  for (const event of events) {
    const isMessageEnd = event.type === 'message_end';
    if (!isMessageEnd) {
      continue;
    }
    const message = event.message;
    const isInjected = message.role === 'custom';
    if (isInjected) {
      readChars += String(message.content || '').length;
      continue;
    }
    if (message.role === 'toolResult') {
      for (const part of message.content || []) {
        readChars += (part.text || '').length;
      }
      continue;
    }
    if (message.role !== 'assistant') {
      continue;
    }
    turns += 1;
    cost += message.usage?.cost?.total || 0;
    // A failed API call (rate limit, overload) says nothing about the plugin.
    if (message.stopReason === 'error') {
      error = String(message.errorMessage || 'model call failed').slice(0, 200);
    }
    const texts = [];
    for (const part of message.content || []) {
      if (part.type === 'toolCall') {
        calls.push({ name: part.name, arguments: part.arguments, kind: classify(part, vault) });
      }
      if (part.type === 'text') {
        texts.push(part.text);
      }
    }
    // Every reply counts: a write-back turn after the answer must not hide it.
    if (texts.length > 0) {
      answer = [answer, ...texts].filter(Boolean).join('\n');
    }
  }
  const facts = probe.facts.map((fact) => new RegExp(fact, 'im').test(answer));
  const firstVault = calls.findIndex((call) => call.kind === 'vault');
  const firstCode = calls.findIndex((call) => call.kind === 'code');
  const isVaultFirst = firstVault !== -1 && (firstCode === -1 || firstVault < firstCode);
  return {
    error,
    score: facts.filter(Boolean).length / facts.length,
    facts,
    vaultCalls: calls.filter((call) => call.kind === 'vault').length,
    codeCalls: calls.filter((call) => call.kind === 'code').length,
    otherCalls: calls.filter((call) => call.kind === 'other').length,
    isVaultFirst,
    readChars,
    cost,
    turns,
    answerLines: answer.trim().split('\n').length,
    answer,
    calls: calls.map((call) => `${call.kind}:${call.name}:${JSON.stringify(call.arguments).slice(0, 160)}`),
  };
}

function freshVault(dir, source) {
  const vault = join(dir, 'vault');
  spawnSync('cp', ['-a', source, vault]);
  commitVault(vault, 'bench start');
  return vault;
}

// Commits the vault as it is, so the next session's own note edits show apart.
function commitVault(vault, message) {
  spawnSync('git', ['-C', vault, 'add', '-A']);
  spawnSync('git', ['-C', vault, '-c', 'user.name=bench', '-c', 'user.email=bench@local',
    'commit', '-q', '--no-verify', '-m', message]);
}

function runOnce(config, probe, rep, step, vault, opts) {
  const runDir = join('/tmp/snawys-bench', opts.label, `${probe.id}-${rep}`, `step-${step}`);
  mkdirSync(runDir, { recursive: true });
  const args = [
    '-p', '--mode', 'json', '--model', opts.model, '--no-session', '--no-extensions',
    '-e', join(opts.plugin, 'omp', 'snawys-law.mjs'), '-e', join(benchDir, 'dump-prompt.mjs'),
    '--max-cost', opts.maxCost, '--max-time', '6m', probe.prompt,
  ];
  const env = { ...process.env, SNAWYS_VAULT: vault, SNAWYS_BENCH_DUMP: join(runDir, 'prompt.txt') };
  const started = Date.now();
  const startCommit = spawnSync('git', ['-C', vault, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  return new Promise((done) => {
    const child = spawn('omp', args, { cwd: config.cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.pipe(createWriteStream(join(runDir, 'events.jsonl')));
    child.stderr.pipe(createWriteStream(join(runDir, 'stderr.txt')));
    child.on('close', (code) => {
      const lines = readFileSync(join(runDir, 'events.jsonl'), 'utf8').split('\n').filter(Boolean);
      const events = lines.flatMap((line) => {
        try {
          return [JSON.parse(line)];
        } catch {
          return [];
        }
      });
      // Sessions may commit the vault themselves: diff against the step's start.
      commitVault(vault, `bench step ${step}`);
      const changed = spawnSync('git', ['-C', vault, 'diff', '--name-only', startCommit, 'HEAD'], { encoding: 'utf8' })
        .stdout.split('\n').filter(Boolean);
      let promptChars = 0;
      try {
        promptChars = readFileSync(join(runDir, 'prompt.txt'), 'utf8').length;
      } catch {
        promptChars = 0;
      }
      done({
        probe: probe.id, rep, step, exit: code, seconds: Math.round((Date.now() - started) / 1000),
        promptChars, notesChanged: changed, ...measure(events, probe, vault),
      });
    });
  });
}

async function pool(jobs, limit) {
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next];
      next += 1;
      results.push(await job());
    }
  };
  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1);
}

async function main() {
  const opts = options();
  const config = JSON.parse(readFileSync(join(benchDir, opts.probes), 'utf8'));
  const wanted = opts.only ? opts.only.split(',') : null;
  const probes = config.probes.filter((probe) => !wanted || wanted.includes(probe.id));
  const outDir = join('/tmp/snawys-bench', opts.label);
  mkdirSync(outDir, { recursive: true });
  const runsFile = join(outDir, 'runs.jsonl');
  writeFileSync(runsFile, '');
  // A chain runs the same probe again on the vault the last run left, so the
  // drop in reading from step to step measures how much the vault learned.
  const jobs = probes.flatMap((probe) => Array.from({ length: opts.reps }, (_, rep) => async () => {
    const chainDir = join(outDir, `${probe.id}-${rep}`);
    rmSync(chainDir, { recursive: true, force: true });
    mkdirSync(chainDir, { recursive: true });
    const vault = freshVault(chainDir, opts.vault);
    const steps = [];
    for (let step = 0; step < opts.chain; step += 1) {
      const result = await runOnce(config, probe, rep, step, vault, opts);
      appendFileSync(runsFile, `${JSON.stringify(result)}\n`);
      const status = result.error ? `FAILED ${result.error}` : `score ${result.score.toFixed(2)}`;
      process.stderr.write(`${probe.id}#${rep}.${step} ${status} read ${result.readChars} $${result.cost.toFixed(3)}\n`);
      steps.push(result);
      // A chain step after a failed one runs on a vault the failure left as is.
      if (result.error) {
        break;
      }
    }
    return steps;
  }));
  const allResults = (await pool(jobs, opts.jobs)).flat();
  const results = allResults.filter((result) => !result.error);
  const failed = allResults.length - results.length;
  const summarize = (name, runs) => ({
    probe: name,
    n: runs.length,
    score: mean(runs.map((run) => run.score)).toFixed(2),
    vaultFirst: mean(runs.map((run) => (run.isVaultFirst ? 1 : 0))).toFixed(2),
    vault: mean(runs.map((run) => run.vaultCalls)).toFixed(1),
    code: mean(runs.map((run) => run.codeCalls)).toFixed(1),
    readK: (mean(runs.map((run) => run.readChars)) / 1000).toFixed(1),
    cost: mean(runs.map((run) => run.cost)).toFixed(3),
    sec: mean(runs.map((run) => run.seconds)).toFixed(0),
    edits: mean(runs.map((run) => run.notesChanged.length)).toFixed(1),
  });
  const steps = Array.from({ length: opts.chain }, (_, step) => step);
  const isChain = opts.chain > 1;
  const rows = probes.flatMap((probe) => steps.map((step) => summarize(
    isChain ? `${probe.id}.${step}` : probe.id,
    results.filter((result) => result.probe === probe.id && result.step === step))));
  const totals = isChain
    ? steps.map((step) => summarize(`ALL.${step}`, results.filter((result) => result.step === step)))
    : [summarize('ALL', results)];
  const total = totals[totals.length - 1];
  const promptK = (mean(results.map((run) => run.promptChars)) / 1000).toFixed(1);
  console.log(`label ${opts.label}, model ${opts.model}, system prompt ${promptK}k chars, ${failed} failed runs left out`);
  console.table([...rows, ...totals]);
  writeFileSync(join(outDir, 'summary.json'), JSON.stringify({ promptK, failed, rows, total }, null, 2));
}

await main();
