#!/usr/bin/env node
// Cross-platform hook entry point for the snawys_law plugin.
//
// One node process replaces bash + cat + jq, so the same hooks.json works on
// Windows and on Linux. Node is guaranteed: Claude Code runs on it.
//
//   node snawys.mjs log           fold repeated log lines from stdin
//   node snawys.mjs law           print the answering rules
//   node snawys.mjs session-start stamp the session, print the rules
//   node snawys.mjs codex-reminder  occasionally repeat the tool rule after a Codex tool call
//   node snawys.mjs project       print the session project's notes
//     (session-start and project take --envelope for Codex: JSON additionalContext)
//   node snawys.mjs subagent      the subagent rules, wrapped for SubagentStart
//   node snawys.mjs subagent-project  the project's notes, wrapped for SubagentStart
//   node snawys.mjs prompt        the vault lines matching the prompt, for UserPromptSubmit
//   node snawys.mjs stop          ask once for a vault line when the task read code, for Stop
//   node snawys.mjs statusline    print the badge
//   node snawys.mjs --self-test   check the checkable parts

import {
  readFileSync, writeFileSync, lstatSync, readdirSync, mkdtempSync, mkdirSync, rmSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert';
import { projectForCwd, frontmatterFolders, frontmatterMemory } from '../lib/vault.mjs';
import {
  rulesText, projectText, startPart, PART_BUDGET, CODEX_TOOL_RULE,
} from '../lib/law.mjs';
import { recallText, terms } from '../lib/recall.mjs';
import { stopNudge, isNoticeText, isNudgeText } from '../lib/learn.mjs';
import { compactLog } from '../lib/logs.mjs';

const UNSAFE_ID_CHARS = /[^A-Za-z0-9-]/g;
// Some Windows shells prepend a UTF-8 BOM when they pipe; JSON.parse chokes on it.
const LEADING_BOM = /^﻿/;
const BADGE_ON = '\u001b[38;5;71m[SNAWYS LAW]\u001b[0m';
const BADGE_OFF = '\u001b[38;5;131m[SNAWYS LAW: OFF]\u001b[0m';
const STATUSLINE_DISABLED = '0';
import { reminder } from '../lib/codex-tools.mjs';
const CODEX_REMINDER_INTERVAL = 8;
// One file per started session, so sessions running side by side each
// keep their badge. Stamps older than a week are pruned at session start.
const STAMPS_NAME = '.snawys-law-sessions';
const STAMP_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// What recall has shown each session, one JSON list of line keys per
// session, so a later prompt does not resend the same note text. Emptied at
// SessionStart, which also fires on resume, clear and compaction, when the
// context starts over.
const RECALL_STATE_NAME = '.snawys-law-recall';
const STATE_EXT = '.json';

const configDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
const stampsDir = join(configDir, STAMPS_NAME);
const recallStateDir = join(configDir, RECALL_STATE_NAME);

async function readStdin() {
  const noInput = process.stdin.isTTY === true;
  if (noInput) {
    return '';
  }
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8').replace(LEADING_BOM, '');
}

function payloadField(payload, name) {
  try {
    const value = JSON.parse(payload)[name];
    const isString = typeof value === 'string';
    return isString ? value : '';
  } catch {
    return '';
  }
}

// Session ids name files under the config folder, so anything that is not
// id-shaped is stripped rather than trusted: no separators, no dots.
function sessionIdFrom(payload) {
  return payloadField(payload, 'session_id').replace(UNSAFE_ID_CHARS, '');
}

function pruneStale(dir) {
  mkdirSync(dir, { recursive: true });
  const oldest = Date.now() - STAMP_MAX_AGE_MS;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const isStale = lstatSync(path).mtimeMs < oldest;
    if (isStale) {
      rmSync(path, { force: true });
    }
  }
}

// A resumed session keeps its recall state: the host replays the leads it
// was shown, so they are not sent again.
function stampSession(session, isResumed = false) {
  pruneStale(stampsDir);
  writeFileSync(join(stampsDir, session), '');
  pruneStale(recallStateDir);
  if (!isResumed) {
    rmSync(join(recallStateDir, session + STATE_EXT), { force: true });
  }
}

