// omp extension: the omp side of the SessionStart, SubagentStart,
// UserPromptSubmit and Stop hooks.
//
// omp does not run Claude Code command hooks, so this module adds the same
// session text (answering rules, skill, matching vault project) to the
// system prompt, and with each prompt a message holding the vault lines that
// match it. A task that read code and wrote nothing to the vault is asked
// once, before it stops, to leave the line that would have led it there;
// one whose new line the request's recall would not bring back is asked
// once to reword it.
// omp binds the factory again for every session, subagents included, so
// each session reads the vault once, on its first prompt.

import { readFileSync } from 'node:fs';
import { MUSE, STANDARD, profileFor } from '../lib/profiles.mjs';
import { sessionText } from '../lib/law.mjs';
import { recallText } from '../lib/recall.mjs';
import { lessonWorkflow, stopNudge } from '../lib/learn.mjs';
import { logContext } from '../lib/logs.mjs';

const REVIVE = 'revive';
const RECALL_TYPE = 'snawys-law-recall';
const MUSE_RECALL = 'snawys-law-muse-recall';
let musePrompt;
const SUBAGENT = 'sub';

export default function snawysLaw(pi) {
  pi.setLabel("Snawy's Law");
  let profile = STANDARD;
  let isLookup = false;
  let isPatch = false;
  let text;
  let calls = [];
  let prompt = '';
  let cwd = '';
  // Which learn nudges this prompt got: the lesson, then the recall check.
  let sent = {};
  // What recall has shown this session, so later prompts do not resend it.
  const recallSession = { shown: new Set(), profile };
  pi.on('before_agent_start', (event, ctx) => {
    const next = profileFor(ctx.model);
    const switched = next !== profile || ctx.cwd !== cwd;
    const isRevive = event.reason === REVIVE;
    if (isRevive && !switched) return undefined;
    if (switched) {
      profile = next;
      recallSession.profile = profile;
      recallSession.shown.clear();
      text = undefined;
    }
    const mode = profile === MUSE ? process.env.SNAWYS_MUSE_MODE : undefined;
    isLookup = mode === 'ask';
    isPatch = mode === 'patch';
    calls = [];
    sent = {};
    prompt = event.prompt || '';
    cwd = ctx.cwd;
    text ??= sessionText(cwd, { isSubagent: ctx.agent?.kind === SUBAGENT, profile });
    const result = { systemPrompt: [...event.systemPrompt] };
    if (profile === MUSE) {
      musePrompt ??= readFileSync(new URL('./muse.md', import.meta.url), 'utf8').trim();
      if (!event.systemPrompt.some((part) => part.includes(musePrompt))) result.systemPrompt.push(musePrompt);
    }
    result.systemPrompt.push(text);
    if (isPatch) {
      result.systemPrompt.push(
        'Patch only. The reviewer owns all testing. Tests are read-only. Resolve the request from the relevant source, ' +
        'not by exploring tests or tooling. After all requested edits succeed, stop using tools and report what changed and that tests were not run.',
        'Use native tool calls only. Never print tool markup. For a self-contained function, read its definition and patch it directly.',
      );
    } else if (profile === MUSE && !isLookup) {
      const append = pi.getActiveTools().find((name) => /(?:^|__)vault_append$/.test(name));
      if (append) result.systemPrompt.push(lessonWorkflow(append));
    }
    const recall = recallText(event.prompt, ctx.cwd, recallSession);
    const hasRecall = recall !== '';
    if (hasRecall) {
      const customType = profile === MUSE ? MUSE_RECALL : RECALL_TYPE;
      result.message = { customType, content: recall, display: false, attribution: 'agent' };
    }
    return result;
  });
  pi.on('context', (event) => {
    // A previous model's recall footer is not an instruction for this one.
    const other = profile === MUSE ? RECALL_TYPE : MUSE_RECALL;
    const folded = logContext(event);
    const messages = folded?.messages ?? event.messages;
    if (!messages.some((message) => message.customType === other)) return folded;
    return { messages: messages.filter((message) => message.customType !== other) };
  });
  pi.on('tool_call', (event) => {
    if (isLookup && event.toolName !== 'read') {
      return { block: true, reason: 'Lookup only. Answer the question without changing files.' };
    }
    if (isPatch && event.toolName !== 'read' && event.toolName !== 'edit') {
      return { block: true, reason: 'Patch only. Use read and edit; the reviewer runs tests.' };
    }
    if (!isLookup && !isPatch) calls.push({ name: event.toolName, input: event.input });
    return undefined;
  });
  pi.on('session_stop', () => {
    if (isLookup || isPatch) {
      return undefined;
    }
    let canReplace = true;
    if (profile === MUSE) {
      // omp also exposes MCP commands through bash.
      const tools = pi.getActiveTools();
      canReplace = tools.some((name) => name === 'bash' || /(?:^|__)vault_replace$/.test(name));
      if (!canReplace && !tools.some((name) => /(?:^|__)vault_(append|create)$/.test(name))) return undefined;
    }
    const nudge = stopNudge({ calls, prompt, cwd, sent, canReplace, profile });
    const isDue = nudge !== null;
    if (!isDue) {
      return undefined;
    }
    sent = { ...sent, [nudge.kind]: true };
    return { continue: true, additionalContext: nudge.text };
  });
}
