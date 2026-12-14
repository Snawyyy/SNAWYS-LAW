#!/usr/bin/env node
// Cross-platform hook entry point for the snawys_law plugin.
//
// One node process replaces bash + cat + jq, so the same hooks.json works on
// Windows and on Linux. Node is guaranteed: Claude Code runs on it.
//
//   node snawys.mjs law           print the answering rules
//   node snawys.mjs session-start stamp the session, print the rules
//   node snawys.mjs subagent      same text, wrapped for SubagentStart
//   node snawys.mjs prompt        the vault lines matching the prompt, for UserPromptSubmit
//   node snawys.mjs statusline    print the badge
//   node snawys.mjs --self-test   check the checkable parts

import {
  writeFileSync, lstatSync, readdirSync, mkdtempSync, mkdirSync, rmSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert';
import { projectForCwd, frontmatterFolders } from '../lib/vault.mjs';
import { rulesText, lawText, sessionText } from '../lib/law.mjs';
import { recallText, terms } from '../lib/recall.mjs';

const UNSAFE_ID_CHARS = /[^A-Za-z0-9-]/g;
// Some Windows shells prepend a UTF-8 BOM when they pipe; JSON.parse chokes on it.
const LEADING_BOM = /^﻿/;
const BADGE_ON = '\u001b[38;5;71m[SNAWYS LAW]\u001b[0m';
const BADGE_OFF = '\u001b[38;5;131m[SNAWYS LAW: OFF]\u001b[0m';
const STATUSLINE_DISABLED = '0';
// One empty file per started session, so sessions running side by side each
// keep their badge. Stamps older than a week are pruned at session start.
const STAMPS_NAME = '.snawys-law-sessions';
const STAMP_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const configDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
const stampsDir = join(configDir, STAMPS_NAME);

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

function stampSession(session) {
  mkdirSync(stampsDir, { recursive: true });
  const oldest = Date.now() - STAMP_MAX_AGE_MS;
  for (const name of readdirSync(stampsDir)) {
    const path = join(stampsDir, name);
    const isStale = lstatSync(path).mtimeMs < oldest;
    if (isStale) {
      rmSync(path, { force: true });
    }
  }
  writeFileSync(join(stampsDir, session), '');
}

// Only a regular file counts: a symlink planted under the name is refused.
function isStamped(session) {
  try {
    return lstatSync(join(stampsDir, session)).isFile();
  } catch {
    return false;
  }
}

function selfTest() {
  assert.equal(sessionIdFrom('{"session_id":"ab-12"}'), 'ab-12');
  assert.equal(sessionIdFrom('{"session_id":"a\\u001b[31mb/../c"}'), 'a31mbc');
  assert.equal(sessionIdFrom('not json'), '');
  assert.equal(sessionIdFrom('{"session_id":42}'), '');
  assert.ok(lawText().length > 0, 'law text is readable');
  const note = '---\nfolders:\n  - "C:\\\\a b"\n  - /srv/x\nother: 1\n---\n# x';
  assert.deepEqual(frontmatterFolders(note), ['C:\\\\a b', '/srv/x']);
  assert.deepEqual(frontmatterFolders('# no frontmatter'), []);
  const hub = '---\nproject: "/srv/y"  # moved\ntags: [a]\n---\n# y';
  assert.deepEqual(frontmatterFolders(hub), ['/srv/y']);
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
  console.log('self-test passed');
  return 0;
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
  writeFileSync(join(memory, 'wasps.md'), '---\ndescription: wasps stop attacking past give_up_range 40\n---\nother\n');
  const payload = JSON.stringify({ prompt: 'Why do wasps stop attacking?', cwd: work });
  const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'prompt'], {
    input: payload, encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: vault },
  });
  const context = JSON.parse(run.stdout).hookSpecificOutput.additionalContext;
  assert.match(context, /wasps\.md:2: description: wasps stop attacking past give_up_range 40/);
  const silent = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'prompt'], {
    input: JSON.stringify({ prompt: 'unrelated words only', cwd: work }),
    encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: vault },
  });
  assert.equal(silent.stdout, '');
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
  const payload = await readStdin();
  if (command === 'session-start') {
    const session = sessionIdFrom(payload);
    if (session) {
      stampSession(session);
    }
    process.stdout.write(sessionText(payloadField(payload, 'cwd')));
    return 0;
  }
  if (command === 'subagent') {
    const envelope = {
      hookSpecificOutput: {
        hookEventName: 'SubagentStart',
        additionalContext: sessionText(payloadField(payload, 'cwd')),
      },
    };
    process.stdout.write(JSON.stringify(envelope));
    return 0;
  }
  if (command === 'prompt') {
    const recall = recallText(payloadField(payload, 'prompt'), payloadField(payload, 'cwd'));
    const hasRecall = recall !== '';
    if (hasRecall) {
      const envelope = { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: recall } };
      process.stdout.write(JSON.stringify(envelope));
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