// The recall state of a session; a session without an id gets a fresh one
// each prompt, which only costs repeats.
function loadRecallSession(session) {
  const hasSession = session !== '';
  if (!hasSession) {
    return { shown: new Set() };
  }
  try {
    const path = join(recallStateDir, session + STATE_EXT);
    const isFile = lstatSync(path).isFile();
    return { shown: new Set(isFile ? JSON.parse(readFileSync(path, 'utf8')) : []) };
  } catch {
    return { shown: new Set() };
  }
}

function saveRecallSession(session, state) {
  const hasSession = session !== '';
  if (!hasSession) {
    return;
  }
  mkdirSync(recallStateDir, { recursive: true });
  writeFileSync(join(recallStateDir, session + STATE_EXT), JSON.stringify([...state.shown]));
}

function promptTextOf(content) {
  const isString = typeof content === 'string';
  if (isString) {
    return content;
  }
  return Array.isArray(content)
    ? content.filter((part) => part.type === 'text').map((part) => part.text || '').join('\n') : '';
}

// Every string a resumed session's context still holds: the strings of its
// transcript after the last compaction (Claude Code's compact_boundary,
// Codex's compacted item), which the host replays.
// A transcript too big or unreadable holds nothing, so the text is resent.
const MAX_TRANSCRIPT_BYTES = 64 * 1024 * 1024;
const MIN_HELD_CHARS = 200;

function heldStrings(transcriptPath) {
  let lines = [];
  try {
    const isSmall = lstatSync(transcriptPath).size <= MAX_TRANSCRIPT_BYTES;
    lines = isSmall ? readFileSync(transcriptPath, 'utf8').split('\n') : [];
  } catch {
    return [];
  }
  let held = [];
  const collect = (value) => {
    if (typeof value === 'string') {
      if (value.length >= MIN_HELD_CHARS) {
        held.push(value);
      }
      return;
    }
    if (value && typeof value === 'object') {
      Object.values(value).forEach(collect);
    }
  };
  for (const line of lines) {
    let entry = null;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const isCompaction = (entry?.type === 'system' && entry.subtype === 'compact_boundary')
      || entry?.type === 'compacted';
    if (isCompaction) {
      held = [];
      continue;
    }
    collect(entry);
  }
  return held;
}

// One SessionStart part: the source tells a resume (context replayed) from
// a new session, a clear or a compaction (context starts over).
// Codex counts only additionalContext against the hook output limit its
// hooks file raises, so its start parts come wrapped (`--envelope`).
function startOutput(payload, text) {
  const source = payloadField(payload, 'source');
  const transcript = payloadField(payload, 'transcript_path');
  const part = startPart(text, { source, heldStrings: () => heldStrings(transcript) });
  const isWrapped = process.argv.includes('--envelope') && part !== '';
  const envelope = { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: part } };
  return isWrapped ? JSON.stringify(envelope) : part;
}

// Claude Code marks who a user message came from, and its own summaries.
const HUMAN = 'human';

function isNotice(entry, text) {
  const origin = entry.origin?.kind;
  const isFromHost = typeof origin === 'string' && origin !== HUMAN;
  return isFromHost || entry.isCompactSummary === true || (origin !== HUMAN && isNoticeText(text));
}

// The user's last prompt and the tool calls since, from a Claude Code
// transcript. A nudge or a notice the host logged as a user message is not
// a prompt.
function lastTask(transcriptPath) {
  let lines = [];
  try {
    lines = readFileSync(transcriptPath, 'utf8').split('\n');
  } catch {
    return { prompt: '', calls: [] };
  }
  let calls = [];
  let prompt = '';
  for (const line of lines) {
    let entry = null;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const content = entry?.message?.content;
    const text = entry.type === 'user' ? promptTextOf(content) : '';
    const isPrompt = text !== '' && entry.isMeta !== true && !isNudgeText(text) && !isNotice(entry, text);
    if (isPrompt) {
      calls = [];
      prompt = text;
      continue;
    }
    const isAssistant = entry.type === 'assistant' && Array.isArray(content);
    if (isAssistant) {
      for (const part of content.filter((block) => block.type === 'tool_use')) {
        calls.push({ name: part.name, input: part.input });
      }
    }
  }
  return { prompt, calls };
}

