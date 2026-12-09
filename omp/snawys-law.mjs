// omp extension: the omp side of the SessionStart and SubagentStart hooks.
//
// omp does not run Claude Code command hooks, so this module adds the same
// session text (answering rules, skill, matching vault project) to the
// system prompt. omp binds the factory again for every session, subagents
// included, so each session reads the vault once, on its first prompt.

import { sessionText } from '../lib/law.mjs';

const REVIVE = 'revive';

export default function snawysLaw(pi) {
  pi.setLabel("Snawy's Law");
  let text = null;
  pi.on('before_agent_start', (event, ctx) => {
    const isRevive = event.reason === REVIVE;
    if (isRevive) {
      return undefined;
    }
    text ??= sessionText(ctx.cwd);
    return { systemPrompt: [...event.systemPrompt, text] };
  });
}
