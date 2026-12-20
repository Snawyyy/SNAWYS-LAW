#!/usr/bin/env node
// Agent pipeline simulator: the whole plugin pipeline with a rule-based
// stand-in for the model, so a hundred runs give metrics in seconds. Each
// arm's real hooks run once per session (session-start, project, prompt, in
// order, on a fresh workspace copy, as bench/agent-ab.mjs lays them out);
// then a seeded stand-in agent answers each probe many times: it answers
// from context when the facts are there (sometimes checking a lead anyway),
// else it reads the notes the leads name, the project's Code page, searches
// the vault, then searches and reads code, until the facts are in context
// or its call budget runs out. The arm's real stop hook judges each task
// from a scratch transcript of the stand-in's calls; a lesson nudge costs one
// vault write. Runs with the same seed make the same choices in every arm,
// so arm differences are paired.
//
// The plugin side is exact; the agent side is a model of one. Check it
// against real sessions with --real <agent-ab out> (per-session tool calls,
// simulated against real, and their correlation) before trusting a gain.
//
//   node bench/sim.mjs <arm>=<plugin dir> [<arm>=<dir>...] [--runs 100]
//       [--seed 1] [--sets a.json,b.json] [--size 6] [--out <dir>]
//       [--real <agent-ab out>] [--sessions]

import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join, resolve, relative, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { workspace, hook, DEFAULT_SETS, DEFAULT_SIZE } from './agent-ab.mjs';

const benchDir = fileURLToPath(new URL('.', import.meta.url));
const DEFAULT_RUNS = 100;
const DEFAULT_SEED = 1;
// The stand-in's tool call budget per probe, drawn per run.
const MIN_BUDGET = 3;
const MAX_BUDGET = 10;
// How often it checks a lead though the facts are in context, and how
// often it takes the leads out of their given order.
const VERIFY_RATE = 0.3;
const SHUFFLE_RATE = 0.5;
// Tokens: the host's own system prompt and tools, sent with every model
// call, plus the context so far.
const BASE_TOKENS = 15000;
const CHARS_PER_TOKEN = 4;
const SEARCH_HITS = 2;
const GREP_LINE_CHARS = 200;
const MAX_GREP_LINES = 20;
const MAX_FILE_BYTES = 200000;
const MIN_TERM_CHARS = 3;
const Z95 = 1.96;
const LEAD_LINE = /^(\S[^\n]*?\.md):\d+/gm;
const LESSON_MARK = 'You read code for this task';
const SKIPPED_DIRS = new Set(['.git', 'node_modules']);
const TEXT_EXT = new Set(['.mjs', '.js', '.ts', '.json', '.md', '.sh', '.ps1', '.py', '.rs', '.yaml', '.yml', '.txt']);
const STOP_WORDS = new Set(('the and for are but not you all any can had her was one our out has his how its may new now '
  + 'see two way who did get let put say she too use what when where which why with does this that from into have '
  + 'will each than then them they their there these those been being about would could should give much many '
  + 'more most some such only just also very after before over under again once here both same other your').split(' '));

function option(args, name, fallback) {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : fallback;
}

// A small seeded generator (mulberry32): the same seed, the same run.
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

// A string to a 32-bit seed (FNV-1a).
function hashed(text) {
  let hash = 0x811c9dc5;
  for (const char of text) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  }
  return hash;
}

function shuffled(items, rng) {
  const copy = [...items];
  for (let at = copy.length - 1; at > 0; at -= 1) {
    const other = Math.floor(rng() * (at + 1));
    [copy[at], copy[other]] = [copy[other], copy[at]];
  }
  return copy;
}

function terms(prompt) {
  const words = prompt.toLowerCase().match(/[a-z_][a-z0-9_]+/g) || [];
  return [...new Set(words.filter((word) => word.length >= MIN_TERM_CHARS && !STOP_WORDS.has(word)))];
}

function isInside(path, dir) {
  const rel = relative(dir, path);
  return rel !== '' && !rel.startsWith('..');
}

// Text files under a folder, read once, skipping `skip` and big files.
function textFiles(dir, skip) {
  const files = [];
  const walk = (folder) => {
    for (const name of readdirSync(folder)) {
      const path = join(folder, name);
      const isSkipped = SKIPPED_DIRS.has(name) || path === skip;
      if (isSkipped) {
        continue;
      }
      const info = statSync(path);
      const isFolder = info.isDirectory();
      const isText = info.isFile() && info.size <= MAX_FILE_BYTES && TEXT_EXT.has(extname(name).toLowerCase());
      if (isFolder) {
        walk(path);
      } else if (isText) {
        files.push({ path, text: readFileSync(path, 'utf8') });
      }
    }
  };
  walk(dir);
  return files;
}

