#!/usr/bin/env node
// Learn loop A/B: does a task that had to dig leave the vault so that a
// fresh session asked the same thing in other words finds it? Each version
// runs its own hooks, as agent-ab.mjs does, on its own copy of the mock
// project, in three steps, each answered by fresh subagents:
//
//   node bench/learn-ab.mjs prepare <out> <arm>=<plugin dir> [<arm>=<dir>...]
//       s1: a session asked a question the vault cannot answer, free to
//       read the project and write the vault, as Claude Code would be.
//   node bench/learn-ab.mjs stop <out>
//       runs the version's Stop hook on what s1 did (the code it read, the
//       vault lines it wrote); when the hook blocks, writes n<k>: the same
//       session shown the hook's feedback. Run it again after each n<k>.
//   node bench/learn-ab.mjs again <out>
//       s2: a fresh session on the vault s1 left, asked in other words,
//       read only.
//   node bench/learn-ab.mjs score <out>
//
// Each step's folder gets brief.md; save the subagent's last message as
// answers.md and { tokens, tools, seconds } as stats.json beside it.

import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const benchDir = dirname(fileURLToPath(import.meta.url));
const TASKS = JSON.parse(readFileSync(join(benchDir, 'learn-tasks.json'), 'utf8')).tasks;
const SKIPPED_COPY = new Set(['.git', 'node_modules']);
const ANSWER_HEAD = /^###\s+(\S+)\s*$/;
const MAX_NUDGES = 2;

function hook(pluginDir, command, payload, env) {
  const run = spawnSync(process.execPath, [join(pluginDir, 'hooks', 'snawys.mjs'), command], {
    input: JSON.stringify(payload), encoding: 'utf8', cwd: payload.cwd, env: { ...process.env, ...env },
  });
  const isJson = run.stdout.trim().startsWith('{');
  return { text: isJson ? '' : run.stdout, json: isJson ? JSON.parse(run.stdout) : null };
}

function contextOf(result) {
  return result.json?.hookSpecificOutput?.additionalContext || result.text;
}

function read(path) {
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

function sections(text) {
  const found = new Map();
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const head = line.match(ANSWER_HEAD);
    if (head) {
      current = head[1];
      found.set(current, '');
      continue;
    }
    if (current) {
      found.set(current, `${found.get(current)}${line}\n`);
    }
  }
  return found;
}

function filesUnder(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    files.push(...(entry.isDirectory() ? filesUnder(path) : [path]));
  }
  return files;
}

// The vault lines a task added, as the Edit calls that would have added
// them, so the Stop hook sees the writes it would see in a transcript.
function vaultEdits(before, after) {
  const edits = [];
  for (const path of filesUnder(after)) {
    const old = new Set(read(join(before, relative(after, path))).split('\n'));
    const added = read(path).split('\n').filter((line) => !old.has(line));
    if (added.length > 0) {
      edits.push({ name: 'Edit', input: { file_path: path, old_string: '', new_string: added.join('\n') } });
    }
  }
  return edits;
}

function intro(cwd, ws, vault, isWriter) {
  const access = isWriter
    ? `you may read anything under ${ws} (Read, Grep, Glob, read-only Bash) and edit notes under ${vault}`
      + ' (Edit, Write), as the context asks. Do not write anywhere else or open anything outside that folder.'
    : `you may read anything under ${ws} (Read, Grep, Glob, read-only Bash). Do not open anything outside`
      + ' that folder, and do not write files.';
  return [
    'You are standing in for a Claude Code session, to test how well its context serves it. Work exactly as',
    `that session would: its working folder is ${cwd}, and ${access}`,
    'Follow the instructions in the context below as that session would follow them.',
  ];
}

function sessionText(start, prompt, context) {
  return [
    '', '<system-reminder>', `SessionStart hook additional context: ${start}`, '</system-reminder>', '',
    '--- user message ---',
    ...(context ? ['<system-reminder>', `UserPromptSubmit hook additional context: ${context}`, '</system-reminder>'] : []),
    prompt,
  ];
}

function arms(args) {
  return args.filter((arg) => arg.includes('=') && !arg.startsWith('--'))
    .map((arg) => ({ name: arg.split('=')[0], dir: resolve(arg.slice(arg.indexOf('=') + 1)) }));
}

