#!/usr/bin/env node
// Notice replay: runs two versions of the Stop and UserPromptSubmit hooks on
// real Claude Code transcripts, at every turn a host's own notice started
// (a background command that ended, a compaction summary) and at every stop
// that got a nudge, so a change to what counts as a request is judged on
// what really happened. No model runs.
//
//   node bench/notice-replay.mjs <base checkout> [transcripts folder] [newest N]
//
// Each session is replayed in order with its own fresh recall state, the
// transcript cut at each stop. Prints, per version, the nudges sent, how many
// quoted a notice, and the characters of leads sent for notices. Nothing of
// the transcripts is printed or kept: the cut copies are deleted.

import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(dirname(fileURLToPath(import.meta.url)));
const NOTICE = /^\s*(<system-reminder>\s*)?(<task-notification>|\[SYSTEM NOTIFICATION|This session is being continued)/;
const NUDGE = /You read code for this task|The vault line you wrote/;
const QUOTED_NOTICE = /in its words \("\s*(<system-reminder>\s*)?(<task-notification>|\[SYSTEM NOTIFICATION|This session is being continued)/;
const WORKERS = 6;

const [base, folder = join(homedir(), '.claude', 'projects'), newest = '40'] = process.argv.slice(2);
if (!base) {
  console.error('usage: node bench/notice-replay.mjs <base checkout> [transcripts folder] [newest N]');
  process.exit(2);
}

function textOf(entry) {
  const content = entry.message?.content;
  if (typeof content === 'string') {
    return content;
  }
  return Array.isArray(content) ? content.filter((part) => part.type === 'text').map((part) => part.text || '').join('\n') : '';
}

// Where the session stopped: before a nudge, and at the end of each turn a
// notice started. Notices are what the prompt hook was given.
function stopsOf(lines) {
  const stops = new Set();
  const notices = [];
  let isNoticeTurn = false;
  let cwd = '';
  lines.forEach((line, index) => {
    let entry = null;
    try {
      entry = JSON.parse(line);
    } catch {
      return;
    }
    cwd ||= entry.cwd || '';
    const text = entry.type === 'user' ? textOf(entry) : '';
    if (text === '') {
      return;
    }
    const isNudge = NUDGE.test(text) && entry.isMeta === true;
    const isPrompt = entry.isMeta !== true;
    if (isNudge || (isPrompt && isNoticeTurn)) {
      stops.add(index);
    }
    if (isPrompt) {
      isNoticeTurn = NOTICE.test(text);
      if (isNoticeTurn && !entry.isCompactSummary) {
        notices.push(text);
      }
    }
  });
  if (isNoticeTurn) {
    stops.add(lines.length);
  }
  return { stops: [...stops].sort((a, b) => a - b), notices, cwd };
}

function hook(root, command, payload, config) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(root, 'hooks', 'snawys.mjs'), command], { env: { ...process.env, CLAUDE_CONFIG_DIR: config } });
    let out = '';
    child.stdout.on('data', (part) => { out += part; });
    child.on('close', () => done(out));
    child.stdin.end(JSON.stringify(payload));
  });
}

async function replay(root, session, work, label) {
  const tally = { nudges: 0, onNotice: 0, leads: 0 };
  const config = join(work, `config-${label}`);
  for (const stop of session.stops) {
    const path = join(work, `${label}.jsonl`);
    writeFileSync(path, session.lines.slice(0, stop).join('\n'));
    const out = await hook(root, 'stop', { transcript_path: path, session_id: 'replay', cwd: session.cwd, stop_hook_active: false }, config);
    const reason = out === '' ? '' : JSON.parse(out).reason;
    tally.nudges += reason === '' ? 0 : 1;
    tally.onNotice += QUOTED_NOTICE.test(reason) ? 1 : 0;
  }
  for (const prompt of session.notices) {
    const out = await hook(root, 'prompt', { prompt, session_id: 'leads', cwd: session.cwd }, config);
    tally.leads += out === '' ? 0 : JSON.parse(out).hookSpecificOutput.additionalContext.length;
  }
  return tally;
}

const files = readdirSync(folder, { recursive: true }).filter((name) => name.endsWith('.jsonl') && !name.includes('subagents'))
  .map((name) => join(folder, name)).map((path) => ({ path, at: statSync(path).mtimeMs })).sort((a, b) => b.at - a.at);
const sessions = [];
for (const { path } of files) {
  if (sessions.length >= Number(newest)) {
    break;
  }
  const lines = readFileSync(path, 'utf8').split('\n').filter(Boolean);
  const session = { lines, ...stopsOf(lines) };
  if (session.stops.length > 0) {
    sessions.push(session);
  }
}
const totals = { base: { nudges: 0, onNotice: 0, leads: 0 }, here: { nudges: 0, onNotice: 0, leads: 0 } };
const queue = [...sessions];
await Promise.all(Array.from({ length: WORKERS }, async () => {
  while (queue.length > 0) {
    const session = queue.pop();
    const work = mkdtempSync(join(tmpdir(), 'snawys-notice-'));
    try {
      for (const [label, root] of [['base', base], ['here', HERE]]) {
        const tally = await replay(root, session, work, label);
        Object.keys(tally).forEach((key) => { totals[label][key] += tally[key]; });
      }
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }
}));
const count = (key) => sessions.reduce((sum, session) => sum + session[key].length, 0);
console.log(`${sessions.length} sessions, ${count('stops')} stops, ${count('notices')} notices`);
for (const [label, tally] of Object.entries(totals)) {
  console.log(`${label}: ${tally.nudges} nudges, ${tally.onNotice} quoting a notice, ${tally.leads} characters of leads for notices`);
}