// Which learn nudges a session's current prompt already got, so each comes
// once: { prompt, lesson, miss } beside the session's recall state.
function learnStatePath(session) {
  return join(recallStateDir, `${session}.learn${STATE_EXT}`);
}

function sentNudges(session, prompt, isContinued) {
  // Without a session there is no memory: a continued stop gets nothing.
  const hasSession = session !== '';
  if (!hasSession) {
    return { lesson: isContinued, miss: isContinued };
  }
  try {
    const path = learnStatePath(session);
    const state = lstatSync(path).isFile() ? JSON.parse(readFileSync(path, 'utf8')) : {};
    const isSamePrompt = state.prompt === prompt;
    if (isSamePrompt) {
      return { lesson: state.lesson === true, miss: state.miss === true };
    }
  } catch {
    // No state yet for this session.
  }
  // Continued by another stop hook: keep the old once-per-task rule.
  return { lesson: isContinued, miss: isContinued };
}

function recordNudge(session, prompt, sent, kind) {
  const hasSession = session !== '';
  if (!hasSession) {
    return;
  }
  mkdirSync(recallStateDir, { recursive: true });
  writeFileSync(learnStatePath(session), JSON.stringify({ prompt, ...sent, [kind]: true }));
}

// Only a regular file counts: a symlink planted under the name is refused.
function isStamped(session) {
  try {
    return lstatSync(join(stampsDir, session)).isFile();
  } catch {
    return false;
  }
}

function codexReminder(session, payload) {
  const hasSession = session !== '' && isStamped(session);
  if (!hasSession) return '';
  const additionalContext = reminder(join(stampsDir, session), JSON.parse(payload));
  return additionalContext ? JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext },
  }) : '';
}

function selfTest() {
  assert.equal(sessionIdFrom('{"session_id":"ab-12"}'), 'ab-12');
  assert.equal(sessionIdFrom('{"session_id":"a\\u001b[31mb/../c"}'), 'a31mbc');
  assert.equal(sessionIdFrom('not json'), '');
  assert.equal(sessionIdFrom('{"session_id":42}'), '');
  assert.ok(rulesText().length <= PART_BUDGET, 'rules fit one hook output');
  assert.match(rulesText(), /ANSWERING/);
  assert.doesNotMatch(rulesText({ isSubagent: true }), /ANSWERING/);
  const note = '---\nfolders:\n  - "C:\\\\a b"\n  - /srv/x\nother: 1\n---\n# x';
  assert.deepEqual(frontmatterFolders(note), ['C:\\\\a b', '/srv/x']);
  assert.deepEqual(frontmatterFolders('# no frontmatter'), []);
  const hub = '---\nproject: "/srv/y"  # moved\ntags: [a]\n---\n# y';
  assert.deepEqual(frontmatterFolders(hub), ['/srv/y']);
  assert.equal(frontmatterMemory('---\nfolders:\n  - ..\nmemory: "Memory/x"\n---\nmemory: no'), 'Memory/x');
  assert.equal(frontmatterMemory('# no frontmatter\nmemory: no'), '');
  const root = resolve('/srv/x');
  const projects = [
    { name: 'outer', folders: [root] },
    { name: 'inner', folders: [join(root, 'sub')] },
  ];
  assert.equal(projectForCwd(projects, join(root, 'sub', 'deep')).name, 'inner');
  assert.equal(projectForCwd(projects, root).name, 'outer');
  assert.equal(projectForCwd(projects, resolve('/srv/xy')), null);
  assert.equal(projectForCwd(projects, ''), null);
  assert.deepEqual(terms('Landings pushed the pounce_reach'), ['land', 'push', 'pounce_reach', 'pounce', 'reach']);
  recallSelfTest();
  projectSelfTest();
  carriedSelfTest();
  stopSelfTest();
  pluginNotesSelfTest();
  resumeSelfTest();
  codexHooksSelfTest();
  console.log('self-test passed');
  return 0;
}

