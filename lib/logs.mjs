// Fold identical timestamped messages, never timestamps, ordering or distinct details.
const MIN_CHARS = 10000;
const MIN_BODY = 40;
const MAX_RATIO = 0.9;
const CLOCK = /^\d\d:\d\d:\d\d +/;
const RESERVED = /\[=\d+\]/;
const LEVEL = /\b(?:trace|debug|info|notice|warn(?:ing)?|err(?:or)?|critical|fatal|alert|emergency)\b/i;
const WORKER = /\bworker(?:[_-]?id)?(?:\s*[:=#-]\s*|\s+)[\w.-]+/i;
const LEGEND = 'Repeated log messages: [=N] repeats the text after the first [=N] on its own timestamp.\n';
const LOG_READ = /(?:\.log|^local:\/\/paste-\d+\.md)(?::[\d,+-]+)?$/i;

export function compactLog(text) {
  if (text.length < MIN_CHARS || RESERVED.test(text)) return text;
  const lines = text.split('\n');
  const first = new Map();
  let labels = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const clock = CLOCK.exec(line)?.[0];
    if (!clock || line.length - clock.length < MIN_BODY) continue;
    const body = line.slice(clock.length);
    const prior = first.get(body);
    if (!prior) {
      first.set(body, { index: i, clock, label: '' });
      continue;
    }
    if (!prior.label) {
      prior.label = `[=${++labels}]`;
      lines[prior.index] = prior.clock + prior.label + ' ' + body;
      const level = LEVEL.exec(body)?.[0];
      const worker = WORKER.exec(body)?.[0];
      if (level) prior.label += ' ' + level;
      if (worker) prior.label += ' ' + worker;
    }
    lines[i] = clock + prior.label + (body.endsWith('\r') ? '\r' : '');
  }
  if (!labels) return text;
  const folded = LEGEND + lines.join('\n');
  return folded.length <= text.length * MAX_RATIO ? folded : text;
}

// Only change the outbound view. Match the read request so :raw and source files stay exact.
export function logContext({ messages }) {
  let output;
  const logCalls = new Set();
  for (let i = 0; i < messages.length; i++) {
    const message = messages[i];
    if (message.role === 'assistant' && Array.isArray(message.content)) {
      for (const part of message.content) {
        if (part.type === 'toolCall' && part.name === 'read' && LOG_READ.test(part.arguments?.path)) {
          logCalls.add(part.id);
        }
      }
    }
    const isRead = message.role === 'toolResult' && message.toolName === 'read' && !message.isError
      && logCalls.has(message.toolCallId) && message.content.length === 1;
    if (!isRead) continue;
    const part = message.content[0];
    if (part.type !== 'text') continue;
    const text = compactLog(part.text);
    if (text === part.text) continue;
    output ??= messages.slice();
    output[i] = { ...message, content: [{ ...part, text }] };
  }
  return output && { messages: output };
}