function session(plugin, ws, id, prompt) {
  const cwd = join(ws, 'kettle');
  const env = { SNAWYS_VAULT: join(ws, 'vault'), CLAUDE_CONFIG_DIR: join(ws, '..', 'config') };
  const payload = { cwd, session_id: id };
  const start = [contextOf(hook(plugin, 'session-start', payload, env)), contextOf(hook(plugin, 'project', payload, env))]
    .filter(Boolean).join('\n');
  const context = contextOf(hook(plugin, 'prompt', { ...payload, prompt }, env));
  return { cwd, env, start, context };
}

function prepare(args) {
  const out = resolve(args[0]);
  const manifest = { runs: [] };
  for (const arm of arms(args)) {
    for (const task of TASKS) {
      const dir = join(out, arm.name, task.id);
      const ws = join(dir, 'ws');
      mkdirSync(join(dir, 's1'), { recursive: true });
      cpSync(join(benchDir, 'mock'), ws, { recursive: true, filter: (path) => !SKIPPED_COPY.has(path.split(/[\\/]/).pop()) });
      cpSync(join(ws, 'vault'), join(dir, 'vault-before'), { recursive: true });
      const { cwd, start, context } = session(arm.dir, ws, `${task.id}-s1`, task.ask);
      const lines = [...intro(cwd, ws, join(ws, 'vault'), true), ...sessionText(start, task.ask, context), '',
        `Answer the message under a line \`### ${task.id}\`. Then, under a line \`### reads\`, list every file`,
        'outside the vault that you opened or searched, one path per line. Output nothing else.'];
      writeFileSync(join(dir, 's1', 'brief.md'), `${lines.join('\n')}\n`);
      manifest.runs.push({ arm: arm.name, plugin: arm.dir, task: task.id, dir: relative(out, dir) });
    }
  }
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 1));
  console.log(`${manifest.runs.length} s1 briefs in ${out}`);
}

function steps(dir) {
  return readdirSync(dir).filter((name) => /^n\d+$/.test(name)).sort();
}

function stop(args) {
  const out = resolve(args[0]);
  const { runs } = JSON.parse(read(join(out, 'manifest.json')));
  for (const run of runs) {
    const dir = join(out, run.dir);
    const task = TASKS.find((item) => item.id === run.task);
    const nudges = steps(dir);
    const last = nudges.length > 0 ? nudges[nudges.length - 1] : 's1';
    const isAnswered = existsSync(join(dir, last, 'answers.md'));
    const isDone = !isAnswered || existsSync(join(dir, last, 'stop.json')) || nudges.length >= MAX_NUDGES;
    if (isDone) {
      continue;
    }
    const ws = join(dir, 'ws');
    const reads = (sections(read(join(dir, 's1', 'answers.md'))).get('reads') || '').split('\n')
      .map((line) => line.replace(/^[-*\s`]+|[`\s]+$/g, '')).filter(Boolean)
      .map((path) => ({ name: 'Read', input: { file_path: resolve(join(ws, 'kettle'), path) } }));
    const calls = [...reads, ...vaultEdits(join(dir, 'vault-before'), join(ws, 'vault'))];
    const transcript = [
      { type: 'user', message: { role: 'user', content: task.ask } },
      { type: 'assistant', message: { role: 'assistant', content: calls.map((call, at) => ({ type: 'tool_use', id: `t${at}`, ...call })) } },
    ].map((entry) => JSON.stringify(entry)).join('\n');
    writeFileSync(join(dir, last, 'transcript.jsonl'), `${transcript}\n`);
    const env = { SNAWYS_VAULT: join(ws, 'vault'), CLAUDE_CONFIG_DIR: join(dir, 'config') };
    const payload = { cwd: join(ws, 'kettle'), session_id: `${task.id}-s1`, transcript_path: join(dir, last, 'transcript.jsonl'),
      stop_hook_active: last !== 's1' };
    const result = hook(run.plugin, 'stop', payload, env).json;
    writeFileSync(join(dir, last, 'stop.json'), JSON.stringify({ calls: calls.length, result }, null, 1));
    if (result?.decision !== 'block') {
      continue;
    }
    const next = `n${nudges.length + 1}`;
    mkdirSync(join(dir, next));
    const s1 = read(join(dir, 's1', 'brief.md')).split('\n\nAnswer the message under')[0];
    const reply = sections(read(join(dir, last, 'answers.md'))).get(last === 's1' ? task.id : 'done') || '';
    const lines = [s1, '', '--- your reply ---', reply.trim(), '', '--- then ---',
      `Stop hook feedback: ${result.reason}`, '',
      'Do what the feedback asks, then answer under a line `### done` with one line. Output nothing else.'];
    writeFileSync(join(dir, next, 'brief.md'), `${lines.join('\n')}\n`);
    console.log(`${run.arm}/${run.task}: ${next}`);
  }
}

