// Compare ab.mjs results by trial. Never credit a failed or incomplete run as savings.
import { readFileSync } from 'node:fs';

const runs = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const baseline = runs.some(r => r.arm === 'base') ? 'base' : 'without';
const pairs = new Map();
for (const run of runs) {
  const key = JSON.stringify([run.probe, run.rep]);
  const pair = pairs.get(key) ?? new Map();
  if (pair.has(run.arm) || ![baseline, 'with'].includes(run.arm)) throw new Error(`Ambiguous trial ${key}`);
  pair.set(run.arm, run);
  pairs.set(key, pair);
}

function valid(run) {
  return run?.exit === 0 && !run.error && run.facts?.length && run.facts.every(f => typeof f === 'boolean')
    && [run.cost, run.input, run.output, run.cacheRead, run.cacheWrite].every(Number.isFinite);
}

function tokens(run) {
  return run.input + run.output + run.cacheRead + run.cacheWrite;
}

const report = { baseline, pairs: 0, excluded: [], lost: [], beforeHits: 0, afterHits: 0, facts: 0,
  beforeCost: 0, afterCost: 0, beforeTokens: 0, afterTokens: 0 };
for (const [key, pair] of pairs) {
  const before = pair.get(baseline);
  const after = pair.get('with');
  if (!valid(before) || !valid(after) || before.facts.length !== after.facts.length) {
    report.excluded.push(JSON.parse(key));
    continue;
  }
  report.pairs++;
  report.beforeCost += before.cost;
  report.afterCost += after.cost;
  report.beforeTokens += tokens(before);
  report.afterTokens += tokens(after);
  report.facts += before.facts.length;
  before.facts.forEach((hit, index) => {
    report.beforeHits += Number(hit);
    report.afterHits += Number(after.facts[index]);
    if (hit && !after.facts[index]) report.lost.push({ probe: before.probe, rep: before.rep, index });
  });
}
report.saved = report.beforeCost - report.afterCost;
report.tokensSaved = report.beforeTokens - report.afterTokens;
console.log(JSON.stringify(report, null, 2));
if (!report.pairs || report.excluded.length || report.lost.length) process.exitCode = 1;
