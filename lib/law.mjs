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
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vaultDir, readProjects, projectForCwd } from './vault.mjs';

// Claude Code shows a hook's text whole only up to 10,000 characters, and
// Codex up to about 2,500 tokens; past that the model gets a short preview.
export const PART_BUDGET = 9500;
const ANSWERING_FILE = ['rules', 'answering.md'];
const WORK_FILE = ['rules', 'work.md'];
const VAULT_FILE = ['rules', 'vault.md'];
const NO_PROJECTS = 'none yet';
const LINE_BREAK = '\n';

const pluginRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const pluginNotes = join(pluginRoot, 'law-vault', 'Projects', 'Snawys Law');

function pluginFile(parts) {
  return readFileSync(join(pluginRoot, ...parts), 'utf8');
}

export function rulesText({ isSubagent = false } = {}) {
  const files = isSubagent ? [WORK_FILE, VAULT_FILE] : [ANSWERING_FILE, WORK_FILE, VAULT_FILE];
  const names = readProjects().map((project) => project.name).join(', ') || NO_PROJECTS;
  return `${files.map(pluginFile).join(LINE_BREAK)}\nVault: ${vaultDir}. Projects: ${names}.\n`
    + `For work on the Snawy's Law plugin itself, in any folder, skip project selection. `
    + `Read SL Rules.md and Snawys Law.md in ${pluginNotes} first, then SL Code.md.\n`;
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

export function sessionText(cwd, options) {
  return `${rulesText(options)}\n${projectText(cwd)}`;
}