// Files ranked the way a grep on the prompt's words would show them: most
// distinct words first, then most hits.
function ranked(files, words) {
  const scored = files.map((file) => {
    const lower = file.text.toLowerCase();
    const counts = words.map((word) => lower.split(word).length - 1);
    const distinct = counts.filter((count) => count > 0).length;
    return { file, distinct, hits: counts.reduce((sum, count) => sum + count, 0) };
  });
  return scored.filter((item) => item.distinct > 0)
    .sort((a, b) => b.distinct - a.distinct || b.hits - a.hits)
    .map((item) => item.file);
}

function grepText(files, words) {
  const lines = [];
  for (const file of files) {
    for (const line of file.text.split(/\r?\n/)) {
      const isHit = words.some((word) => line.toLowerCase().includes(word));
      const isRoom = lines.length < MAX_GREP_LINES;
      if (isHit && isRoom) {
        lines.push(`${file.path}: ${line.slice(0, GREP_LINE_CHARS)}`);
      }
    }
  }
  return lines.join('\n');
}

// One session's fixed pipeline output for one arm: start text, each turn's
// leads, and the workspace's files.
function prepareSession({ arm, set, chunk, id, out }) {
  const dir = join(out, arm.name, id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const { cwd, vault, ws, plugin } = workspace(set, arm.dir, dir);
  const env = { SNAWYS_VAULT: vault, CLAUDE_CONFIG_DIR: join(dir, 'config') };
  const session = { cwd, session_id: id };
  const start = [hook(plugin, 'session-start', session, env), hook(plugin, 'project', session, env)]
    .filter(Boolean).join('\n');
  const turns = chunk.map((probe) => ({ probe, context: hook(plugin, 'prompt', { ...session, prompt: probe.prompt }, env) }));
  const notes = textFiles(vault, '').filter((file) => extname(file.path) === '.md');
  const code = textFiles(cwd, vault);
  const codePage = notes.find((file) => / Code\.md$/.test(file.path)) || null;
  return { arm: arm.name, id, set, dir, cwd, vault, plugin, env, start, turns, notes, code, codePage, stops: new Map() };
}

function sessionsFor(arm, sets, size, out) {
  const sessions = [];
  for (const set of sets) {
    const probes = JSON.parse(readFileSync(join(benchDir, set), 'utf8')).probes;
    for (let at = 0; at < probes.length; at += size) {
      const chunk = probes.slice(at, at + size);
      const isScored = chunk.some((probe) => !probe.none);
      if (isScored) {
        const id = `r1-${set.replace('.json', '')}-${at / size + 1}`;
        sessions.push(prepareSession({ arm, set, chunk, id, out }));
      }
    }
  }
  return sessions;
}

// The arm's stop hook on a transcript of the task's calls. The answer
// depends only on the prompt and the calls, so it is asked once.
function stopKind(session, prompt, calls) {
  const key = `${prompt}\n${JSON.stringify(calls)}`;
  if (session.stops.has(key)) {
    return session.stops.get(key);
  }
  const transcript = join(session.dir, `stop-${session.stops.size}.jsonl`);
  const entries = [
    { type: 'user', message: { role: 'user', content: prompt } },
    { type: 'assistant', message: { content: calls.map((call) => ({ type: 'tool_use', ...call })) } },
  ];
  writeFileSync(transcript, entries.map((entry) => JSON.stringify(entry)).join('\n'));
  const payload = { cwd: session.cwd, session_id: `stop-${session.stops.size}`, transcript_path: transcript, stop_hook_active: false };
  const reply = hook(session.plugin, 'stop', payload, session.env);
  const kind = reply.includes(LESSON_MARK) ? 'lesson' : (reply.trim() === '' ? '' : 'other');
  session.stops.set(key, kind);
  return kind;
}

// The stand-in's possible steps for a probe, in the order the rules ask:
// the leads' notes, the Code page, a vault search, a code search.
function* steps(session, turn, rng) {
  const words = terms(turn.probe.prompt);
  const named = [...turn.context.matchAll(LEAD_LINE)].map((match) => join(session.vault, match[1]));
  const leadPaths = [...new Set(named)];
  const isShuffled = rng() < SHUFFLE_RATE;
  const order = isShuffled ? shuffled(leadPaths, rng) : leadPaths;
  for (const path of order) {
    const note = session.notes.find((file) => file.path === path);
    if (note) {
      yield { call: { name: 'Read', input: { file_path: note.path } }, text: note.text };
    }
  }
  if (session.codePage) {
    yield { call: { name: 'Read', input: { file_path: session.codePage.path } }, text: session.codePage.text };
  }
  const pattern = words.join('|');
  yield { call: { name: 'Grep', input: { pattern, path: session.vault } }, text: grepText(session.notes, words) };
  for (const note of ranked(session.notes, words).slice(0, SEARCH_HITS)) {
    yield { call: { name: 'Read', input: { file_path: note.path } }, text: note.text };
  }
  yield { call: { name: 'Grep', input: { pattern, path: session.cwd } }, text: grepText(session.code, words) };
  for (const file of ranked(session.code, words).slice(0, SEARCH_HITS)) {
    yield { call: { name: 'Read', input: { file_path: file.path } }, text: file.text };
  }
}

function factCount(facts, text) {
  return facts.filter((fact) => new RegExp(fact, 'im').test(text)).length;
}

function emptyTotals() {
  return { facts: 0, of: 0, calls: 0, codeReads: 0, nudges: 0, tokens: 0, readChars: 0, contextFacts: 0 };
}

// One run of the stand-in over one session; adds to `totals`, returns the
// session's tool calls.
function runSession(session, rng, totals) {
  let context = session.start;
  let sessionCalls = 0;
  for (const turn of session.turns) {
    context += `\n${turn.context}\n${turn.probe.prompt}`;
    const facts = turn.probe.none ? [] : turn.probe.facts || [];
    const budget = MIN_BUDGET + Math.floor(rng() * (MAX_BUDGET - MIN_BUDGET + 1));
    const hadAll = factCount(facts, context) === facts.length;
    totals.contextFacts += factCount(facts, context);
    const calls = [];
    const plan = steps(session, turn, rng);
    const wantsCheck = hadAll && facts.length > 0 && rng() < VERIFY_RATE;
    let isDone = hadAll && !wantsCheck;
    let checksLeft = wantsCheck ? 1 : 0;
    while (!isDone) {
      const next = plan.next();
      const isOut = next.done || calls.length >= budget;
      if (isOut) {
        break;
      }
      totals.tokens += BASE_TOKENS + Math.round(context.length / CHARS_PER_TOKEN);
      calls.push(next.value.call);
      const target = next.value.call.input.file_path || next.value.call.input.path;
      const isCode = target !== session.vault && !isInside(target, session.vault);
      totals.codeReads += isCode ? 1 : 0;
      totals.readChars += next.value.text.length;
      context += `\n${next.value.text}`;
      checksLeft -= 1;
      isDone = factCount(facts, context) === facts.length && checksLeft <= 0;
    }
    totals.tokens += BASE_TOKENS + Math.round(context.length / CHARS_PER_TOKEN);
    const isLesson = stopKind(session, turn.probe.prompt, calls) === 'lesson';
    totals.nudges += isLesson ? 1 : 0;
    const extra = isLesson ? 1 : 0;
    totals.tokens += extra * (BASE_TOKENS + Math.round(context.length / CHARS_PER_TOKEN));
    totals.facts += factCount(facts, context);
    totals.of += facts.length;
    totals.calls += calls.length + extra;
    sessionCalls += calls.length + extra;
  }
  return sessionCalls;
}

function stats(values) {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, values.length - 1);
  return { mean, sd: Math.sqrt(variance), min: Math.min(...values), max: Math.max(...values) };
}