// Plugin work inside the repo already loads the plugin's rules and hub, so
// the rules do not ask to read them again; outside the repo they do.
function pluginNotesSelfTest() {
  const repo = fileURLToPath(new URL('..', import.meta.url));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toUpperCase() !== 'SNAWYS_VAULT'));
  const start = (cwd) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'session-start'], {
    input: JSON.stringify({ cwd }), encoding: 'utf8', cwd, env,
  }).stdout;
  assert.doesNotMatch(start(repo), /Read SL Rules\.md/);
  assert.match(start(repo), /its rules and hub are below/);
  assert.match(start(tmpdir()), /Read SL Rules\.md and Snawys Law\.md/);
}

// Only Codex gets the tool rule and the periodic reminder.
function codexHooksSelfTest() {
  const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8')).hooks;
  const claude = read('./hooks.json');
  const { PostToolUse, ...codex } = read('./codex-hooks.json');
  assert.match(PostToolUse[0].hooks[0].command, / codex-reminder$/);
  assert.ok(!rulesText().includes(CODEX_TOOL_RULE));
  assert.deepEqual(Object.keys(codex), Object.keys(claude));
  for (const event of Object.keys(claude)) {
    const handlers = (hooks) => hooks[event].flatMap((group) => group.hooks);
    handlers(codex).forEach((handler, index) => {
      assert.equal(handler.command.replace(' --envelope', ''), handlers(claude)[index].command);
      assert.ok(handler.additionalContextLimit >= 6000);
    });
  }
  const wrapped = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'session-start', '--envelope'], {
    input: '{}', encoding: 'utf8',
  }).stdout;
  const rules = JSON.parse(wrapped).hookSpecificOutput.additionalContext;
  assert.match(rules, /ANSWERING/);
  assert.ok(rules.includes(CODEX_TOOL_RULE));
  assert.ok(rules.length <= PART_BUDGET);
  const root = mkdtempSync(join(tmpdir(), 'snawys-tools-'));
  try {
    const run = (command, session_id, event = {}) => {
      const result = spawnSync(process.execPath, [fileURLToPath(import.meta.url), command], {
        env: { ...process.env, CLAUDE_CONFIG_DIR: root },
        input: JSON.stringify({ session_id, ...event }), encoding: 'utf8',
      });
      assert.equal(result.status, 0, result.stderr);
      return result.stdout;
    };
    run('session-start', 'one');
    run('session-start', 'two');
    for (let i = 1; i <= CODEX_REMINDER_INTERVAL; i++) {
      const output = run('codex-reminder', 'one');
      const isDue = i === CODEX_REMINDER_INTERVAL;
      assert.equal(output, isDue ? JSON.stringify({
        hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: 'Reuse results, batch checks, wait for builds. Stop once verified.' },
      }) : '');
    }
    assert.equal(run('codex-reminder', 'two'), '');
    assert.equal(run('codex-reminder', 'one'), '');
    const repeated = [
      ['Read', { file_path: 'sample' }, /Reuse unchanged output/],
      ['exec_command', { cmd: 'git status' }, /Reuse the Git result/],
      ['write_stdin', { session_id: 4, yield_time_ms: 300 }, /Wait for completion/],
    ];
    for (const [tool_name, tool_input, advice] of repeated) {
      const event = { tool_name, tool_input };
      assert.equal(run('codex-reminder', 'two', event), '');
      assert.match(run('codex-reminder', 'two', event), advice);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// A resumed session whose transcript holds the start text gets none again;
// a new session, a compaction, or a transcript cut at a compaction gets it.
function resumeSelfTest() {
  const root = mkdtempSync(join(tmpdir(), 'snawys-resume-'));
  const transcript = join(root, 't.jsonl');
  const start = (source) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'session-start'], {
    input: JSON.stringify({ cwd: root, session_id: 'r1', source, transcript_path: transcript }),
    encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: join(root, 'config') },
  }).stdout;
  const rules = start('startup');
  assert.match(rules, /ANSWERING/);
  const held = { type: 'attachment', attachment: { type: 'hook_additional_context', content: [rules] } };
  writeFileSync(transcript, `${JSON.stringify(held)}\n`);
  assert.equal(start('resume'), '');
  assert.equal(start('fork'), '');
  assert.equal(start('compact'), rules);
  assert.equal(start('clear'), rules);
  writeFileSync(transcript, `${JSON.stringify(held)}\n${JSON.stringify({ type: 'system', subtype: 'compact_boundary' })}\n`);
  assert.equal(start('resume'), rules);
  rmSync(join(root, 't.jsonl'));
  assert.equal(start('resume'), rules);
  rmSync(root, { recursive: true, force: true });
}

