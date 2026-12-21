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

import { sessionText } from '../lib/law.mjs';
import { recallText } from '../lib/recall.mjs';
import { lessonWorkflow, stopNudge } from '../lib/learn.mjs';
import { logContext } from '../lib/logs.mjs';

const REVIVE = 'revive';
const RECALL_TYPE = 'snawys-law-recall';
const SUBAGENT = 'sub';

export default function snawysLaw(pi) {
  pi.setLabel("Snawy's Law");
  const mode = process.env.SNAWYS_MUSE_MODE;
  const isLookup = mode === 'ask';
  const isPatch = mode === 'patch';
  let text = null;
  let calls = [];
  let prompt = '';
  let cwd = '';
  // Which learn nudges this prompt got: the lesson, then the recall check.
  let sent = {};
  // What recall has shown this session, so later prompts do not resend it.
  const recallSession = { shown: new Set() };
  pi.on('before_agent_start', (event, ctx) => {
    const isRevive = event.reason === REVIVE;
    if (isRevive) {
      return undefined;
    }
    calls = [];
    sent = {};
    prompt = event.prompt || '';
    cwd = ctx.cwd;
    text ??= sessionText(ctx.cwd, { isSubagent: ctx.agent?.kind === SUBAGENT });
    const result = { systemPrompt: [...event.systemPrompt, text] };
    if (isPatch) {
      result.systemPrompt.push(
        'Patch only. The reviewer owns all testing. Tests are read-only. Resolve the request from the relevant source, ' +
        'not by exploring tests or tooling. After all requested edits succeed, stop using tools and report what changed and that tests were not run.',
        'Use native tool calls only. Never print tool markup. For a self-contained function, read its definition and patch it directly.',
      );
    } else if (!isLookup) {
      const append = pi.getActiveTools().find((name) => /(?:^|__)vault_append$/.test(name));
      if (append) result.systemPrompt.push(lessonWorkflow(append));
    }
    const recall = recallText(event.prompt, ctx.cwd, recallSession);
    const hasRecall = recall !== '';
    if (hasRecall) {
      result.message = { customType: RECALL_TYPE, content: recall, display: false, attribution: 'agent' };
    }
    return result;
  });
  pi.on('context', logContext);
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
    // omp also exposes MCP commands through bash.
    const tools = pi.getActiveTools();
    const canReplace = tools.some((name) => name === 'bash' || /(?:^|__)vault_replace$/.test(name));
    const canWrite = canReplace || tools.some((name) => /(?:^|__)vault_(append|create)$/.test(name));
    if (!canWrite) {
      return undefined;
    }
    const nudge = stopNudge({ calls, prompt, cwd, sent, canReplace });
    const isDue = nudge !== null;
    if (!isDue) {
      return undefined;
    }
    sent = { ...sent, [nudge.kind]: true };
    return { continue: true, additionalContext: nudge.text };
  });
}
