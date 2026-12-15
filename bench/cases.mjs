// Build ab.mjs input only from explicitly selected prompts and independent answer keys.
export async function cases(archive, cwd, selections) {
  if (!cwd || !selections.length) throw new Error('Provide a scratch working folder and selected prompts');
  const probes = [];
  for (const { session, entry, facts, question } of selections) {
    const messages = await archive.messages(session, { kinds: ['user'], limit: 10000, silent: true });
    const source = messages.find(m => m.entry === entry);
    if (!source || !entry || !session) throw new Error('Unknown historical prompt');
    const prompt = (question ?? source.text).trim();
    if (!prompt || prompt.startsWith('-')) throw new Error('Provide a standalone question');
    if (!facts?.length || !facts.every(f => typeof f === 'string' && !new RegExp(f, 'im').test(''))) {
      throw new Error('Supply independently verified fact patterns that cannot match empty answers');
    }
    probes.push({ id: `history-${probes.length + 1}`, prompt, facts });
  }
  return { cwd, probes };
}