// Drives the stop hook on scratch transcripts: two code reads and no vault
// write get one nudge; a write, or a stop already continued, gets none.
function stopSelfTest() {
  const root = mkdtempSync(join(tmpdir(), 'snawys-stop-'));
  const vault = join(root, 'vault');
  const read = (path) => ({ type: 'tool_use', name: 'Read', input: { file_path: path } });
  const transcript = (blocks) => {
    const path = join(root, `t${Math.random()}.jsonl`);
    const entries = [
      { type: 'user', message: { role: 'user', content: 'old task' } },
      { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Edit', input: { file_path: join(vault, 'a.md') } }] } },
      { type: 'user', message: { role: 'user', content: 'where is it?' } },
      { type: 'assistant', message: { content: blocks } },
    ];
    writeFileSync(path, entries.map((entry) => JSON.stringify(entry)).join('\n'));
    return path;
  };
  const stop = (path, active) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'stop'], {
    input: JSON.stringify({ transcript_path: path, stop_hook_active: active }),
    encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: vault },
  }).stdout;
  const codeOnly = transcript([read('/src/a.rs'), read('/src/b.rs')]);
  assert.equal(JSON.parse(stop(codeOnly, false)).decision, 'block');
  assert.equal(stop(codeOnly, true), '');
  const withLesson = transcript([read('/src/a.rs'), read('/src/b.rs'),
    { type: 'tool_use', name: 'mcp__plugin_snawys_law_vault__vault_append', input: { note: 'x', text: 'y' } }]);
  assert.equal(stop(withLesson, false), '');
  assert.equal(stop(transcript([read('/src/a.rs'), read(join(vault, 'n.md'))]), false), '');
  // A lesson no recall brings back for its request gets one more nudge per
  // prompt; a session remembers it was sent.
  const config = join(root, 'config');
  const stopIn = (path, active, extra) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'stop'], {
    input: JSON.stringify({ transcript_path: path, stop_hook_active: active, session_id: 's2', ...extra }),
    encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: vault, CLAUDE_CONFIG_DIR: config },
  }).stdout;
  const mock = fileURLToPath(new URL('../bench/mock/', import.meta.url));
  const lessonFor = (prompt, session) => {
    const path = join(root, `${session}.jsonl`);
    writeFileSync(path, [
      { type: 'user', message: { role: 'user', content: prompt } },
      { type: 'assistant', message: { content: [read('/src/a.rs'), read('/src/b.rs'), { type: 'tool_use',
        name: 'mcp__plugin_snawys_law_vault__vault_append', input: { note: 'x', text: 'the eaves_gutter holds the hornets nest' } }] } },
    ].map((entry) => JSON.stringify(entry)).join('\n'));
    return () => spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'stop'], {
      input: JSON.stringify({ transcript_path: path, session_id: session, cwd: join(mock, 'kettle') }),
      encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: join(mock, 'vault'), CLAUDE_CONFIG_DIR: config },
    }).stdout;
  };
  const stopUnfound = lessonFor('Why did the breaker trip when the kettle boiled?', 's2');
  const miss = JSON.parse(stopUnfound());
  assert.equal(miss.decision, 'block');
  assert.match(miss.reason, /does not come back in the vault leads[\s\S]*"Why did the breaker trip/);
  assert.equal(stopUnfound(), '');
  // Words too everyday to find any line: no rewording would help.
  for (const [index, prompt] of ['done', 'yes.', 'where is it?'].entries()) {
    assert.equal(lessonFor(prompt, `short${index}`)(), '', prompt);
  }
  const first = JSON.parse(stopIn(codeOnly, false, { session_id: 's3' }));
  assert.match(first.reason, /Start the line with what the request asked, in its words \("where is it\?"\)/);
  assert.equal(stopIn(codeOnly, true, { session_id: 's3' }), '');
  // Work after a host's notice belongs to the user's last request: the
  // nudge quotes that one, once, and never the notice.
  const notices = [
    { type: 'user', origin: { kind: 'task-notification' }, message: { role: 'user', content: '<task-notification> <task-id>b1</task-id>' } },
    { type: 'user', isCompactSummary: true, message: { role: 'user', content: 'This session is being continued from a previous conversation that ran out of context.' } },
    { type: 'user', message: { role: 'user', content: '<system-reminder>\n[SYSTEM NOTIFICATION - NOT USER INPUT]' } },
  ];
  notices.forEach((notice, index) => {
    const path = join(root, `notice${index}.jsonl`);
    const work = { type: 'assistant', message: { content: [read('/src/c.rs'), read('/src/d.rs')] } };
    writeFileSync(path, `${readFileSync(codeOnly, 'utf8')}\n${JSON.stringify(notice)}\n${JSON.stringify(work)}`);
    const session = { session_id: `n${index}` };
    assert.match(JSON.parse(stopIn(path, false, session)).reason, /in its words \("where is it\?"\)/);
    assert.equal(stopIn(path, false, session), '');
    const leads = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'prompt'], {
      input: JSON.stringify({ prompt: notice.message.content, cwd: join(fileURLToPath(new URL('../bench/mock/', import.meta.url)), 'kettle') }),
      encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: vault },
    });
    assert.equal(leads.stdout, '', leads.stderr);
  });
  // The user's own words count, also when they open with a pasted notice.
  const pasted = join(root, 'pasted.jsonl');
  writeFileSync(pasted, [
    { type: 'user', origin: { kind: 'human' }, message: { role: 'user', content: '<task-notification> what is this?' } },
    { type: 'assistant', message: { content: [read('/src/a.rs'), read('/src/b.rs')] } },
  ].map((entry) => JSON.stringify(entry)).join('\n'));
  assert.match(JSON.parse(stopIn(pasted, false, { session_id: 'n9' })).reason, /what is this\?/);
  // A lesson the request's recall brings back needs nothing more.
  const found = join(root, 'found.jsonl');
  writeFileSync(found, [
    { type: 'user', message: { role: 'user', content: 'Why did the breaker trip when the kettle boiled?' } },
    { type: 'assistant', message: { content: [read('/src/a.js'), read('/src/b.js'), { type: 'tool_use',
      name: 'mcp__plugin_snawys_law_vault__vault_append',
      input: { note: 'x', text: '- Root cause: the temperature sensor reads about 7 C below the water' } }] } },
  ].map((entry) => JSON.stringify(entry)).join('\n'));
  const foundStop = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'stop'], {
    input: JSON.stringify({ transcript_path: found, stop_hook_active: true, session_id: 's4', cwd: join(mock, 'kettle') }),
    encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: join(mock, 'vault'), CLAUDE_CONFIG_DIR: config },
  });
  assert.equal(foundStop.stdout, '', foundStop.stderr);
  rmSync(root, { recursive: true, force: true });
}

