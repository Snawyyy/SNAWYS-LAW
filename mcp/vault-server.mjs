#!/usr/bin/env node
// MCP server for the vault: stdio, newline-delimited JSON-RPC, no packages.
// Every tool is a thin call into lib/vault.mjs; this file only speaks MCP.
//
//   node vault-server.mjs              serve on stdin/stdout
//   node vault-server.mjs --self-test  drive a scratch vault through the protocol

import { createInterface } from 'node:readline';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert';
import * as vault from '../lib/vault.mjs';

const JSONRPC = '2.0';
const DEFAULT_PROTOCOL = '2025-06-18';
const PACKAGE_FILE = join(dirname(dirname(fileURLToPath(import.meta.url))), 'package.json');
const SERVER_INFO = { name: 'snawys-vault', version: JSON.parse(readFileSync(PACKAGE_FILE, 'utf8')).version };
const METHOD_NOT_FOUND = -32601;
const PARSE_ERROR = -32700;
const SELF_TEST_FLAG = '--self-test';
const NOTHING_FOUND = '(nothing found)';
const LINE_BREAK = /\r?\n/;
// Some Windows shells prepend a UTF-8 BOM when they pipe; JSON.parse chokes on it.
const LEADING_BOM = /^﻿/;

const PROJECT_ARG = {
  type: 'string',
  description: 'Project folder name under Projects/. Scopes the call to that project.',
};
const NOTE_ARG = {
  type: 'string',
  description: 'Note name ("Drawing rules") or path ("Project/Drawing rules.md"), '
    + 'relative to the project when one is given, else to the vault.',
};

function text(lines) {
  const isEmpty = lines.length === 0;
  return isEmpty ? NOTHING_FOUND : lines.join('\n');
}

function numbered(lines, from) {
  return lines.map((line, offset) => `${from + offset + 1}: ${line}`);
}

function readTool({ note, project, section, outline }) {
  const path = vault.resolveNote(note, project);
  const lines = vault.readNote(path).split(LINE_BREAK);
  const header = vault.toVaultRelative(path);
  const wantsOutline = Boolean(outline);
  if (wantsOutline) {
    const entries = vault.headings(lines)
      .map((entry) => `${entry.index + 1}: ${'#'.repeat(entry.level)} ${entry.title}`);
    return `${header}\n${text(entries)}`;
  }
  const hasSection = Boolean(section);
  const range = hasSection ? vault.sectionRange(lines, section) : { start: 0, end: lines.length };
  const body = numbered(lines.slice(range.start, range.end), range.start);
  return `${header}\n${body.join('\n')}`;
}

function projectsTool({ cwd }) {
  const projects = vault.readProjects();
  const home = vault.projectForCwd(projects, cwd || process.cwd());
  const rows = projects.map((project) => {
    const isHome = home !== null && home.name === project.name;
    const mark = isHome ? ' (this session)' : '';
    return `${project.name}${mark}: ${project.folders.join('; ')}`;
  });
  return `vault: ${vault.vaultDir}\n${text(rows)}`;
}

