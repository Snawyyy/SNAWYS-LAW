// Keep only short fingerprints in the session stamp. Repeated checks can
// be intentional, so the hook advises and never blocks a tool.
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';

const WINDOW = 8;
const messages = {
  git: 'Reuse the Git result until the checkout or remote may have changed.',
  read: 'Reuse unchanged output. Read only missing lines or changed files.',
  poll: 'Wait for completion on the next poll, up to 30 seconds when available.',
};

function fingerprint(payload) {
  const input = payload.tool_input ?? {};
  const raw = typeof input === 'string' ? input : input.command ?? input.cmd ?? input.code ?? input.input ?? '';
  const text = typeof raw === 'string' ? raw : '';
  const poll = payload.tool_name === 'write_stdin' || text.includes('write_stdin(');
  if (poll) {
    const wait = input.yield_time_ms ?? text.match(/yield_time_ms["']?\s*:\s*(\d+)/)?.[1];
    const id = input.session_id ?? text.match(/session_id["']?\s*:\s*(\d+)/)?.[1];
    return id && Number(wait) < 10000 ? key('poll', String(id)) : '-';
  }
  const git = text.match(/\bgit (?:status|rev-parse|diff|log)\b[^;&|`'"\n]*/);
  if (git) return key('git', git[0].trim());
  if (payload.tool_name === 'Read' || payload.tool_name === 'read_file') {
    return key('read', JSON.stringify(input));
  }
  const read = text.match(/\b(?:cat|sed|rg|head|tail|grep)\s+[^;&|`\n]+/);
  return read ? key('read', read[0].trim()) : '-';
}

function key(kind, text) {
  return kind + ':' + createHash('sha256').update(text).digest('hex').slice(0, 16);
}

export function reminder(path, payload) {
  const current = fingerprint(payload);
  appendFileSync(path, current + '\n');
  const calls = readFileSync(path, 'utf8').trimEnd().split('\n');
  const recent = calls.slice(-WINDOW - 1, -1);
  if (current !== '-' && recent.filter(k => k === current).length === 1) {
    return messages[current.split(':')[0]];
  }
  return calls.length % WINDOW ? '' : 'Reuse results, batch checks, wait for builds. Stop once verified.';
}