// A project note longer than one hook output is cut to fit, with the path
// of the rest; a short one comes whole.
function projectSelfTest() {
  const root = mkdtempSync(join(tmpdir(), 'snawys-project-'));
  const vault = join(root, 'vault');
  const work = join(root, 'work');
  mkdirSync(join(vault, 'Projects'), { recursive: true });
  const long = `---\nproject: "${work}"\n---\n# Long\n${'a line of notes\n'.repeat(1500)}`;
  writeFileSync(join(vault, 'Projects', 'Long.md'), long);
  const project = (cwd) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'project'], {
    input: JSON.stringify({ cwd }), encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: vault },
  }).stdout;
  const cut = project(work);
  assert.ok(cut.length <= PART_BUDGET, `cut notes fit: ${cut.length}`);
  assert.ok(/\[Cut here: .*Long\.md, and split the long note so it fits\.\]\n$/.test(cut), 'cut notice ends the notes');
  assert.match(project(root), /No vault project lists the working folder/);
  rmSync(root, { recursive: true, force: true });
}

// A repo carrying a law-vault: with SNAWYS_VAULT unset, a session below the
// repo loads that vault's project (its folder given relative to the vault),
// and the leads come from the memory folder its `memory:` key names.
function carriedSelfTest() {
  const root = mkdtempSync(join(tmpdir(), 'snawys-carried-'));
  const repo = join(root, 'repo');
  const vault = join(repo, 'law-vault');
  const deep = join(repo, 'src', 'deep');
  mkdirSync(join(vault, 'Projects', 'Repo'), { recursive: true });
  mkdirSync(join(vault, 'Memory', 'repo-notes'), { recursive: true });
  mkdirSync(deep, { recursive: true });
  writeFileSync(join(vault, 'Projects', 'Repo', 'Repo.md'),
    '---\nfolders:\n  - ..\nmemory: Memory/repo-notes\n---\n# Repo\nThe carried hub.\n');
  writeFileSync(join(vault, 'Memory', 'repo-notes', 'hornets.md'), 'hornets nest under the eaves_gutter\n');
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toUpperCase() !== 'SNAWYS_VAULT'));
  const hook = (command, payload) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), command], {
    input: JSON.stringify(payload), encoding: 'utf8', cwd: deep, env,
  }).stdout;
  assert.match(hook('project', { cwd: deep }), /This session's project: Repo\.[\s\S]*The carried hub\./);
  const leads = JSON.parse(hook('prompt', { prompt: 'Where do hornets nest?', cwd: deep }));
  assert.match(leads.hookSpecificOutput.additionalContext, /repo-notes[\\/]hornets\.md:1\n[^]*hornets nest/);
  rmSync(root, { recursive: true, force: true });
}

