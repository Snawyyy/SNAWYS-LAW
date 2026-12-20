#!/usr/bin/env node
// Correction check, no model: how often a user corrects the assistant in
// real Claude Code sessions, and how well `isCorrection` in lib/learn.mjs
// tells those prompts apart. Reads the transcripts under
// ~/.claude/projects (or the folders given), keeps the prompts a person
// typed (not tool results, hook text, commands or plugin nudges), and
// prints each with the detector's verdict, or a labelled file's scores.
//
//   node bench/corrections.mjs dump [dirs]        prompts, one JSON per line
//   node bench/corrections.mjs kept [dirs]
//       per detected correction, whether its turn wrote it down: a vault
//       write (`toolKind`), or an edit to a memory note or CLAUDE.md.
//   node bench/corrections.mjs score <labels.jsonl>
//       labels: { "text", "correction": true|false } per line; prints
//       hits, misses, false alarms, precision and recall of `isCorrection`.
//
// Labels hold the user's own words: keep them out of the repo.

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const DEFAULT_ROOT = join(homedir(), '.claude', 'projects');
const TRANSCRIPT_EXT = '.jsonl';
const NOT_TYPED = /^\s*<(local-command|command-|system-reminder|task-notification|user-prompt-submit-hook)|^\s*\[Request interrupted|^Caveat:|Stop hook feedback|^This session is being continued/;
const MAX_PROMPT_CHARS = 2000;

function transcriptsUnder(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const isDir = statSync(path).isDirectory();
    const isTranscript = !isDir && name.endsWith(TRANSCRIPT_EXT);
    if (isDir) {
      files.push(...transcriptsUnder(path));
    }
    if (isTranscript) {
      files.push(path);
    }
  }
  return files;
}

function typedText(entry) {
  const isUser = entry.type === 'user' && entry.message?.role === 'user';
  const isSide = entry.isMeta || entry.isSidechain || entry.isCompactSummary;
  if (!isUser || isSide) {
    return '';
  }
  const content = entry.message.content;
  const parts = typeof content === 'string' ? [content]
    : (Array.isArray(content) ? content.filter((part) => part.type === 'text').map((part) => part.text) : []);
  const text = parts.join('\n').trim();
  const isTyped = text !== '' && !NOT_TYPED.test(text) && text.length <= MAX_PROMPT_CHARS;
  return isTyped ? text : '';
}

export function typedPrompts(dirs) {
  const prompts = [];
  for (const dir of dirs) {
    for (const file of transcriptsUnder(dir)) {
      let previous = '';
      for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        const isJson = line.startsWith('{');
        const entry = isJson ? JSON.parse(line) : null;
        const text = entry ? typedText(entry) : '';
        const isAssistant = entry?.type === 'assistant';
        if (isAssistant) {
          previous = 'assistant';
          const calls = (entry.message?.content || []).filter((part) => part.type === 'tool_use');
          const last = prompts[prompts.length - 1];
          for (const call of last ? calls : []) {
            last.calls.push({ name: call.name, input: call.input });
          }
        }
        if (text !== '') {
          prompts.push({ text, afterAssistant: previous === 'assistant', file, calls: [] });
          previous = 'user';
        }
      }
    }
  }
  return prompts;
}

const [mode, ...rest] = process.argv.slice(2);
const isDump = mode === 'dump';
const isScore = mode === 'score';
const isKept = mode === 'kept';
const MEMORY_WRITE = /([\\/]memory[\\/]|CLAUDE\.md|MEMORY\.md)/i;
if (isKept) {
  const { isCorrection, toolKind } = await import('../lib/learn.mjs');
  const dirs = rest.length > 0 ? rest : [DEFAULT_ROOT];
  const found = typedPrompts(dirs.filter((dir) => existsSync(dir)))
    .filter((prompt) => prompt.afterAssistant && isCorrection(prompt.text));
  let kept = 0;
  for (const prompt of found) {
    const isWritten = prompt.calls.some((call) => toolKind(call.name, call.input) === 'vault-write'
      || (/^(edit|write|multiedit)$/i.test(call.name) && MEMORY_WRITE.test(call.input?.file_path || '')));
    kept += isWritten ? 1 : 0;
    console.log(`${isWritten ? 'kept' : 'lost'} ${prompt.text.replace(/\s+/g, ' ').slice(0, 100)}`);
  }
  console.log(`corrections detected ${found.length}, written down in their turn ${kept}, lost ${found.length - kept}`);
}
if (isDump) {
  const { isCorrection } = await import('../lib/learn.mjs');
  const dirs = rest.length > 0 ? rest : [DEFAULT_ROOT];
  for (const prompt of typedPrompts(dirs.filter((dir) => existsSync(dir)))) {
    console.log(JSON.stringify({ text: prompt.text, detected: prompt.afterAssistant && isCorrection(prompt.text) }));
  }
}
if (isScore) {
  const { isCorrection } = await import('../lib/learn.mjs');
  const labels = readFileSync(rest[0], 'utf8').split(/\r?\n/).filter((line) => line.startsWith('{')).map((line) => JSON.parse(line));
  let hits = 0;
  let misses = 0;
  let falseAlarms = 0;
  for (const label of labels) {
    const detected = isCorrection(label.text);
    const isHit = detected && label.correction;
    const isMiss = !detected && label.correction;
    const isFalseAlarm = detected && !label.correction;
    hits += isHit ? 1 : 0;
    misses += isMiss ? 1 : 0;
    falseAlarms += isFalseAlarm ? 1 : 0;
    const mark = isMiss ? 'MISS ' : (isFalseAlarm ? 'FALSE' : '');
    if (mark !== '') {
      console.log(`${mark} ${label.text.replace(/\s+/g, ' ').slice(0, 120)}`);
    }
  }
  const precision = hits / Math.max(1, hits + falseAlarms);
  const recall = hits / Math.max(1, hits + misses);
  console.log(`prompts ${labels.length}, corrections ${hits + misses}, hits ${hits}, misses ${misses}, `
    + `false alarms ${falseAlarms}, precision ${precision.toFixed(2)}, recall ${recall.toFixed(2)}`);
}
