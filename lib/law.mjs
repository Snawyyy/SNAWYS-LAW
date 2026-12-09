// Law manager: the one place that builds the text a session starts with.
// The Claude Code hook and the omp extension both go through it.
//
// Session text: the answering rules, the snawys-law skill, then the vault
// projects with the notes of the one that lists the working folder.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vaultDir, readProjects, projectForCwd } from './vault.mjs';

const RULES_FILE = ['rules', 'answering.md'];
const LAW_FILE = ['skills', 'snawys-law', 'SKILL.md'];
const NO_PROJECTS = 'none yet';

const pluginRoot = dirname(dirname(fileURLToPath(import.meta.url)));

function pluginFile(parts) {
  return readFileSync(join(pluginRoot, ...parts), 'utf8');
}

function vaultText(cwd) {
  const projects = readProjects();
  const names = projects.map((project) => project.name).join(', ') || NO_PROJECTS;
  const match = projectForCwd(projects, cwd);
  const hasMatch = match !== null;
  const matchText = hasMatch
    ? `\nThis session's project: ${match.name}. Its notes:\n\n${match.note}\n`
    : `\nNo vault project lists the working folder ${cwd}.\n`;
  return `\nVault: ${vaultDir}. Projects: ${names}.\n${matchText}`;
}

export function rulesText() {
  return pluginFile(RULES_FILE);
}

export function lawText() {
  return rulesText() + pluginFile(LAW_FILE);
}

export function sessionText(cwd) {
  return lawText() + vaultText(cwd);
}
