// Law manager: the one place that builds the text a session starts with.
// The Claude Code hooks and the omp extension both go through it.
//
// Two parts, each kept under PART_BUDGET characters:
// - rules: answering (main sessions only), work and vault rules, and where
//   the vault is. A subagent reports to an agent, not to the user, so it
//   does not get the one-line answering rules.
// - project: the notes of the vault project that lists the working folder.
//   Notes too long for the budget are cut, with the path of the rest.
// The snawys-law skill is not added: sessions load it when they write notes.

import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vaultDir, readProjects, projectForCwd } from './vault.mjs';
import { STANDARD } from './profiles.mjs';

// Claude Code shows a hook's text whole only up to 10,000 characters, and
// Codex up to about 2,500 tokens; past that the model gets a short preview.
export const PART_BUDGET = 9500;
export const CODEX_TOOL_RULE = 'Aim for 10 calls per change and 1,000 output tokens per call. Identify missing evidence before exceeding either. Reuse reads, batch Git and vault work, wait for builds. '
  + 'Reuse unchanged lines and Git checks. Prefer 30s build waits. Test and stop once verified. '
  + 'For usage, report session tokens separately from tool result characters matched by call ID. '
  + 'Never charge turn input to a tool. Use node ' + join(dirname(fileURLToPath(import.meta.url)), 'bench', 'codex-usage.mjs') + ' <rollout.jsonl>.';
const ANSWERING_FILE = ['rules', 'answering.md'];
const WORK_FILE = ['rules', 'work.md'];
const NO_PROJECTS = 'none yet';
const LINE_BREAK = '\n';
// SessionStart fires again when a session is resumed or forked, and the
// host replays the start text the session already holds.
const RESUMED_SOURCES = new Set(['resume', 'fork']);

const pluginRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const pluginNotes = join(pluginRoot, 'law-vault', 'Projects', 'Snawys Law');

function isSameFile(left, right) {
  const isWindows = process.platform === 'win32';
  const comparable = (path) => (isWindows ? resolve(path).toLowerCase() : resolve(path));
  return comparable(left) === comparable(right);
}

function pluginFile(parts) {
  return readFileSync(join(pluginRoot, ...parts), 'utf8');
}

// Where the plugin's own notes are. When the session's project is the
// plugin and its notes load whole below, asking to read them again only
// doubles them in context.
function pluginNotesLine(cwd) {
  const match = cwd ? projectForCwd(readProjects(), cwd) : null;
  const isPluginLoaded = match !== null
    && match.paths.some((path) => isSameFile(dirname(path), pluginNotes))
    && loadedNotes(match).length > 0;
  if (isPluginLoaded) {
    return `This session's project is the Snawy's Law plugin: its rules and hub are below. `
      + `Read SL Code.md in ${pluginNotes} for the files.\n`;
  }
  return `For work on the Snawy's Law plugin itself, in any folder, skip project selection. `
    + `Read SL Rules.md and Snawys Law.md in ${pluginNotes} first, then SL Code.md.\n`;
}

export function rulesText({ isSubagent = false, cwd = '', isCodex = false, profile = STANDARD } = {}) {
  const vaultFile = ['rules', profile.vaultRules];
  const files = isSubagent ? [WORK_FILE, vaultFile] : [ANSWERING_FILE, WORK_FILE, vaultFile];
  const names = readProjects().map((project) => project.name).join(', ') || NO_PROJECTS;
  return `${files.map(pluginFile).join(LINE_BREAK)}\nVault: ${vaultDir}. Projects: ${names}.\n`
    + pluginNotesLine(cwd) + (isCodex ? CODEX_TOOL_RULE + LINE_BREAK : '');
}

function fitted(note, paths, room) {
  const isWhole = note.length <= room;
  if (isWhole) {
    return note;
  }
  const notice = `\n[Cut here: the notes are ${note.length} characters and only ${room} load at `
    + `session start. Read the rest in ${paths.join(', ')}, and split the long note so it fits.]`;
  const end = note.lastIndexOf(LINE_BREAK, room - notice.length);
  return note.slice(0, Math.max(end, 0)) + notice;
}

function projectHeader(project) {
  return `This session's project: ${project.name}. Its notes:\n\n`;
}

// The notes the project part holds whole, as absolute paths: recall leaves
// them out, since the session already has every line of them.
export function loadedNotes(project) {
  const isWhole = project.note.length <= PART_BUDGET - projectHeader(project).length;
  return isWhole ? project.paths : [];
}

export function projectText(cwd) {
  const match = projectForCwd(readProjects(), cwd);
  const hasMatch = match !== null;
  if (!hasMatch) {
    return `No vault project lists the working folder ${cwd}. Unless working on the plugin itself, `
      + 'say so in one line and ask which project, '
      + 'or offer to make one.\n';
  }
  const header = projectHeader(match);
  return `${header}${fitted(match.note, match.paths, PART_BUDGET - header.length)}\n`;
}

export function sessionText(cwd, options = {}) {
  return `${rulesText({ ...options, cwd })}\n${projectText(cwd)}`;
}

// A start part to send at SessionStart: empty when the session was resumed
// or forked and its context (the strings the host replays) already holds the
// part whole, so the rules are not in context twice. Sent whole otherwise:
// a new session, a clear, a compaction, or a part that changed since.
export function startPart(text, { source = '', heldStrings = () => [] } = {}) {
  const isResumed = RESUMED_SOURCES.has(source);
  const needle = text.trim();
  if (!isResumed || needle === '') {
    return text;
  }
  const isHeld = heldStrings().some((held) => held.includes(needle));
  return isHeld ? '' : text;
}
