#!/usr/bin/env node
// Near-duplicate check, no model: how many vault lines say nearly what
// another line already says, the waste a "merge, don't append" rule would
// remove. Lines are compared by their recall terms (`terms` in
// lib/recall.mjs); a pair whose shared terms make up at least
// `MIN_OVERLAP` of the smaller line's terms counts, when both lines have at
// least `MIN_TERMS` terms. Prints the pair count, the characters a merge
// could save (the shorter line of each pair, counted once), and examples.
//
//   node bench/dupes.mjs <vault> [<vault>...]

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { terms } from '../lib/recall.mjs';

const MIN_OVERLAP = 0.8;
const MIN_TERMS = 6;
const SHOWN_PAIRS = 8;
const NOTE_EXT = '.md';
const SKIPPED = new Set(['.git', '.obsidian', 'node_modules']);

function notesUnder(dir) {
  const notes = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const isDir = statSync(path).isDirectory();
    const isNote = !isDir && name.endsWith(NOTE_EXT);
    if (isDir && !SKIPPED.has(name)) {
      notes.push(...notesUnder(path));
    }
    if (isNote) {
      notes.push(path);
    }
  }
  return notes;
}

function linesOf(vault) {
  const lines = [];
  for (const note of notesUnder(vault)) {
    readFileSync(note, 'utf8').split(/\r?\n/).forEach((text, at) => {
      const words = new Set(terms(text));
      const isLong = words.size >= MIN_TERMS;
      if (isLong) {
        lines.push({ where: `${relative(vault, note)}:${at + 1}`, text: text.trim(), words });
      }
    });
  }
  return lines;
}

function overlap(a, b) {
  let shared = 0;
  for (const word of a.words) {
    shared += b.words.has(word) ? 1 : 0;
  }
  return shared / Math.min(a.words.size, b.words.size);
}

for (const vault of process.argv.slice(2)) {
  const lines = linesOf(vault);
  const pairs = [];
  const saved = new Set();
  for (let i = 0; i < lines.length; i += 1) {
    for (let j = i + 1; j < lines.length; j += 1) {
      const isSameText = lines[i].text === lines[j].text;
      const isNear = !isSameText && overlap(lines[i], lines[j]) >= MIN_OVERLAP;
      if (isNear) {
        pairs.push([lines[i], lines[j]]);
        const shorter = lines[i].text.length <= lines[j].text.length ? lines[i] : lines[j];
        saved.add(shorter);
      }
    }
  }
  const chars = lines.reduce((sum, line) => sum + line.text.length, 0);
  const savedChars = [...saved].reduce((sum, line) => sum + line.text.length, 0);
  console.log(`${vault}: ${lines.length} lines, ${pairs.length} near-duplicate pairs, `
    + `${saved.size} lines a merge could drop, ${savedChars} of ${chars} chars (${(100 * savedChars / Math.max(1, chars)).toFixed(1)}%)`);
  for (const [a, b] of pairs.slice(0, SHOWN_PAIRS)) {
    console.log(`  ${a.where}: ${a.text.slice(0, 90)}\n  ${b.where}: ${b.text.slice(0, 90)}\n`);
  }
}
