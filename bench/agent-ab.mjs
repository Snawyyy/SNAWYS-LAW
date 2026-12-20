#!/usr/bin/env node
// Agent A/B harness: two plugin versions on the same questions, answered by
// real model sessions. Where `claude -p` cannot run (no sign-in, no usage),
// a host's subagents stand in for the sessions: this script runs each
// version's own hook scripts (session-start, project, prompt, in order,
// with one session id, as Claude Code would) on a fresh copy of the
// workspace, lays the hook output out the way Claude Code shows it, and
// writes one brief per session for a subagent to answer. Scoring reads the
// answers back against each probe's facts.
//
//   node bench/agent-ab.mjs prepare <out> <arm>=<plugin dir> [<arm>=<dir>...]
//       [--reps N] [--size N] [--sets a.json,b.json]
//   node bench/agent-ab.mjs score <out>
//   node bench/agent-ab.mjs claude <out> <arm>=<plugin dir> ... [--reps N]
//       [--size N] [--sets ...] [--model name]
//
// prepare writes <out>/<arm>/r<rep>-<session>/ (the workspace copy and
// brief.md) and <out>/manifest.json. For each brief, run a fresh subagent
// with the brief as its whole prompt and save its last message as
// answers.md beside it, and its token count, tool calls and seconds as
// stats.json ({ "tokens": n, "tools": n, "seconds": n }). Name the arms
// with neutral letters: the subagent sees its folder's path. Law-vault
// probes run in a copy of the arm's own plugin folder, hooks run from that
// copy (the plugin working on itself); mock and mess probes in a copy of
// bench/mock or bench/mess. Sessions with no scored probe are skipped. A
// probe's wrongFacts (stale or wrong-project values) count an answer that
// misses a fact and gives one as stale; --probes marks it with `!`.
//
// claude runs the same sessions in real Claude Code instead of writing
// briefs: one `claude -p` per message, the first starting the session and
// the rest resuming it, with `--plugin-dir` set to the arm, then writes
// answers.md and stats.json ({ tokens, tools: extra turns, seconds, cost })
// so score reads them the same way. Needs a signed-in `claude`; turn off
// any installed copy of the plugin first, so each arm loads only itself.

import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const benchDir = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_SETS = ['law-probes.json', 'law-holdout.json', 'mock-probes.json', 'mock-holdout.json'];
export const DEFAULT_SIZE = 6;
const ANSWER_HEAD = /^###\s+(\S+)\s*$/;
const SKIPPED_COPY = new Set(['.git', 'node_modules']);

function option(args, name, fallback) {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : fallback;
}

export function hook(pluginDir, command, payload, env) {
  const run = spawnSync(process.execPath, [join(pluginDir, 'hooks', 'snawys.mjs'), command], {
    input: JSON.stringify(payload), encoding: 'utf8', cwd: payload.cwd, env: { ...process.env, ...env },
  });
  const isJson = run.stdout.trim().startsWith('{');
  return isJson ? JSON.parse(run.stdout).hookSpecificOutput?.additionalContext || '' : run.stdout;
}

function copyTree(from, to) {
  cpSync(from, to, { recursive: true, filter: (path) => !SKIPPED_COPY.has(path.split(/[\\/]/).pop()) });
}

// The workspace a session works in, and its vault, for one probe file. A
// cwd that starts with a bench folder (`mock/kettle`, `mess/toaster`) works
// in a copy of that folder; the law sets work in a copy of the arm's tree.
export function workspace(set, pluginDir, dir) {
  const config = JSON.parse(readFileSync(join(benchDir, set), 'utf8'));
  const [folder, ...rest] = config.cwd.split('/');
  const ws = join(dir, 'ws');
  if (folder !== '..') {
    copyTree(join(benchDir, folder), ws);
    const vault = config.vault.split('/').slice(1).join('/');
    return { config, cwd: join(ws, ...rest), vault: join(ws, vault), ws, plugin: pluginDir };
  }
  copyTree(pluginDir, ws);
  return { config, cwd: ws, vault: join(ws, 'law-vault'), ws, plugin: ws };
}

