// Give a sandboxed session one vault operation, never a shell or the user's vault.
import { appendToNote, resolveNote, toVaultRelative } from '/plugin/lib/vault.mjs';

export default function learn(pi) {
  pi.registerTool({
    name: 'vault_append',
    label: 'Append lesson',
    description: 'Append one lesson to an existing vault note. Use a vault-relative note path.',
    parameters: {
      type: 'object',
      properties: { note: { type: 'string' }, text: { type: 'string' } },
      required: ['note', 'text'],
    },
    async execute(_id, { note, text }) {
      const path = resolveNote(note);
      appendToNote(path, text);
      return { content: [{ type: 'text', text: `Appended to ${toVaultRelative(path)}` }], details: {} };
    },
  });
}
