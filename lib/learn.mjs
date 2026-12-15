// Learn manager: decides when a finished task should leave a line in the
// vault. A task that had to read code, and wrote nothing to the vault, gets
// one nudge before it ends: record what would have led it straight there.
// The omp extension and the Claude Code Stop hook both go through it.

import { resolve } from 'node:path';
import { vaultDir } from './vault.mjs';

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

export const LEARN_NUDGE = 'You read code for this task. If the vault lacked what led you there, '
  + 'add that one line now to the note that should have had it (the file in the system\'s Code page, '
  + 'a cause or fix in a memory note), naming files and symbols, never line numbers. Then finish. '
  + 'If the vault already had it, finish without changes.';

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

// Calls are the task's tool calls as { name, input }.
export function needsLesson(calls) {
  const kinds = calls.map((call) => toolKind(call.name, call.input));
  const codeReads = kinds.filter((kind) => kind === 'code-read').length;
  const hasVaultWrite = kinds.includes('vault-write');
  return codeReads >= MIN_CODE_READS && !hasVaultWrite;
}