const TOOLS = [
  {
    name: 'vault_projects',
    description: 'vault_projects(cwd?). List the vault projects with their working folders, and mark the one '
      + 'the session is in. Start here.',
    inputSchema: {
      type: 'object',
      properties: { cwd: { type: 'string', description: 'Folder to match; defaults to the session folder.' } },
    },
    run: projectsTool,
  },
  {
    name: 'vault_list',
    description: 'vault_list(project?, folder?). List note paths in the vault, or in one project, or in a folder of it.',
    inputSchema: {
      type: 'object',
      properties: {
        project: PROJECT_ARG,
        folder: { type: 'string', description: 'Sub folder, e.g. "Jobs" or "Lessons".' },
      },
    },
    run: ({ project, folder }) => text(vault.listNotes(
      join(vault.projectScope(project), folder || ''))),
  },
  {
    name: 'vault_read',
    description: 'vault_read(note, project?, section?, outline?). Read a note with line numbers. Pass section to get only that heading\'s '
      + 'part, or outline to get only the headings.',
    inputSchema: {
      type: 'object',
      properties: {
        note: NOTE_ARG,
        project: PROJECT_ARG,
        section: { type: 'string', description: 'Heading text, without the #.' },
        outline: { type: 'boolean', description: 'Return the heading list only.' },
      },
      required: ['note'],
    },
    run: readTool,
  },
  {
    name: 'vault_search',
    description: 'vault_search(query, project?, regex?, limit?). Search every note (or one project) for text, case insensitive. Returns '
      + 'path:line: text. Use it before building something: another project may have it.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        project: PROJECT_ARG,
        regex: { type: 'boolean', description: 'Treat query as a regular expression.' },
        limit: { type: 'number', description: `Max hits, default ${vault.DEFAULT_LIMIT}, cap ${vault.MAX_LIMIT}.` },
      },
      required: ['query'],
    },
    run: ({ query, ...options }) => text(vault.searchNotes(query, options)),
  },
  {
    name: 'vault_backlinks',
    description: 'vault_backlinks(note, project?). List the lines in other notes that [[link]] to this note.',
    inputSchema: {
      type: 'object',
      properties: { note: NOTE_ARG, project: PROJECT_ARG },
      required: ['note'],
    },
    run: ({ note, project }) => text(vault.backlinks(vault.resolveNote(note, project))),
  },
  {
    name: 'vault_create',
    description: 'vault_create(path, content, project?). Create a new note. Refuses to overwrite. For a memory note use path '
      + '"Memory/<folder>/<slug>", for a lesson for every project "Memory/global/<slug>", both with no project.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Path of the new note, .md optional.' },
        content: { type: 'string' },
        project: PROJECT_ARG,
      },
      required: ['path', 'content'],
    },
    run: ({ path, content, project }) =>
      `created ${vault.toVaultRelative(vault.createNote(path, content, project))}`,
  },
  {
    name: 'vault_append',
    description: 'vault_append(note, text, project?, section?). Append text to a note, at the end of a section when one is given, '
      + 'otherwise at the end of the note.',
    inputSchema: {
      type: 'object',
      properties: {
        note: NOTE_ARG,
        project: PROJECT_ARG,
        text: { type: 'string' },
        section: { type: 'string', description: 'Heading text to append under.' },
      },
      required: ['note', 'text'],
    },
    run: ({ note, project, text: addition, section }) => {
      const path = vault.resolveNote(note, project);
      vault.appendToNote(path, addition, section);
      return `appended to ${vault.toVaultRelative(path)}`;
    },
  },
  {
    name: 'vault_replace',
    description: 'vault_replace(note, old, new, project?). Replace text in a note. old must appear exactly once.',
    inputSchema: {
      type: 'object',
      properties: {
        note: NOTE_ARG,
        project: PROJECT_ARG,
        old: { type: 'string' },
        new: { type: 'string' },
      },
      required: ['note', 'old', 'new'],
    },
    run: ({ note, project, old, new: replacement }) => {
      const path = vault.resolveNote(note, project);
      vault.replaceInNote(path, old, replacement);
      return `replaced in ${vault.toVaultRelative(path)}`;
    },
  },
];

function callTool({ name, arguments: args }) {
  const tool = TOOLS.find((entry) => entry.name === name);
  const isKnown = tool !== undefined;
  if (!isKnown) {
    return { content: [{ type: 'text', text: `unknown tool ${name}` }], isError: true };
  }
  try {
    return { content: [{ type: 'text', text: tool.run(args || {}) }] };
  } catch (error) {
    return { content: [{ type: 'text', text: error.message }], isError: true };
  }
}

const HANDLERS = {
  initialize: (params) => ({
    protocolVersion: params.protocolVersion || DEFAULT_PROTOCOL,
    capabilities: { tools: {} },
    serverInfo: SERVER_INFO,
  }),
  ping: () => ({}),
  'tools/list': () => ({
    tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
  }),
  'tools/call': callTool,
};