function again(args) {
  const out = resolve(args[0]);
  const { runs } = JSON.parse(read(join(out, 'manifest.json')));
  for (const run of runs) {
    const dir = join(out, run.dir);
    const task = TASKS.find((item) => item.id === run.task);
    const ws = join(dir, 'ws');
    mkdirSync(join(dir, 's2'), { recursive: true });
    const { cwd, start, context } = session(run.plugin, ws, `${task.id}-s2`, task.again);
    const lines = [...intro(cwd, ws, join(ws, 'vault'), false), ...sessionText(start, task.again, context), '',
      `Answer the message under a line \`### ${task.id}\`. Output nothing else.`];
    writeFileSync(join(dir, 's2', 'brief.md'), `${lines.join('\n')}\n`);
    writeFileSync(join(dir, 's2', 'context.json'), JSON.stringify({ start, context }));
  }
  console.log(`${runs.length} s2 briefs`);
}

function score(args) {
  const out = resolve(args[0]);
  const { runs } = JSON.parse(read(join(out, 'manifest.json')));
  const totals = new Map();
  for (const run of runs) {
    const dir = join(out, run.dir);
    const task = TASKS.find((item) => item.id === run.task);
    const facts = task.facts.map((fact) => new RegExp(fact, 'im'));
    const answer = sections(read(join(dir, 's2', 'answers.md'))).get(task.id) || '';
    const stats = JSON.parse(read(join(dir, 's2', 'stats.json')) || '{}');
    const { start = '', context = '' } = JSON.parse(read(join(dir, 's2', 'context.json')) || '{}');
    const sum = totals.get(run.arm) || { tasks: 0, wrote: 0, nudges: 0, held: 0, facts: 0, of: 0, tokens: 0, tools: 0, seconds: 0 };
    const wrote = vaultEdits(join(dir, 'vault-before'), join(dir, 'ws', 'vault')).length > 0;
    const held = facts.every((fact) => fact.test(`${start}\n${context}`));
    const hits = facts.filter((fact) => fact.test(answer)).length;
    sum.tasks += 1;
    sum.wrote += wrote ? 1 : 0;
    sum.nudges += steps(dir).length;
    sum.held += held ? 1 : 0;
    sum.facts += hits;
    sum.of += facts.length;
    sum.tokens += stats.tokens || 0;
    sum.tools += stats.tools || 0;
    sum.seconds += stats.seconds || 0;
    totals.set(run.arm, sum);
    console.log(`${run.arm} ${task.id.padEnd(8)} wrote ${wrote ? 'y' : 'n'}  nudges ${steps(dir).length}  `
      + `fact in s2 context ${held ? 'y' : 'n'}  s2 facts ${hits}/${facts.length}  s2 tools ${stats.tools ?? '-'}`);
  }
  for (const [arm, sum] of totals) {
    console.log(`${arm.padEnd(6)} tasks ${sum.tasks}  vault written ${sum.wrote}  nudges ${sum.nudges}  `
      + `s2 context held the fact ${sum.held}  s2 facts ${sum.facts}/${sum.of}  `
      + `s2 tokens ${sum.tokens}  s2 tool calls ${sum.tools}  s2 seconds ${sum.seconds}`);
  }
}

const [command, ...rest] = process.argv.slice(2);
const commands = { prepare, stop, again, score };
if (!commands[command]) {
  console.error('usage: learn-ab.mjs prepare|stop|again|score <out> ...');
  process.exit(1);
}
commands[command](rest);
