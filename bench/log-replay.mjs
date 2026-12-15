// Replay one session's reads through the context filter, without storing or printing log text.
import { logContext } from '../lib/logs.mjs';

const LIMIT = 10000;
const LABEL = /^(\d\d:\d\d:\d\d +)(\[=\d+\])(?: ([^\n]*))?$/;

function expand(text) {
  const bodies = new Map();
  return text.slice(text.indexOf('\n') + 1).split('\n').map(line => {
    const match = LABEL.exec(line.endsWith('\r') ? line.slice(0, -1) : line);
    if (!match) return line;
    const [, clock, label, body] = match;
    if (!bodies.has(label)) {
      if (body === undefined) throw new Error('Missing log reference');
      bodies.set(label, body);
    }
    return clock + bodies.get(label) + (line.endsWith('\r') ? '\r' : '');
  }).join('\n');
}

export async function replayLogs(archive, session) {
  const rows = await archive.messages(session, { kinds: ['call', 'result'], limit: LIMIT, silent: true });
  if (rows.length === LIMIT) throw new Error('Incomplete history: message limit reached');
  const messages = [];
  const report = { reads: 0, folded: 0, before: 0, after: 0 };
  for (const row of rows) {
    if (row.tool !== 'read') continue;
    if (row.kind === 'call') {
      messages.push({ role: 'assistant', content: [{ type: 'toolCall', name: row.tool, id: row.callId, arguments: row.args }] });
    } else {
      messages.push({ role: 'toolResult', toolName: row.tool, toolCallId: row.callId,
        isError: row.isError, content: [{ type: 'text', text: row.text }] });
    }
  }
  const view = logContext({ messages })?.messages ?? messages;
  for (let i = 0; i < messages.length; i++) {
    if (messages[i].role !== 'toolResult') continue;
    const before = messages[i].content[0].text;
    const after = view[i].content[0].text;
    report.reads++;
    report.before += before.length;
    report.after += after.length;
    if (before === after) continue;
    if (expand(after) !== before) throw new Error(`Lossy result: ${messages[i].toolCallId}`);
    report.folded++;
  }
  return report;
}
