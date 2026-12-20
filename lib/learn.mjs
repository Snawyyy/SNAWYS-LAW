// Learn manager: decides when a finished task should leave a line in the
// vault, and checks that the line it left will be found. A task that had to
// read code, and wrote nothing to the vault, gets one nudge before it ends:
// record what would have led it straight there, starting with what the
// request asked, in its words, since recall finds lines by the words of the
// next prompt. A task that read code and did write gets the request's
// recall run again; when none of its new lines comes back in the leads (or
// in the notes loaded at start), one more nudge asks to reword the line.
// So each task that had to dig leaves a line the same question finds next
// time. The omp extension and the Claude Code Stop hook both go through it.

import { resolve } from 'node:path';
import { vaultDir } from './vault.mjs';
import { recallText } from './recall.mjs';
import { projectText } from './law.mjs';

const VAULT_WRITE_TOOL = /vault_(create|append|replace)\b/;
const VAULT_TOOL = /vault_[a-z]+\b/;
const FILE_WRITE_TOOLS = new Set(['edit', 'write', 'multiedit', 'ast_edit', 'notebookedit']);
const CODE_READ_TOOLS = new Set(['read', 'grep', 'glob', 'find', 'lsp', 'ast_grep', 'search']);
const SHELL_READ = /(^|[\s;|&(])(rg|grep|cat|sed|head|tail|find|fd|awk|less)\s/;
const MIN_CODE_READS = 2;
// Notes, not code: the skill, and any repo's carried law vault.
const SKILL_URL = /^skill:\/\//;
const CARRIED_VAULT = /[\\/]law-vault([\\/]|["'\s]|$)/;
const IS_WINDOWS = process.platform === 'win32';
// A written line must be this long to be told apart from markup.
const MIN_LESSON_CHARS = 20;
// The start of a written line that must come back; leads clip long lines.
const LESSON_PROBE_CHARS = 60;
const MAX_REQUEST_CHARS = 160;
const NUDGE_MARKS = ['You read code for this task', 'The vault line you wrote', 'The user corrected you'];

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

export function learnNudge(prompt) {
  return `${NUDGE_MARKS[0]}. If the vault lacked what led you there, add that one line now to the note `
    + 'that should have had it (the file in the system\'s Code page, a cause or fix in a memory note), '
    + `naming files and symbols, never line numbers. Start the line with ${requestClause(prompt)}, `
    + 'so a session asked it again finds the line in its leads. Then finish. If the vault already had it, '
    + 'finish without changes.';
}

export function correctionNudge(prompt) {
  return `${NUDGE_MARKS[2]} ("${quoted(prompt)}"). If it holds beyond this task, a rule or preference a later `
    + 'session should already follow, add it now as one line to the project\'s rules note (or a memory note), '
    + 'saying when it applies and what to do instead. Then finish. If it was a one-off fact of this task, '
    + 'finish without changes.';
}

export function recallMissNudge(prompt) {
  return `${NUDGE_MARKS[1]} does not come back in the vault leads for this request. Reword it to start `
    + `with ${requestClause(prompt)}, keeping the files and symbols, so the next session asked it finds it. `
    + 'Then finish.';
}

// A prompt that tells the assistant it got something wrong, or how to do it
// instead: the user's correction, a rule the next session should already know.
const CORRECTION_START = /^\s*(no\b|nope\b|wrong\b|not (that|this|like)\b|that'?s (not|wrong)\b|don'?t (put|write|add|touch|do|use|make|change)\b|do not\b|stop\b|never\b|i (said|told you|asked)\b|you (didn'?t|did not|forgot|missed|broke)\b|why (did|didn'?t|would|not|only|into)\b|isn'?t it\b|(yes,? )?but\b|actually\b|instead\b|there has to be|לא\b|טעות|אמרתי|למה עשית)/i;
const CORRECTION_ANYWHERE = /\b(i (said|told you|asked you)( to| not)?|you (were|was) supposed to|that'?s (wrong|not what)|not what i (asked|wanted|meant)|you (keep|still)\b|again you\b|from now on|stop (doing|using|adding)|don'?t ever|when i say|regardless|not needed|should have)\b/i;

export function isCorrection(prompt) {
  const text = String(prompt || '');
  return CORRECTION_START.test(text) || CORRECTION_ANYWHERE.test(text);
}

// The text a plugin nudge sent; a host may log it as a user message.
export function isNudgeText(text) {
  return NUDGE_MARKS.some((mark) => String(text).includes(mark));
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
export function needsLesson(calls) {
  return codeReadCount(calls) >= MIN_CODE_READS && !hasVaultWrite(calls);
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
export function lessonFound(prompt, cwd, lines) {
  const seen = `${projectText(cwd)}\n${recallText(prompt, cwd)}`;
  return lines.some((line) => seen.includes(line.slice(0, LESSON_PROBE_CHARS)));
}

// What to say before a task stops, or null. `sent` says which nudges this
// request already got ({ lesson, miss }), so each comes at most once.
// A correction gets the lesson slot's one nudge even when no code was read.
export function stopNudge({ calls, prompt, cwd, sent = {} }) {
  const didDig = codeReadCount(calls) >= MIN_CODE_READS;
  const isCorrected = isCorrection(prompt);
  const isWorthALine = didDig || isCorrected;
  if (!isWorthALine) {
    return null;
  }
  const isLessonDue = !sent.lesson && !hasVaultWrite(calls);
  if (isLessonDue) {
    return { kind: 'lesson', text: isCorrected ? correctionNudge(prompt) : learnNudge(prompt) };
  }
  const lines = writtenLines(calls);
  const isCheckable = !sent.miss && lines.length > 0 && String(prompt || '').trim() !== '';
  const isMissDue = isCheckable && !lessonFound(prompt, cwd, lines);
  return isMissDue ? { kind: 'miss', text: recallMissNudge(prompt) } : null;
}
