#!/usr/bin/env node
// Offline learning check: does a lesson a session writes come back for the
// question that needed it? For each gap probe (facts only the code holds)
// it writes the probe's lesson line into a scratch copy of the probe's
// vault, as a session answering it would, then asks the same question
// again: is the line in the leads or the notes loaded at start
// (`lessonFound`), and does that context now hold the answer facts. Lessons
// pile up across probes, as in a vault that keeps learning. Two forms:
//   written:  the line as the old nudge asked for it (files and symbols);
//   request:  the same line started with the request's words, as the
//             nudge and the recall-miss check now ask.
// No model runs: it measures the loop, not whether a model complies.
//
//   node bench/learn-check.mjs [mock-gaps.json]

import { readFileSync, mkdtempSync, cpSync, appendFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const benchDir = dirname(fileURLToPath(import.meta.url));
// trigger: the request's words, then when the line applies (`when`), so a
// question asked in other words (`again`) still finds it.
const FORMS = ['written', 'request', 'trigger'];
const args = process.argv.slice(2);
const isChild = args[0] === '--child';
const file = (isChild ? args[2] : args[0]) || 'mock-gaps.json';
const config = JSON.parse(readFileSync(join(benchDir, file), 'utf8'));
// The probe's vault and working folder are copied together (the folder
// holding the vault), since a hub lists its working folder relative to it.
const mockRoot = dirname(resolve(benchDir, config.vault));
const vaultName = relative(mockRoot, resolve(benchDir, config.vault));
const cwdInRoot = relative(mockRoot, resolve(benchDir, config.cwd));

function lessonLine(probe, form) {
  const body = probe.lesson.replace(/^-\s*/, '');
  const request = probe.prompt.replace(/\?$/, '');
  const lines = { written: `- ${body}`, request: `- ${request}: ${body}`, trigger: `- ${request} (${probe.when}): ${body}` };
  return lines[form];
}

if (isChild) {
  const form = args[1];
  const { lessonFound } = await import('../lib/learn.mjs');
  const { recallText } = await import('../lib/recall.mjs');
  const { projectText } = await import('../lib/law.mjs');
  const vault = process.env.SNAWYS_VAULT;
  const cwd = join(dirname(vault), cwdInRoot);
  let found = 0;
  let facts = 0;
  let factsBefore = 0;
  let total = 0;
  let foundAgain = 0;
  let asked = 0;
  let recallChars = 0;
  for (const probe of config.probes) {
    const before = `${projectText(cwd)}\n${recallText(probe.prompt, cwd)}`;
    const line = lessonLine(probe, form);
    appendFileSync(join(vault, probe.note), `\n${line}\n`);
    const isFound = lessonFound(probe.prompt, cwd, [line.replace(/^-\s*/, '')]);
    const after = `${projectText(cwd)}\n${recallText(probe.prompt, cwd)}`;
    const held = probe.facts.filter((fact) => new RegExp(fact, 'im').test(after)).length;
    const hasAgain = typeof probe.again === 'string';
    const isFoundAgain = hasAgain && lessonFound(probe.again, cwd, [line.replace(/^-\s*/, '')]);
    foundAgain += isFoundAgain ? 1 : 0;
    asked += hasAgain ? 1 : 0;
    recallChars += recallText(probe.prompt, cwd).length;
    factsBefore += probe.facts.filter((fact) => new RegExp(fact, 'im').test(before)).length;
    found += isFound ? 1 : 0;
    facts += held;
    total += probe.facts.length;
    console.log(`${form.padEnd(8)} ${probe.id.padEnd(10)} ${isFound ? 'found ' : 'MISSED'} facts ${held}/${probe.facts.length}`);
  }
  console.log(`${form}: lessons found for their own question ${found}/${config.probes.length}, `
    + `answer facts in context ${factsBefore}/${total} before the lesson, ${facts}/${total} after, `
    + `found asked in other words ${foundAgain}/${asked}, recall ${recallChars} chars`);
  process.exit(0);
}

for (const form of FORMS) {
  const scratch = mkdtempSync(join(tmpdir(), 'snawys-learn-'));
  cpSync(mockRoot, scratch, { recursive: true });
  const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--child', form, file], {
    encoding: 'utf8', env: { ...process.env, SNAWYS_VAULT: join(scratch, vaultName) },
  });
  process.stdout.write(run.stdout);
  process.stderr.write(run.stderr);
  rmSync(scratch, { recursive: true, force: true });
}