// Drives the prompt hook against a scratch vault: a lesson in the project's
// memory folder must come back for a prompt that shares its words.
function recallSelfTest() {
  const root = mkdtempSync(join(tmpdir(), 'snawys-recall-'));
  const work = join(root, 'work');
  const vault = join(root, 'vault');
  const memory = join(vault, 'Memory', `${basename(root)}-work`);
  mkdirSync(join(vault, 'Projects'), { recursive: true });
  mkdirSync(memory, { recursive: true });
  writeFileSync(join(vault, 'Projects', 'Alpha.md'), `---\nproject: "${work}"\n---\n# Alpha\n`);
  writeFileSync(join(memory, 'wasps.md'), '---\ndescription: wasps stop attacking past give_up_range 40\n---\ngreat, you know they sting\n');
  const payload = JSON.stringify({ prompt: 'Why do wasps stop attacking?', cwd: work });
  const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'prompt'], {
    input: payload, encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: vault },
  });
  const context = JSON.parse(run.stdout).hookSpecificOutput.additionalContext;
  // The lead names its line; the chunk below carries the text once.
  assert.match(context, /wasps\.md:2\n/);
  assert.equal(context.split('give_up_range 40').length, 2);
  // In one session the note text comes once; a new start sends it again.
  const config = join(root, 'config');
  const inSession = (command, prompt) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), command], {
    input: JSON.stringify({ prompt, cwd: work, session_id: 's1' }), encoding: 'utf8',
    env: { ...process.env, SNAWYS_VAULT: vault, CLAUDE_CONFIG_DIR: config },
  }).stdout;
  const chunkOf = (out) => JSON.parse(out).hookSpecificOutput.additionalContext;
  assert.match(chunkOf(inSession('prompt', 'Why do wasps stop attacking?')), /great, you know they sting/);
  const again = chunkOf(inSession('prompt', 'Why do wasps stop attacking?'));
  assert.doesNotMatch(again, /great, you know they sting/);
  assert.match(again, /wasps\.md:2: \(shown earlier this session\)/);
  // A resume replays the leads, so they stay shown; a new start sends them again.
  const startIn = (source) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'session-start'], {
    input: JSON.stringify({ cwd: work, session_id: 's1', source }), encoding: 'utf8',
    env: { ...process.env, SNAWYS_VAULT: vault, CLAUDE_CONFIG_DIR: config },
  });
  startIn('resume');
  assert.doesNotMatch(chunkOf(inSession('prompt', 'Why do wasps stop attacking?')), /great, you know they sting/);
  inSession('session-start', '');
  assert.match(chunkOf(inSession('prompt', 'Why do wasps stop attacking?')), /great, you know they sting/);
  // Words nothing shares, or everyday words the vault happens to hold, recall nothing.
  for (const prompt of ['unrelated words only', 'great, you know?']) {
    const silent = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'prompt'], {
      input: JSON.stringify({ prompt, cwd: work }),
      encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: vault },
    });
    assert.equal(silent.stdout, '', prompt);
  }
  rmSync(root, { recursive: true, force: true });
}