function shown(values, digits = 1) {
  const { mean, sd, min, max } = stats(values);
  return `${mean.toFixed(digits)} (sd ${sd.toFixed(digits)}, ${min}-${max})`;
}

function pearson(xs, ys) {
  const mx = stats(xs).mean;
  const my = stats(ys).mean;
  const cov = xs.reduce((sum, x, at) => sum + (x - mx) * (ys[at] - my), 0);
  const sx = Math.sqrt(xs.reduce((sum, x) => sum + (x - mx) ** 2, 0));
  const sy = Math.sqrt(ys.reduce((sum, y) => sum + (y - my) ** 2, 0));
  const hasSpread = sx > 0 && sy > 0;
  return hasSpread ? cov / (sx * sy) : NaN;
}

// Real sessions from an agent-ab out folder against the simulated mean per
// session: calls side by side and their correlation.
function calibrate(realDir, perSession) {
  const manifest = JSON.parse(readFileSync(join(realDir, 'manifest.json'), 'utf8'));
  const real = [];
  const sim = [];
  for (const session of manifest.sessions) {
    const statsFile = join(realDir, session.dir, 'stats.json');
    const id = session.id.replace(/^r\d+-/, 'r1-');
    const simulated = perSession.get(`${session.arm} ${id}`);
    const isPaired = existsSync(statsFile) && simulated;
    if (!isPaired) {
      continue;
    }
    const tools = JSON.parse(readFileSync(statsFile, 'utf8')).tools || 0;
    const mean = stats(simulated).mean;
    real.push(tools);
    sim.push(mean);
    console.log(`  ${session.arm.padEnd(4)} ${session.id.padEnd(28)} real ${String(tools).padStart(3)}  sim ${mean.toFixed(1)}`);
  }
  const hasPairs = real.length > 0;
  if (hasPairs) {
    const sumReal = real.reduce((sum, value) => sum + value, 0);
    const sumSim = sim.reduce((sum, value) => sum + value, 0);
    console.log(`calibration: ${real.length} sessions, real calls ${sumReal}, sim ${sumSim.toFixed(1)}, r ${pearson(real, sim).toFixed(2)}`);
  } else {
    console.log('calibration: no real session matched an arm and session id here');
  }
}

