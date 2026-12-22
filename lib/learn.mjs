// Learn manager: decides when a finished task should leave a line in the
// vault, and checks that the line it left will be found. A task that had to
// read code, and wrote nothing to the vault, gets one nudge before it ends:
// record what would have led it straight there, starting with what the
// request asked, in its words, since recall finds lines by the words of the
// next prompt. A task that read code and did write gets the request's
// recall run again; when none of its new lines comes back in the leads (or
// in the notes loaded at start), one more nudge asks to reword the line,
// unless the request's words are too everyday to find any line.
// So each task that had to dig leaves a line the same question finds next
// time. The omp extension and the Claude Code Stop hook both go through it.

import { resolve } from 'node:path';
import { vaultDir } from './vault.mjs';
import { canRecall, recallText } from './recall.mjs';
import { projectText } from './law.mjs';
import { MUSE, STANDARD } from './profiles.mjs';

const VAULT_WRITE_TOOL = /vault_(create|append|replace)\b/;
const VAULT_TOOL = /vault_[a-z]+\b/;
const FILE_WRITE_TOOLS = new Set(['edit', 'write', 'multiedit', 'ast_edit', 'notebookedit']);
const CODE_READ_TOOLS = new Set(['read', 'grep', 'glob', 'find', 'lsp', 'ast_grep', 'search']);
const SHELL_READ = /(^|[\s;|&(])(rg|grep|cat|sed|head|tail|find|fd|awk|less)\s/;
// Notes, not code: the skill, and any repo's carried law vault.
const SKILL_URL = /^skill:\/\//;
const CARRIED_VAULT = /[\\/]law-vault([\\/]|["'\s]|$)/;
const IS_WINDOWS = process.platform === 'win32';
// A written line must be this long to be told apart from markup.
const MIN_LESSON_CHARS = 20;
// The start of a written line that must come back; leads clip long lines.
const LESSON_PROBE_CHARS = 60;
const MAX_REQUEST_CHARS = 160;
const NUDGE_MARKS = ['You read code for this task', 'The vault line you wrote'];
// How a host's own notices start: a background command that ended, or the
// summary a compacted session goes on from.
const NOTICE_START = /^\s*(<system-reminder>\s*)?(<task-notification>|\[SYSTEM NOTIFICATION\b|This session is being continued from a previous conversation\b)/;

// Only hosts offering a direct append tool can name it in the workflow.
export function lessonWorkflow(tool) {
  return `For a missing fact: read the defining source, read skill://snawys-law, `
    + `then ${tool} one line to the relevant note from the leads. Include the requested fact, `
    + 'source path and symbol. Answer the original question immediately after success. '
    + 'Skip the write if the notes already contain the fact.';
}

// The request as quoted in a nudge: one line, clipped.
function quoted(prompt) {
  const line = String(prompt || '').replace(/\s+/g, ' ').trim();
  const isLong = line.length > MAX_REQUEST_CHARS;
  return isLong ? `${line.slice(0, MAX_REQUEST_CHARS - 3)}...` : line;
}

function requestClause(prompt) {
  const request = quoted(prompt);
  return request === '' ? 'what the request asked, in its words' : `what the request asked, in its words ("${request}")`;
}

export function learnNudge(prompt, profile = STANDARD) {
  return `${NUDGE_MARKS[0]}. If the vault lacked what led you there, add that one line now to the note `
    + 'that should have had it (the file in the system\'s Code page, a cause or fix in a memory note), '
    + `naming files and symbols, never line numbers. Start the line with ${requestClause(prompt)}, `
    + 'so a session asked it again finds the line in its leads. '
    + (profile === MUSE
      ? 'Skip this if the fact is already recorded or no vault write tool is available. Answer the original request, not this reminder.'
      : 'Then finish. If the vault already had it, finish without changes.');
}

export function recallMissNudge(prompt, profile = STANDARD) {
  return `${NUDGE_MARKS[1]} does not come back in the vault leads for this request. Reword it to start `
    + `with ${requestClause(prompt)}, keeping the files and symbols, so the next session asked it finds it. `
    + (profile === MUSE ? 'Answer the original request, not this reminder.' : 'Then finish.');
}

// The text a plugin nudge sent; a host may log it as a user message.
export function isNudgeText(text) {
  return NUDGE_MARKS.some((mark) => String(text).includes(mark));
}

// A message the host wrote, not the user: work after it still belongs to the
// user's last request, and its words are no request to recall or quote.
export function isNoticeText(text) {
  return NOTICE_START.test(String(text));
}

// Windows paths compare with either slash and in any case.
function comparable(text) {
  const slashed = text.replace(/\\/g, '/');
  return IS_WINDOWS ? slashed.toLowerCase() : slashed;
}

const vaultText = comparable(vaultDir);

function hasVaultPath(text) {
  return comparable(text).includes(vaultText) || CARRIED_VAULT.test(text);
}

function isInVault(path) {
  const isPath = typeof path === 'string' && path !== '';
  return isPath && !SKILL_URL.test(path) && hasVaultPath(resolve(path));
}

// Sorts one tool call into 'vault-write', 'code-read' or 'other'.
export function toolKind(name, input) {
  const tool = String(name || '').toLowerCase();
  const args = input || {};
  const path = args.path || args.file_path || args.notebook_path || '';
  const command = String(args.command || '');
  const isVaultWrite = VAULT_WRITE_TOOL.test(tool) || (tool === 'bash' && VAULT_WRITE_TOOL.test(command))
    || (FILE_WRITE_TOOLS.has(tool) && isInVault(path));
  if (isVaultWrite) {
    return 'vault-write';
  }
  const isVaultCall = VAULT_TOOL.test(tool) || VAULT_TOOL.test(command) || isInVault(path)
    || SKILL_URL.test(path) || hasVaultPath(command);
  if (isVaultCall) {
    return 'other';
  }
  const isCodeRead = CODE_READ_TOOLS.has(tool) || (tool === 'bash' && SHELL_READ.test(command));
  return isCodeRead ? 'code-read' : 'other';
}

function codeReadCount(calls) {
  return calls.filter((call) => toolKind(call.name, call.input) === 'code-read').length;
}

function hasVaultWrite(calls) {
  return calls.some((call) => toolKind(call.name, call.input) === 'vault-write');
}

// Calls are the task's tool calls as { name, input }.
export function needsLesson(calls, profile = STANDARD) {
  return codeReadCount(calls) >= profile.minReads && !hasVaultWrite(calls);
}

// The lines a task wrote to the vault, long enough to search for.
export function writtenLines(calls) {
  const texts = [];
  for (const call of calls.filter((entry) => toolKind(entry.name, entry.input) === 'vault-write')) {
    const args = call.input || {};
    texts.push(args.text, args.content, args.new, args.new_string, args.newText);
    for (const edit of Array.isArray(args.edits) ? args.edits : []) {
      texts.push(edit.new_string, edit.newText);
    }
  }
  return texts.filter((text) => typeof text === 'string')
    .flatMap((text) => text.split(/\r?\n/))
    .map((line) => line.trim())
    .filter((line) => line.length >= MIN_LESSON_CHARS);
}

// Whether a session asked the same request would see one of the lines:
// in its leads, or in the notes loaded at session start.
export function lessonFound(prompt, cwd, lines, profile = STANDARD) {
  const seen = `${projectText(cwd)}\n${recallText(prompt, cwd, { profile, shown: new Set() })}`;
  return lines.some((line) => seen.includes(line.slice(0, LESSON_PROBE_CHARS)));
}

// What to say before a task stops, or null. `sent` says which nudges this
// request already got ({ lesson, miss }), so each comes at most once.
export function stopNudge({ calls, prompt, cwd, sent = {}, canReplace = true, profile = STANDARD }) {
  const didDig = codeReadCount(calls) >= profile.minReads;
  if (!didDig) {
    return null;
  }
  const isLessonDue = !sent.lesson && !hasVaultWrite(calls);
  if (isLessonDue) {
    return { kind: 'lesson', text: learnNudge(prompt, profile) };
  }
  // An append-only session cannot reword its line without leaving a duplicate.
  if (!canReplace || sent.miss) {
    return null;
  }
  const lines = writtenLines(calls);
  const isCheckable = lines.length > 0 && String(prompt || '').trim() !== '';
  // No rewording helps a request whose words find nothing ("done", "yes").
  const isMissDue = isCheckable && !lessonFound(prompt, cwd, lines, profile) && canRecall(prompt, cwd, profile);
  return isMissDue ? { kind: 'miss', text: recallMissNudge(prompt, profile) } : null;
}
