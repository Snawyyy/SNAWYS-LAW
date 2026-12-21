// Exercise both models in one omp extension instance without contacting a provider.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

process.env.SNAWYS_VAULT = fileURLToPath(new URL('./mock/vault', import.meta.url));
const { default: activate } = await import('../omp/snawys-law.mjs');
const cwd = fileURLToPath(new URL('./mock/kettle', import.meta.url));
const sonnet = { provider: 'anthropic', id: 'claude-sonnet-4-6' };
const muse = { provider: 'llama.cpp', id: 'glimmer' };
const hooks = {};
activate({
  setLabel() {},
  on(name, handler) { hooks[name] = handler; },
  getActiveTools: () => ['read', 'edit', 'vault_append'],
});
function start(model, prompt = 'How long does black tea steep?') {
  const event = { prompt, systemPrompt: ['Host scope'] };
  const result = hooks.before_agent_start(event, { cwd, model });
  assert.equal(result.systemPrompt[0], 'Host scope');
  return result;
}
const tool = (toolName) => hooks.tool_call({ toolName, input: { path: 'src/brew.js' } });
process.env.SNAWYS_MUSE_MODE = 'ask';
const original = start(sonnet);
assert.match(original.systemPrompt.join('\n'), /Each prompt comes with the vault lines/);
assert.doesNotMatch(original.systemPrompt.join('\n'), /For a missing fact|You are a coding agent/);
assert.equal(tool('edit'), undefined);
tool('read');
assert.equal(hooks.session_stop(), undefined);
tool('read');
assert.match(hooks.session_stop().additionalContext, /Then finish/);
const tuned = start(muse);
assert.match(tuned.systemPrompt.join('\n'), /You are a coding agent/);
assert.match(tuned.message.content, /Use the text above as evidence/);
assert.equal(tool('edit').block, true);
assert.equal(hooks.session_stop(), undefined);
assert.deepEqual(start(sonnet), original);
assert.equal(tool('edit'), undefined);
const messages = [original.message, tuned.message];
assert.deepEqual(hooks.context({ messages }).messages, [original.message]);
process.env.SNAWYS_MUSE_MODE = 'patch';
start(muse);
assert.equal(tool('edit'), undefined);
assert.equal(tool('bash').block, true);
assert.equal(tool('vault_append').block, true);
assert.equal(start(sonnet, 'is there a strong mode').message, undefined);
assert.match(start(muse, 'is there a strong mode').message.content, /--strong/);
delete process.env.SNAWYS_MUSE_MODE;
start({ id: 'meta/Muse-Glimmer-1.5-30B' });
tool('read');
assert.match(hooks.session_stop().additionalContext, /Answer the original request/);
for (const model of [undefined, { id: 'museum' }, { provider: 'other', id: 'glimmer' }]) {
  assert.deepEqual(start(model).systemPrompt, original.systemPrompt);
}
console.log('Profile switches, tool restrictions, recall and learning passed');
