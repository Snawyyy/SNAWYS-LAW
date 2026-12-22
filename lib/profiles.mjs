// Select a law profile from the active model, never from the requested tool mode.
export const STANDARD = Object.freeze({ vaultRules: 'vault.md', minReads: 2 });
export const MUSE = Object.freeze({ vaultRules: 'muse-vault.md', minReads: 1 });

export function profileFor(model) {
  const id = model?.id?.toLowerCase() || '';
  const localAlias = model?.provider === 'llama.cpp' && id === 'glimmer';
  const muse = /^(?:[^/]+\/)?muse(?:[-_ ]glimmer(?:[-_. :].*)?)?$/.test(id);
  return localAlias || muse ? MUSE : STANDARD;
}
