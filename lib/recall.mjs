// Recall manager: finds the vault lines that answer a prompt, so a session
// starts each task already pointed at the right page, file or past lesson
// instead of reading its way there.
//
// The corpus is every line of the session project's wiki, its memory folder
// and Memory/global. Lines are ranked with BM25 against the prompt's words;
// the best few, at most two per note, come back as `path:line: text`.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { vaultDir, readProjects, projectForCwd, listNotes } from './vault.mjs';

const PROJECTS_DIR = 'Projects';
const MEMORY_DIR = 'Memory';
const GLOBAL_MEMORY = 'Memory/global';
const NOTE_EXT = '.md';
const LINE_BREAK = /\r?\n/;
const WORD = /[a-z0-9]+(?:_[a-z0-9]+)*/g;
const NOT_ALNUM = /[^a-z0-9]+/g;
const FENCE = /^\s*(```|~~~|---\s*$)/;
const NOISE_LINE = /^\s*(tags|updated|name|metadata|type):/;
const HEADING = /^#{1,6}\s/;
const CONTEXT_WEIGHT = 0.5;
// A line naming a file whose own name shares a word with the task points
// straight at the code: each such word counts once more, by its rarity, so
// `falling_leaves.rs` wins on "leaves" but `items.rs` gains little on "item".
const FILE_NAME = /`([\w./-]+)\.[a-z]{1,5}`/g;
const POINTER_WEIGHT = 0.5;
const MAX_HITS = 8;
const MAX_PER_NOTE = 2;
const MAX_LINE_CHARS = 220;
const MIN_WORD = 3;
const K1 = 1.2;
const B = 0.75;
const STOP_WORDS = new Set((
  'the and for are but not you your yours with this that these those from into onto what which who whom '
  + 'whose when where why how does did doing done have has had was were will would could should can may '
  + 'might must shall its it\'s our ours their them they there here then than too very just also only '
  + 'about after before over under again more most some any all each every both few other such own same '
  + 'out off now why let make made use used using want need like get got give gave tell show see look '
  + 'one two way thing things file files code name names game player please answer explain briefly'
).split(' '));

// Plural first, then -ing or -ed, so "landings" and "landing" meet at "land".
function stem(word) {
  const isPlural = word.length > 4 && word.endsWith('s') && !word.endsWith('ss');
  const single = isPlural ? word.slice(0, -1) : word;
  const isLong = single.length > 5;
  if (isLong && single.endsWith('ing')) {
    return single.slice(0, -3);
  }
  if (isLong && single.endsWith('ed')) {
    return single.slice(0, -2);
  }
  return single;
}

// Words of a text: snake_case names count whole and by their parts.
export function terms(text) {
  const found = [];
  for (const match of text.toLowerCase().matchAll(WORD)) {
    const word = match[0];
    const parts = word.includes('_') ? [word, ...word.split('_')] : [word];
    for (const part of parts) {
      const isWord = part.length >= MIN_WORD && !STOP_WORDS.has(part);
      if (isWord) {
        found.push(stem(part));
      }
    }
  }
  return found;
}

function normalized(name) {
  return name.toLowerCase().replace(NOT_ALNUM, '-');
}

// A project's memory folder is named `<parent>-<folder>` after its working
// folder, or after the nearest ancestor that has one.
export function memoryFolderFor(projectFolder) {
  let folders = [];
  try {
    folders = readdirSync(join(vaultDir, MEMORY_DIR));
  } catch {
    return null;
  }
  const byName = new Map(folders.map((folder) => [normalized(folder), folder]));
  let path = projectFolder;
  let hasParent = dirname(path) !== path;
  while (hasParent) {
    const wanted = normalized(`${basename(dirname(path))}-${basename(path)}`);
    const found = byName.get(wanted);
    if (found) {
      return `${MEMORY_DIR}/${found}`;
    }
    path = dirname(path);
    hasParent = dirname(path) !== path;
  }
  return null;
}

function projectNotes(project) {
  const folder = join(PROJECTS_DIR, project.name);
  const isFolder = (() => {
    try {
      return statSync(join(vaultDir, folder)).isDirectory();
    } catch {
      return false;
    }
  })();
  return isFolder ? listNotes(folder) : [`${PROJECTS_DIR}/${project.name}${NOTE_EXT}`];
}

function notesFor(project) {
  const memory = memoryFolderFor(project.folders[0] || '');
  const scopes = [GLOBAL_MEMORY, ...(memory ? [memory] : [])];
  return [...projectNotes(project), ...scopes.flatMap((scope) => listNotes(scope))];
}

function linesOf(path) {
  let text = '';
  try {
    text = readFileSync(join(vaultDir, path), 'utf8');
  } catch {
    return [];
  }
  // A line also means what its note and section are about: those words count
  // at half weight, so "push.rs: being hit" under "WWW Camera" is about the camera.
  const title = basename(path, NOTE_EXT);
  let heading = '';
  const lines = [];
  text.split(LINE_BREAK).forEach((line, index) => {
    const isHeading = HEADING.test(line);
    if (isHeading) {
      heading = line;
    }
    const isNoise = line.trim() === '' || FENCE.test(line) || NOISE_LINE.test(line);
    if (!isNoise) {
      const words = terms(line);
      const context = new Set(terms(`${title} ${heading}`).filter((word) => !words.includes(word)));
      const fileWords = new Set([...line.matchAll(FILE_NAME)].flatMap((match) => terms(basename(match[1]))));
      lines.push({ path, number: index + 1, text: line.trim(), words, context, fileWords });
    }
  });
  return lines;
}

function rank(lines, query) {
  const wanted = [...new Set(query)];
  const lineCount = lines.length;
  const averageLength = lines.reduce((sum, line) => sum + line.words.length, 0) / Math.max(lineCount, 1);
  const frequency = new Map(wanted.map((word) => [word, 0]));
  for (const line of lines) {
    for (const word of new Set([...line.words, ...line.context])) {
      if (frequency.has(word)) {
        frequency.set(word, frequency.get(word) + 1);
      }
    }
  }
  const needed = Math.min(2, wanted.length);
  const scored = [];
  for (const line of lines) {
    let score = 0;
    let matched = 0;
    for (const word of wanted) {
      const inLine = line.words.filter((entry) => entry === word).length;
      const count = inLine > 0 ? inLine : (line.context.has(word) ? CONTEXT_WEIGHT : 0);
      if (count === 0) {
        continue;
      }
      matched += 1;
      const df = frequency.get(word);
      const idf = Math.log(1 + (lineCount - df + 0.5) / (df + 0.5));
      const lengthNorm = K1 * (1 - B + B * (line.words.length / averageLength));
      score += idf * ((count * (K1 + 1)) / (count + lengthNorm));
      score += line.fileWords.has(word) ? POINTER_WEIGHT * idf : 0;
    }
    if (matched >= needed) {
      scored.push({ line, score });
    }
  }
  return scored.sort((left, right) => right.score - left.score);
}

function clip(text) {
  const isLong = text.length > MAX_LINE_CHARS;
  return isLong ? `${text.slice(0, MAX_LINE_CHARS - 3)}...` : text;
}

// The best vault lines for a prompt, or '' when none share enough words.
export function recallText(prompt, cwd) {
  const project = projectForCwd(readProjects(), cwd);
  const query = terms(prompt || '');
  const isAnswerable = project !== null && query.length > 0;
  if (!isAnswerable) {
    return '';
  }
  const lines = notesFor(project).flatMap(linesOf);
  const perNote = new Map();
  const hits = [];
  for (const { line } of rank(lines, query)) {
    const taken = perNote.get(line.path) || 0;
    if (taken >= MAX_PER_NOTE) {
      continue;
    }
    perNote.set(line.path, taken + 1);
    hits.push(`${join(vaultDir, line.path)}:${line.number}: ${clip(line.text)}`);
    if (hits.length >= MAX_HITS) {
      break;
    }
  }
  const hasHits = hits.length > 0;
  return hasHits
    ? `Vault lines that share words with this task (file:line). Leads from a word search, not answers: open the note before relying on one.\n${hits.join('\n')}\n`
    : '';
}