function brief({ cwd, ws, start, turns }) {
  const parts = [
    'You are standing in for a Claude Code session, to test how well its context serves it. Work exactly as',
    `that session would: its working folder is ${cwd}, and you may read anything under ${ws}`,
    '(Read, Grep, Glob, read-only Bash). Do not open anything outside that folder, and do not write files.',
    'Follow the instructions in the context below as that session would follow them.',
    '',
    '<system-reminder>',
    `SessionStart hook additional context: ${start}`,
    '</system-reminder>',
    '',
    'The user then sent these messages, one after another. Each came with the text a hook added. Answer each',
    'in turn, as your reply to that message. Output every reply, in order, each under a line `### <id>`, and',
    'nothing else.',
  ];
  for (const turn of turns) {
    parts.push('', `--- message ${turn.id} ---`);
    if (turn.context) {
      parts.push('<system-reminder>', `UserPromptSubmit hook additional context: ${turn.context}`, '</system-reminder>');
    }
    parts.push(turn.prompt);
  }
  return `${parts.join('\n')}\n`;
}

// One real Claude Code session over the turns, in the arm's plugin.
function claudeSession({ plugin, cwd, vault, dir, turns, model }) {
  const answers = [];
  const stats = { tokens: 0, tools: 0, seconds: 0, cost: 0 };
  let sessionId = '';
  for (const turn of turns) {
    const args = ['-p', turn.prompt, '--output-format', 'json', '--plugin-dir', plugin,
      '--allowedTools', 'Read,Grep,Glob,mcp__plugin_snawys_law_vault'];
    if (model) {
      args.push('--model', model);
    }
    if (sessionId) {
      args.push('--resume', sessionId);
    }
    const run = spawnSync('claude', args, { cwd, encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: vault } });
    let result = {};
    try {
      result = JSON.parse(run.stdout);
    } catch {
      result = { result: `(no answer: ${(run.stderr || run.stdout || '').trim().slice(0, 200)})` };
    }
    sessionId = result.session_id || sessionId;
    const usage = result.usage || {};
    stats.tokens += (usage.input_tokens || 0) + (usage.output_tokens || 0)
      + (usage.cache_read_input_tokens || 0) + (usage.cache_creation_input_tokens || 0);
    stats.tools += Math.max(0, (result.num_turns || 1) - 1);
    stats.seconds += Math.round((result.duration_ms || 0) / 1000);
    stats.cost += result.total_cost_usd || 0;
    answers.push(`### ${turn.id}`, String(result.result || '').trim(), '');
  }
  writeFileSync(join(dir, 'answers.md'), `${answers.join('\n')}\n`);
  writeFileSync(join(dir, 'stats.json'), JSON.stringify(stats));
}

function prepare(args, isClaude = false) {
  const out = resolve(args[0]);
  const arms = args.slice(1).filter((arg) => arg.includes('=') && !arg.startsWith('--'))
    .map((arg) => ({ name: arg.split('=')[0], dir: resolve(arg.slice(arg.indexOf('=') + 1)) }));
  const reps = Number(option(args, '--reps', '1'));
  const size = Number(option(args, '--size', String(DEFAULT_SIZE)));
  const sets = option(args, '--sets', DEFAULT_SETS.join(',')).split(',');
  const manifest = { sessions: [] };
  for (const arm of arms) {
    for (let rep = 1; rep <= reps; rep += 1) {
      for (const set of sets) {
        const probes = JSON.parse(readFileSync(join(benchDir, set), 'utf8')).probes;
        for (let at = 0; at < probes.length; at += size) {
          const id = `r${rep}-${set.replace('.json', '')}-${at / size + 1}`;
          const chunk = probes.slice(at, at + size);
          const isScored = chunk.some((probe) => !probe.none);
          if (!isScored) {
            continue;
          }
          const dir = join(out, arm.name, id);
          mkdirSync(dir, { recursive: true });
          const { cwd, vault, ws, plugin } = workspace(set, arm.dir, dir);
          const env = { SNAWYS_VAULT: vault, CLAUDE_CONFIG_DIR: join(dir, 'config') };
          const session = { cwd, session_id: id };
          const start = [hook(plugin, 'session-start', session, env), hook(plugin, 'project', session, env)]
            .filter(Boolean).join('\n');
          const turns = chunk.map((probe) => ({
            id: probe.id, prompt: probe.prompt,
            context: hook(plugin, 'prompt', { ...session, prompt: probe.prompt }, env),
          }));
          if (isClaude) {
            claudeSession({ plugin, cwd, vault, dir, turns, model: option(args, '--model', '') });
            console.log(`${arm.name}/${id} done`);
          } else {
            writeFileSync(join(dir, 'brief.md'), brief({ cwd, ws, start, turns }));
          }
          manifest.sessions.push({
            arm: arm.name, id, dir: relative(out, dir), set,
            startChars: start.length, recallChars: turns.reduce((sum, turn) => sum + turn.context.length, 0),
            probes: chunk.map(({ id: probeId, facts, none }) => ({ id: probeId, facts: facts || [], none: none === true })),
          });
        }
      }
    }
  }
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 1));
  console.log(`${manifest.sessions.length} sessions in ${out}`);
}

