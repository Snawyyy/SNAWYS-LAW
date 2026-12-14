// omp extension: the omp side of the SessionStart, SubagentStart and
// UserPromptSubmit hooks.
//
// omp does not run Claude Code command hooks, so this module adds the same
// session text (answering rules, skill, matching vault project) to the
// system prompt, and with each prompt a message holding the vault lines that
// match it. omp binds the factory again for every session, subagents
// included, so each session reads the vault once, on its first prompt.

import { sessionText } from '../lib/law.mjs';
import { recallText } from '../lib/recall.mjs';

const REVIVE = 'revive';
const RECALL_TYPE = 'snawys-law-recall';

export default function snawysLaw(pi) {
  pi.setLabel("Snawy's Law");
  let text = null;
  pi.on('before_agent_start', (event, ctx) => {
    const isRevive = event.reason === REVIVE;
    if (isRevive) {
      return undefined;
    }
    text ??= sessionText(ctx.cwd);
    const result = { systemPrompt: [...event.systemPrompt, text] };
    const recall = recallText(event.prompt, ctx.cwd);
    const hasRecall = recall !== '';
    if (hasRecall) {
      result.message = { customType: RECALL_TYPE, content: recall, display: false, attribution: 'agent' };
    }
    return result;
  });
}
