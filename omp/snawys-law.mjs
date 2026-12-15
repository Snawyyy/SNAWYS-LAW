// omp extension: the omp side of the SessionStart, SubagentStart,
// UserPromptSubmit and Stop hooks.
//
// omp does not run Claude Code command hooks, so this module adds the same
// session text (answering rules, skill, matching vault project) to the
// system prompt, and with each prompt a message holding the vault lines that
// match it. A task that read code and wrote nothing to the vault is asked
// once, before it stops, to leave the line that would have led it there.
// omp binds the factory again for every session, subagents included, so
// each session reads the vault once, on its first prompt.

import { sessionText } from '../lib/law.mjs';
import { recallText } from '../lib/recall.mjs';
import { LEARN_NUDGE, needsLesson } from '../lib/learn.mjs';
import { logContext } from '../lib/logs.mjs';

const REVIVE = 'revive';
const RECALL_TYPE = 'snawys-law-recall';
const SUBAGENT = 'sub';

export default function snawysLaw(pi) {
  pi.setLabel("Snawy's Law");
  let text = null;
  let calls = [];
  let isNudged = false;
  // What recall has shown this session, so later prompts do not resend it.
  const recallSession = { shown: new Set() };
  pi.on('before_agent_start', (event, ctx) => {
    const isRevive = event.reason === REVIVE;
    if (isRevive) {
      return undefined;
    }
    calls = [];
    isNudged = false;
    text ??= sessionText(ctx.cwd, { isSubagent: ctx.agent?.kind === SUBAGENT });
    const result = { systemPrompt: [...event.systemPrompt, text] };
    const recall = recallText(event.prompt, ctx.cwd, recallSession);
    const hasRecall = recall !== '';
    if (hasRecall) {
      result.message = { customType: RECALL_TYPE, content: recall, display: false, attribution: 'agent' };
    }
    return result;
  });
  pi.on('context', logContext);
  pi.on('tool_call', (event) => {
    calls.push({ name: event.toolName, input: event.input });
    return undefined;
  });
  pi.on('session_stop', () => {
    const isDue = !isNudged && needsLesson(calls);
    if (!isDue) {
      return undefined;
    }
    isNudged = true;
    return { continue: true, additionalContext: LEARN_NUDGE };
  });
}
