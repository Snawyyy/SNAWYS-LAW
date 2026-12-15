// Run from omp JS eval with its read-only archive. Keep transcripts in memory.
const LARGE = 10000;
const LIMIT = 10000;
const KINDS = ['user', 'call', 'result'];

function readSource(path = '') {
  if (/^https?:\/\//i.test(path)) return 'web';
  if (path.startsWith('local://paste-')) return 'paste';
  if (path.includes('://')) return 'other URI';
  return 'file';
}

export async function analyze(archive, options = {}) {
  const sessions = await archive.sessions({ since: '7d', ...options, silent: true });
  const turns = [];
  for (const session of sessions) {
    const messages = await archive.messages(session.id, { kinds: KINDS, limit: LIMIT, silent: true });
    if (messages.length === LIMIT) throw new Error(`Narrow the selection: ${session.id} reached the message cap`);
    const pending = new Map();
    let turn;
    const seen = new Set();
    for (const m of messages) {
      if (m.kind === 'user') {
        turn = { session: session.id, entry: m.entry, calls: 0, errors: 0, chars: 0, tools: Object.create(null) };
        turns.push(turn);
        turn.flags = [];
        seen.clear();
      } else if (turn && m.kind === 'call') {
        turn.calls++;
        const tool = turn.tools[m.tool] ??= { calls: 0, errors: 0, chars: 0 };
        tool.calls++;
        const source = m.tool === 'read' ? readSource(m.args?.path) : undefined;
        pending.set(m.callId, { turn, tool, source });
      } else if (m.kind === 'result' && pending.has(m.callId)) {
        const pair = pending.get(m.callId);
        pending.delete(m.callId);
        const repeated = m.tool === 'read' && m.text && seen.has(m.text);
        if (m.tool === 'read' && !m.isError) seen.add(m.text);
        const reason = m.isError ? 'error' : repeated ? 'duplicate read' : m.text.length >= LARGE ? 'large' : null;
        if (reason) pair.turn.flags.push({ reason, tool: m.tool, chars: m.text.length, callId: m.callId, source: pair.source });
        for (const row of [pair.turn, pair.tool]) {
          row.chars += m.text.length;
          if (m.isError) row.errors++;
        }
      }
    }
  }
  return turns.sort((a, b) => b.chars - a.chars);
}

// Exclusive categories keep the same result from counting twice.
export function rank(turns) {
  const groups = new Map();
  for (const { session, entry, flags } of turns) {
    for (const flag of flags) {
      const key = flag.source ? `${flag.reason}:${flag.tool}:${flag.source}` : `${flag.reason}:${flag.tool}`;
      const group = groups.get(key) ?? { key, count: 0, chars: 0, largest: 0 };
      group.count++;
      group.chars += flag.chars;
      if (!group.example || group.largest < flag.chars) {
        group.largest = flag.chars;
        group.example = { session, entry, callId: flag.callId };
      }
      groups.set(key, group);
    }
  }
  return [...groups.values()].sort((a, b) => b.chars - a.chars || b.count - a.count);
}