function answersOf(text) {
  const answers = new Map();
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const head = line.match(ANSWER_HEAD);
    if (head) {
      current = head[1];
      answers.set(current, '');
      continue;
    }
    if (current) {
      answers.set(current, `${answers.get(current)}${line}\n`);
    }
  }
  return answers;
}

function score(args) {
  const out = resolve(args[0]);
  const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
  // Facts are read from the probe files now, so a scoring fix needs no new
  // run. A probe gives agentFacts when a right answer can miss the recall
  // facts: the one-line rules answer yes/no with `Yes.` or `No.`, and agents
  // often give a value without its code name (`12 lines` for CHUNK_RADIUS).
  const factsOf = new Map();
  const wrongOf = new Map();
  for (const set of new Set(manifest.sessions.map((session) => session.set))) {
    for (const probe of JSON.parse(readFileSync(join(benchDir, set), 'utf8')).probes) {
      factsOf.set(probe.id, probe.agentFacts || probe.facts || []);
      wrongOf.set(probe.id, probe.wrongFacts || []);
    }
  }
  const totals = new Map();
  const perProbe = new Map();
  for (const session of manifest.sessions) {
    const dir = join(out, session.dir);
    const answerFile = join(dir, 'answers.md');
    if (!existsSync(answerFile)) {
      continue;
    }
    const answers = answersOf(readFileSync(answerFile, 'utf8'));
    const stats = existsSync(join(dir, 'stats.json')) ? JSON.parse(readFileSync(join(dir, 'stats.json'), 'utf8')) : {};
    const sum = totals.get(session.arm) || { sessions: 0, facts: 0, of: 0, tokens: 0, tools: 0, seconds: 0, start: 0, recall: 0, missing: 0, stale: 0 };
    sum.sessions += 1;
    sum.tokens += stats.tokens || 0;
    sum.tools += stats.tools || 0;
    sum.seconds += stats.seconds || 0;
    sum.start += session.startChars;
    sum.recall += session.recallChars;
    for (const probe of session.probes.filter((item) => !item.none)) {
      const answer = answers.get(probe.id);
      if (answer === undefined) {
        sum.missing += 1;
      }
      const facts = factsOf.get(probe.id) || probe.facts;
      const hits = facts.filter((fact) => new RegExp(fact, 'im').test(answer || '')).length;
      sum.facts += hits;
      // Stale: a fact missed and a stale or wrong-project value given.
      const isStale = hits < facts.length && (wrongOf.get(probe.id) || []).some((fact) => new RegExp(fact, 'im').test(answer || ''));
      sum.stale += isStale ? 1 : 0;
      sum.of += facts.length;
      const key = `${session.arm} ${probe.id}`;
      perProbe.set(key, `${perProbe.get(key) || ''}${hits}/${facts.length}${isStale ? '!' : ''} `);
    }
    totals.set(session.arm, sum);
  }
  for (const [arm, sum] of totals) {
    console.log(`${arm.padEnd(6)} sessions ${sum.sessions}  facts ${sum.facts}/${sum.of}  stale ${sum.stale}  unanswered ${sum.missing}  `
      + `tokens ${sum.tokens}  tool calls ${sum.tools}  seconds ${sum.seconds}  `
      + `start chars ${sum.start}  recall chars ${sum.recall}`);
  }
  if (args.includes('--probes')) {
    for (const [key, line] of [...perProbe].sort()) {
      console.log(`${key.padEnd(28)} ${line}`);
    }
  }
}

// Run as a script, not when bench/sim.mjs imports the helpers above.
const isMain = resolve(process.argv[1] || '') === fileURLToPath(import.meta.url);
const [command, ...rest] = isMain ? process.argv.slice(2) : ['import'];
if (command === 'import') {
  // Imported: nothing to run.
} else if (command === 'prepare') {
  prepare(rest);
} else if (command === 'claude') {
  prepare(rest, true);
} else if (command === 'score') {
  score(rest);
} else {
  console.log('usage: agent-ab.mjs prepare|claude <out> <arm>=<dir>... [--reps N] [--size N] [--sets ...] | score <out> [--probes]');
}