function reply(message) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: JSONRPC, ...message })}\n`);
}

function handleLine(line) {
  const isBlank = line.trim() === '';
  if (isBlank) {
    return;
  }
  let request = null;
  try {
    request = JSON.parse(line.replace(LEADING_BOM, ''));
  } catch {
    reply({ id: null, error: { code: PARSE_ERROR, message: 'parse error' } });
    return;
  }
  const isNotification = request.id === undefined;
  if (isNotification) {
    return;
  }
  const handler = HANDLERS[request.method];
  const isKnown = handler !== undefined;
  if (!isKnown) {
    reply({ id: request.id, error: { code: METHOD_NOT_FOUND, message: `no method ${request.method}` } });
    return;
  }
  reply({ id: request.id, result: handler(request.params || {}) });
}

function selfTest() {
  const root = mkdtempSync(join(tmpdir(), 'vault-test-'));
  const project = join(root, 'Projects', 'Alpha');
  mkdirSync(join(project, 'Tools'), { recursive: true });
  writeFileSync(join(project, 'Read_First.md'), `---\nfolders:\n  - ${root}\n---\n# Read_First\n`);
  writeFileSync(join(project, 'Tools', 'Hammer.md'),
    '# Hammer\r\n\r\n## Use\r\nhit nails\r\n\r\n## Notes\r\nsee [[Read_First]]\r\n');
  const calls = [
    ['vault_projects', { cwd: root }],
    ['vault_read', { note: 'Hammer', section: 'Use' }],
    ['vault_append', { note: 'Hammer', section: 'Use', text: 'and screws' }],
    ['vault_replace', { note: 'Tools/Hammer', project: 'Alpha', old: 'hit nails', new: 'drive nails' }],
    ['vault_search', { query: 'NAILS' }],
    ['vault_backlinks', { note: 'Read_First' }],
    ['vault_create', { path: 'Lessons/Hammers', content: 'use [[Hammer]]' }],
    ['vault_create', { path: 'Lessons/Hammers', content: 'again' }],
    ['vault_read', { note: '../outside' }],
  ];
  const requests = [{ id: 0, method: 'initialize', params: {} }, { method: 'notifications/initialized' }]
    .concat(calls.map(([name, args], index) => ({ id: index + 1, method: 'tools/call', params: { name, arguments: args } })));
  const input = requests.map((request) => JSON.stringify({ jsonrpc: JSONRPC, ...request })).join('\n');
  const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
    input, encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: root },
  });
  const replies = run.stdout.trim().split('\n').map((line) => JSON.parse(line));
  const out = (id) => replies.find((entry) => entry.id === id).result;
  assert.equal(replies.length, calls.length + 1, run.stderr);
  assert.match(out(1).content[0].text, /Alpha \(this session\)/);
  assert.match(out(2).content[0].text, /4: hit nails/);
  assert.doesNotMatch(out(2).content[0].text, /Notes/);
  const hammer = readFileSync(join(project, 'Tools', 'Hammer.md'), 'utf8');
  assert.equal(hammer, '# Hammer\r\n\r\n## Use\r\ndrive nails\r\nand screws\r\n\r\n## Notes\r\nsee [[Read_First]]\r\n');
  assert.match(out(5).content[0].text, /Tools\/Hammer\.md:4: drive nails/);
  assert.match(out(6).content[0].text, /Hammer\.md:8/);
  assert.match(out(7).content[0].text, /created Lessons\/Hammers\.md/);
  assert.equal(out(8).isError, true);
  assert.equal(out(9).isError, true);
  rmSync(root, { recursive: true, force: true });
  console.log('self-test passed');
}

const isSelfTest = process.argv[2] === SELF_TEST_FLAG;
if (isSelfTest) {
  selfTest();
} else {
  createInterface({ input: process.stdin }).on('line', handleLine);
}
