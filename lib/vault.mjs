// Vault manager: the one place that knows how the vault is laid out on disk.
// The session hook and the MCP server both go through it.
//
// Layout: a project is <vault>/Projects/<name>/ or <vault>/Projects/<name>.md.
// A folder's entry note is Read_First.md, or else the hub <name>.md, with
// any `* Rules.md` note beside it put in front. The entry note's frontmatter
// lists the project's working folders under `folders:`, or names one with
// `project: <path>`; a relative folder is read from the vault folder. An
// optional `memory: <vault path>` names the project's memory folder.
// The vault is SNAWYS_VAULT, else a `law-vault` folder that a repo carries
// in the working folder or above it, else ~/Vault.
// Every path handed out is relative to the vault, with `/` separators.

import {
  readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, relative, sep, dirname } from 'node:path';

const VAULT_DEFAULT_NAME = 'Vault';
const CARRIED_VAULT_NAME = 'law-vault';
const PROJECTS_DIR = 'Projects';
const ENTRY_NOTE = 'Read_First.md';
const NOTE_EXT = '.md';
const HIDDEN_PREFIX = '.';
const POSIX_SEP = '/';
const FRONTMATTER_FENCE = '---';
const FOLDERS_KEY = 'folders:';
const PROJECT_KEY = /^project:\s*(.+?)\s*(?:#.*)?$/;
const MEMORY_KEY = /^memory:\s*(.+?)\s*(?:#.*)?$/;
const RULES_SUFFIX = ' Rules.md';
const NOTE_JOINER = '\n\n';
const LIST_ITEM = /^\s+-\s+(.+?)\s*$/;
const SURROUNDING_QUOTES = /^["']|["']$/g;
const LINE_BREAK = /\r?\n/;
const CRLF = '\r\n';
const LF = '\n';
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const CODE_FENCE = /^\s*(```|~~~)/;
const WIKILINK = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g;
const PATH_HINT = /[\\/]|\.md$/i;
const IS_WINDOWS = process.platform === 'win32';
const NOT_FOUND = -1;
// Walk bounds: a vault is notes, not a disk; stop well before a runaway walk.
const MAX_NOTES = 5000;
const MAX_DIRS = 2000;
export const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 500;

// A repo can carry its own vault, so what sessions learn about it travels
// with it: the nearest `law-vault` folder holding `Projects`, from the
// working folder up.
function carriedVault(from) {
  let path = resolve(from);
  let hasParent = true;
  while (hasParent) {
    const candidate = join(path, CARRIED_VAULT_NAME);
    const isVault = existsSync(join(candidate, PROJECTS_DIR));
    if (isVault) {
      return candidate;
    }
    hasParent = dirname(path) !== path;
    path = dirname(path);
  }
  return null;
}

export const vaultDir = resolve(
  process.env.SNAWYS_VAULT || carriedVault(process.cwd()) || join(homedir(), VAULT_DEFAULT_NAME));

// Reads the `memory:` folder from a note's frontmatter, or '' when unset.
export function frontmatterMemory(note) {
  const lines = note.split(LINE_BREAK);
  const hasFrontmatter = lines[0] === FRONTMATTER_FENCE;
  if (!hasFrontmatter) {
    return '';
  }
  const end = lines.indexOf(FRONTMATTER_FENCE, 1);
  const found = lines.slice(1, end === NOT_FOUND ? lines.length : end)
    .map((line) => MEMORY_KEY.exec(line)).find((match) => match !== null);
  return found ? found[1].replace(SURROUNDING_QUOTES, '') : '';
}

// The project's fields from its entry note: working folders read from the
// vault folder, and a memory folder only when it stays inside the vault.
function projectFields(entryNote) {
  const folders = frontmatterFolders(entryNote).map((folder) => resolve(vaultDir, folder));
  const memory = frontmatterMemory(entryNote);
  const isMemoryInside = memory !== '' && isPathInside(resolve(vaultDir, memory), vaultDir);
  return { folders, memory: isMemoryInside ? memory.split(/[\\/]/).join(POSIX_SEP) : '' };
}

// Reads the `folders:` list and any `project:` path from a note's
// frontmatter. Only the flat list shape is understood; anything else ends
// the list.
export function frontmatterFolders(note) {
  const lines = note.split(LINE_BREAK);
  const hasFrontmatter = lines[0] === FRONTMATTER_FENCE;
  if (!hasFrontmatter) {
    return [];
  }
  const folders = [];
  let isInFolders = false;
  for (const line of lines.slice(1)) {
    const isFenceEnd = line === FRONTMATTER_FENCE;
    if (isFenceEnd) {
      break;
    }
    const project = PROJECT_KEY.exec(line);
    const hasProjectPath = project !== null;
    if (hasProjectPath) {
      folders.push(project[1].replace(SURROUNDING_QUOTES, ''));
      isInFolders = false;
      continue;
    }
    const isFoldersKey = line.startsWith(FOLDERS_KEY);
    if (isFoldersKey) {
      isInFolders = true;
      continue;
    }
    const item = LIST_ITEM.exec(line);
    const isFolderItem = isInFolders && item !== null;
    if (isFolderItem) {
      folders.push(item[1].replace(SURROUNDING_QUOTES, ''));
      continue;
    }
    isInFolders = false;
  }
  return folders;
}

function comparablePath(path) {
  const absolute = resolve(path);
  return IS_WINDOWS ? absolute.toLowerCase() : absolute;
}

function isPathInside(child, parent) {
  const childPath = comparablePath(child);
  const parentPath = comparablePath(parent);
  const isSame = childPath === parentPath;
  const isRoot = parentPath.endsWith(sep);
  const parentPrefix = isRoot ? parentPath : parentPath + sep;
  const isBelow = childPath.startsWith(parentPrefix);
  return isSame || isBelow;
}

function readText(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}

// A project folder's notes: Read_First.md, or else any rules note beside
// its hub note, then the hub. Rules come first: they are what a session
// must not miss when the notes are too long to load whole.
function folderProjectNote(folderPath, name) {
  const readFirstPath = join(folderPath, ENTRY_NOTE);
  const readFirst = readText(readFirstPath);
  const hasReadFirst = readFirst !== '';
  if (hasReadFirst) {
    return { note: readFirst, paths: [readFirstPath] };
  }
  let files = [];
  try {
    files = readdirSync(folderPath).sort();
  } catch {
    return { note: '', paths: [] };
  }
  const paths = [
    ...files.filter((file) => file.endsWith(RULES_SUFFIX)).map((file) => join(folderPath, file)),
    join(folderPath, name + NOTE_EXT),
  ];
  const found = paths.map((path) => ({ path, text: readText(path) })).filter((entry) => entry.text !== '');
  return {
    note: found.map((entry) => entry.text).join(NOTE_JOINER),
    paths: found.map((entry) => entry.path),
  };
}

export function readProjects() {
  const projectsPath = join(vaultDir, PROJECTS_DIR);
  let entries = [];
  try {
    entries = readdirSync(projectsPath, { withFileTypes: true })
      .sort((left, right) => (left.name < right.name ? -1 : Number(left.name > right.name)));
  } catch {
    return [];
  }
  const projects = [];
  for (const entry of entries) {
    const isHidden = entry.name.startsWith(HIDDEN_PREFIX);
    if (isHidden) {
      continue;
    }
    const entryPath = join(projectsPath, entry.name);
    const isProjectNote = entry.isFile() && entry.name.endsWith(NOTE_EXT);
    if (isProjectNote) {
      const note = readText(entryPath);
      const name = entry.name.slice(0, -NOTE_EXT.length);
      projects.push({ name, note, paths: [entryPath], ...projectFields(note) });
      continue;
    }
    const isProjectDir = entry.isDirectory();
    if (!isProjectDir) {
      continue;
    }
    // The working folders sit in the entry note: Read_First.md, else the hub.
    const { note, paths } = folderProjectNote(entryPath, entry.name);
    const entryNote = readText(join(entryPath, ENTRY_NOTE)) || readText(join(entryPath, entry.name + NOTE_EXT));
    projects.push({ name: entry.name, note, paths, ...projectFields(entryNote) });
  }
  return projects;
}

// The deepest matching folder wins, so a sub-project can sit inside a parent.
export function projectForCwd(projects, cwd) {
  let best = null;
  let bestLength = 0;
  const hasCwd = cwd !== '';
  if (!hasCwd) {
    return null;
  }
  for (const project of projects) {
    for (const folder of project.folders) {
      const isMatch = isPathInside(cwd, folder);
      const isDeeper = isMatch && folder.length > bestLength;
      if (isDeeper) {
        best = project;
        bestLength = folder.length;
      }
    }
  }
  return best;
}

export function toVaultRelative(absolute) {
  return relative(vaultDir, absolute).split(sep).join(POSIX_SEP);
}

// Every path from a caller goes through here: nothing outside the vault.
export function vaultPath(relativePath) {
  const absolute = resolve(vaultDir, relativePath);
  const isInside = isPathInside(absolute, vaultDir);
  if (!isInside) {
    throw new Error(`path leaves the vault: ${relativePath}`);
  }
  return absolute;
}

export function projectScope(project) {
  const hasProject = Boolean(project);
  if (!hasProject) {
    return '';
  }
  const scope = join(PROJECTS_DIR, project);
  const exists = existsSync(vaultPath(scope));
  if (!exists) {
    const names = readProjects().map((entry) => entry.name).join(', ');
    throw new Error(`no project "${project}". Projects: ${names}`);
  }
  return scope;
}

export function listNotes(scope) {
  const notes = [];
  const pending = [vaultPath(scope)];
  let dirsSeen = 0;
  let hasRoom = true;
  while (hasRoom) {
    const dir = pending.pop();
    dirsSeen += 1;
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      entries = [];
    }
    for (const entry of entries) {
      const isHidden = entry.name.startsWith(HIDDEN_PREFIX);
      const isNote = !isHidden && entry.isFile() && entry.name.endsWith(NOTE_EXT);
      const isSubdir = !isHidden && entry.isDirectory();
      if (isNote) {
        notes.push(toVaultRelative(join(dir, entry.name)));
      }
      if (isSubdir) {
        pending.push(join(dir, entry.name));
      }
    }
    hasRoom = pending.length > 0 && dirsSeen < MAX_DIRS && notes.length < MAX_NOTES;
  }
  return notes.sort();
}

function noteName(path) {
  return path.split(/[\\/]/).pop().replace(/\.md$/i, '').toLowerCase();
}

function withNoteExt(path) {
  const hasExt = path.toLowerCase().endsWith(NOTE_EXT);
  return hasExt ? path : path + NOTE_EXT;
}

// A note is named by path (relative to the project, or the vault when no
// project is given) or by bare name. A bare name found in several projects
// resolves to the one for the session's working folder, if it has one.
export function resolveNote(ref, project) {
  const scope = projectScope(project);
  const isPath = PATH_HINT.test(ref);
  if (isPath) {
    const absolute = vaultPath(join(scope, withNoteExt(ref)));
    const exists = existsSync(absolute);
    if (!exists) {
      throw new Error(`no note at ${toVaultRelative(absolute)}`);
    }
    return absolute;
  }
  const wanted = ref.toLowerCase();
  const matches = listNotes(scope).filter((path) => noteName(path) === wanted);
  const isUnique = matches.length === 1;
  if (isUnique) {
    return vaultPath(matches[0]);
  }
  const isMissing = matches.length === 0;
  if (isMissing) {
    throw new Error(`no note named "${ref}"`);
  }
  const home = projectForCwd(readProjects(), process.cwd());
  const hasHome = home !== null;
  const homePrefix = hasHome ? `${PROJECTS_DIR}/${home.name}/` : null;
  const local = matches.filter((path) => hasHome && path.startsWith(homePrefix));
  const isLocalUnique = local.length === 1;
  if (isLocalUnique) {
    return vaultPath(local[0]);
  }
  throw new Error(`"${ref}" is ambiguous, use a path: ${matches.join(', ')}`);
}

function eolOf(text) {
  const isCrlf = text.includes(CRLF);
  return isCrlf ? CRLF : LF;
}

function headingAt(line) {
  const match = HEADING.exec(line);
  const isHeading = match !== null;
  return isHeading ? { level: match[1].length, title: match[2] } : null;
}

// Headings outside fenced code, with their line index.
export function headings(lines) {
  const found = [];
  let isInCode = false;
  lines.forEach((line, index) => {
    const isFence = CODE_FENCE.test(line);
    if (isFence) {
      isInCode = !isInCode;
      return;
    }
    const heading = isInCode ? null : headingAt(line);
    const isHeading = heading !== null;
    if (isHeading) {
      found.push({ ...heading, index });
    }
  });
  return found;
}

// A section runs from its heading to the next heading of the same or a
// higher level. Returns line indexes [start, end).
export function sectionRange(lines, title) {
  const all = headings(lines);
  const wanted = title.trim().toLowerCase();
  const position = all.findIndex((entry) => entry.title.toLowerCase() === wanted);
  const isMissing = position === NOT_FOUND;
  if (isMissing) {
    const titles = all.map((entry) => entry.title).join(' | ');
    throw new Error(`no section "${title}". Sections: ${titles}`);
  }
  const start = all[position];
  const next = all.slice(position + 1).find((entry) => entry.level <= start.level);
  const isLastSection = next === undefined;
  const end = isLastSection ? lines.length : next.index;
  return { start: start.index, end };
}

export function readNote(absolute) {
  return readFileSync(absolute, 'utf8');
}

function writeLines(absolute, lines, eol) {
  writeFileSync(absolute, lines.join(eol), 'utf8');
}

export function createNote(relativePath, content, project) {
  const absolute = vaultPath(join(projectScope(project), withNoteExt(relativePath)));
  const exists = existsSync(absolute);
  if (exists) {
    throw new Error(`${toVaultRelative(absolute)} exists; append or replace instead`);
  }
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, content, 'utf8');
  return absolute;
}

// Appends at the end of a section (before its trailing blank lines) or at
// the end of the note.
export function appendToNote(absolute, text, section) {
  const original = readNote(absolute);
  const eol = eolOf(original);
  const lines = original.split(LINE_BREAK);
  const hasSection = Boolean(section);
  const range = hasSection ? sectionRange(lines, section) : { start: 0, end: lines.length };
  let at = range.end;
  let isBlankBefore = at > range.start + 1 && lines[at - 1].trim() === '';
  while (isBlankBefore) {
    at -= 1;
    isBlankBefore = at > range.start + 1 && lines[at - 1].trim() === '';
  }
  lines.splice(at, 0, ...text.split(LINE_BREAK));
  writeLines(absolute, lines, eol);
}

export function replaceInNote(absolute, oldText, newText) {
  const original = readNote(absolute);
  const eol = eolOf(original);
  const from = oldText.split(LINE_BREAK).join(eol);
  const to = newText.split(LINE_BREAK).join(eol);
  const count = original.split(from).length - 1;
  const isUnique = count === 1;
  if (!isUnique) {
    throw new Error(`old text found ${count} times, it must be found once`);
  }
  writeFileSync(absolute, original.replace(from, () => to), 'utf8');
}

export function searchNotes(query, { project, regex, limit }) {
  const isRegex = Boolean(regex);
  const pattern = isRegex ? new RegExp(query, 'i') : null;
  const needle = query.toLowerCase();
  const max = Math.min(limit || DEFAULT_LIMIT, MAX_LIMIT);
  const hits = [];
  for (const path of listNotes(projectScope(project))) {
    const lines = readText(vaultPath(path)).split(LINE_BREAK);
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const isHit = isRegex ? pattern.test(line) : line.toLowerCase().includes(needle);
      if (isHit) {
        hits.push(`${path}:${index + 1}: ${line.trim()}`);
      }
      const isFull = hits.length >= max;
      if (isFull) {
        return hits;
      }
    }
  }
  return hits;
}

// Notes whose [[wikilinks]] point at the given note, matched by note name.
export function backlinks(absolute) {
  const wanted = noteName(absolute);
  const self = toVaultRelative(absolute);
  const hits = [];
  for (const path of listNotes('')) {
    const isSelf = path === self;
    if (isSelf) {
      continue;
    }
    const lines = readText(vaultPath(path)).split(LINE_BREAK);
    lines.forEach((line, index) => {
      const targets = [...line.matchAll(WIKILINK)].map((match) => noteName(match[1].trim()));
      const isLink = targets.includes(wanted);
      if (isLink) {
        hits.push(`${path}:${index + 1}: ${line.trim()}`);
      }
    });
  }
  return hits;
}