async function main() {
  const command = process.argv[2] || 'law';
  if (command === '--self-test') {
    return selfTest();
  }
  if (command === 'law') {
    process.stdout.write(rulesText());
    return 0;
  }
  if (command === 'log') {
    process.stdout.write(compactLog(readFileSync(0, 'utf8')));
    return 0;
  }
  const payload = await readStdin();
  if (command === 'codex-reminder') {
    process.stdout.write(codexReminder(sessionIdFrom(payload), payload));
    return 0;
  }
  if (command === 'session-start') {
    const session = sessionIdFrom(payload);
    if (session) {
      stampSession(session, payloadField(payload, 'source') === 'resume');
    }
    const isCodex = process.argv.includes('--envelope');
    process.stdout.write(startOutput(payload, rulesText({ cwd: payloadField(payload, 'cwd'), isCodex })));
    return 0;
  }
  if (command === 'project') {
    process.stdout.write(startOutput(payload, projectText(payloadField(payload, 'cwd'))));
    return 0;
  }
  // Two SubagentStart hooks, so each part gets its own output budget.
  const isSubagentPart = command === 'subagent' || command === 'subagent-project';
  if (isSubagentPart) {
    const isRules = command === 'subagent';
    const cwd = payloadField(payload, 'cwd');
    const text = isRules ? rulesText({ isSubagent: true, cwd }) : projectText(cwd);
    const envelope = { hookSpecificOutput: { hookEventName: 'SubagentStart', additionalContext: text } };
    process.stdout.write(JSON.stringify(envelope));
    return 0;
  }
  if (command === 'prompt') {
    if (isNoticeText(payloadField(payload, 'prompt'))) {
      return 0;
    }
    const session = sessionIdFrom(payload);
    const state = loadRecallSession(session);
    state.isCodex = process.argv.includes('--envelope');
    const recall = recallText(payloadField(payload, 'prompt'), payloadField(payload, 'cwd'), state);
    saveRecallSession(session, state);
    const hasRecall = recall !== '';
    if (hasRecall) {
      const envelope = { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: recall } };
      process.stdout.write(JSON.stringify(envelope));
    }
    return 0;
  }
  if (command === 'stop') {
    let isContinued = false;
    try {
      isContinued = JSON.parse(payload).stop_hook_active === true;
    } catch {
      isContinued = false;
    }
    const session = sessionIdFrom(payload);
    const { prompt, calls } = lastTask(payloadField(payload, 'transcript_path'));
    const sent = sentNudges(session, prompt, isContinued);
    const nudge = stopNudge({ calls, prompt, cwd: payloadField(payload, 'cwd'), sent });
    const isDue = nudge !== null;
    if (isDue) {
      recordNudge(session, prompt, sent, nudge.kind);
      process.stdout.write(JSON.stringify({ decision: 'block', reason: nudge.text }));
    }
    return 0;
  }
  if (command === 'statusline') {
    const isHidden = (process.env.SNAWYS_LAW_STATUSLINE || '1') === STATUSLINE_DISABLED;
    if (isHidden) {
      return 0;
    }
    const session = sessionIdFrom(payload);
    const isActive = session !== '' && isStamped(session);
    process.stdout.write(isActive ? BADGE_ON : BADGE_OFF);
    return 0;
  }
  process.stderr.write(`snawys.mjs: unknown command ${command}\n`);
  return 1;
}

process.exitCode = await main();