function main(args) {
  const arms = args.filter((arg) => arg.includes('=') && !arg.startsWith('--'))
    .map((arg) => ({ name: arg.split('=')[0], dir: resolve(arg.slice(arg.indexOf('=') + 1)) }));
  const hasArms = arms.length > 0;
  if (!hasArms) {
    console.log('usage: sim.mjs <arm>=<plugin dir>... [--runs N] [--seed N] [--sets ...] [--size N] [--out dir] [--real <agent-ab out>] [--sessions]');
    return;
  }
  const runs = Number(option(args, '--runs', String(DEFAULT_RUNS)));
  const seed = Number(option(args, '--seed', String(DEFAULT_SEED)));
  const size = Number(option(args, '--size', String(DEFAULT_SIZE)));
  const sets = option(args, '--sets', DEFAULT_SETS.join(',')).split(',');
  const out = resolve(option(args, '--out', join(tmpdir(), 'snawys-sim')));
  const began = Date.now();
  const sessionsOf = new Map(arms.map((arm) => [arm.name, sessionsFor(arm, sets, size, out)]));
  const prepared = Date.now();
  const perRun = new Map(arms.map((arm) => [arm.name, []]));
  const perSession = new Map();
  for (let run = 0; run < runs; run += 1) {
    for (const arm of arms) {
      const totals = emptyTotals();
      for (const session of sessionsOf.get(arm.name)) {
        // Same seed per run and session in every arm: paired choices.
        const rng = random(hashed(`${seed} ${run} ${session.id}`));
        const calls = runSession(session, rng, totals);
        const key = `${arm.name} ${session.id}`;
        perSession.set(key, [...(perSession.get(key) || []), calls]);
      }
      perRun.get(arm.name).push(totals);
    }
  }
  const pick = (arm, field) => perRun.get(arm).map((totals) => totals[field]);
  console.log(`${runs} runs, ${sessionsOf.get(arms[0].name).length} sessions per arm; hooks ${prepared - began} ms, runs ${Date.now() - prepared} ms`);
  for (const arm of arms) {
    const first = perRun.get(arm.name)[0];
    console.log(`${arm.name.padEnd(4)} facts ${shown(pick(arm.name, 'facts'))}/${first.of}  in context before reads ${first.contextFacts}  `
      + `calls ${shown(pick(arm.name, 'calls'))}  code reads ${shown(pick(arm.name, 'codeReads'))}  `
      + `nudges ${shown(pick(arm.name, 'nudges'))}  tokens ${Math.round(stats(pick(arm.name, 'tokens')).mean)}  `
      + `read chars ${Math.round(stats(pick(arm.name, 'readChars')).mean)}`);
  }
  for (const arm of arms.slice(1)) {
    for (const field of ['facts', 'calls', 'tokens']) {
      const diffs = pick(arm.name, field).map((value, at) => value - pick(arms[0].name, field)[at]);
      const { mean, sd } = stats(diffs);
      const half = (Z95 * sd) / Math.sqrt(diffs.length);
      console.log(`${arm.name} - ${arms[0].name} ${field.padEnd(6)} ${mean.toFixed(1)} (95% ${(mean - half).toFixed(1)} to ${(mean + half).toFixed(1)})`);
    }
  }
  if (args.includes('--sessions')) {
    for (const [key, values] of perSession) {
      console.log(`  ${key.padEnd(34)} calls ${shown(values)}`);
    }
  }
  const realDir = option(args, '--real', '');
  if (realDir) {
    calibrate(resolve(realDir), perSession);
  }
}

main(process.argv.slice(2));
