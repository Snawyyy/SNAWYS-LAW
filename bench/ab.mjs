// A/B bench: the same question to headless omp sessions with the plugin on
// and with it off, to show what the plugin buys and what it costs.
//
// "with" loads this checkout's omp extension, the skills and MCP servers,
// on a scratch copy of the vault; "without" runs bare (`--no-skills
// --only-mcp none`, SNAWYS_VAULT pointed at nothing). Both skip other
// extensions, rules and context files, so only the plugin differs.
//
//   node bench/ab.mjs [--probes ab-portsapp.json] [--only id] [--reps 2]
//                     [--model anthropic/claude-sonnet-5-5] [--label run] [--max-cost 3]
//
// Per run it records: facts found (every reply before the learn nudge),
// cost and the nudge's share of it, turns, seconds, system prompt and peak
// context size, tokens, characters read, tool calls (vault, code, web,
// other) and notes the session changed. Runs go to
// <tmp>/snawys-ab/<label>/<probe>/<arm>-<rep>/, the summary to stdout.
//
// --base <checkout> compares two versions of the plugin instead: "base"
// loads that checkout's extension, "with" this one's, both on the vault, so
// a change is measured against the code it replaces.
//
// A probe file with "repo" (the project folder the vault knows) makes each
// probe a coding task: every run works in its own clone (of "clone", else
// "repo") at <run>/<repo's parent name>/<repo's name>, and the vault copy
// has every "repo" path rewritten to that clone, so the plugin finds the
// project and nothing touches the real one. After all sessions, "check"
// runs in each clone one at a time; its pass counts as one more fact, and
// facts match the answer plus the clone's diff.

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, createWriteStream, rmSync, readdirSync, existsSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const benchDir = dirname(fileURLToPath(import.meta.url));
const pluginRoot = dirname(benchDir);
const PLAIN_ARMS = ['with', 'without'];
const VERSION_ARMS = ['base', 'with'];
const VAULT_TOOL = 'mcp__snawys_law_vault_';
const CODE_TOOLS = new Set(['read', 'grep', 'glob', 'find', 'lsp', 'ast_grep', 'search', 'bash']);
const WEB_TOOLS = new Set(['web_search', 'fetch']);
const URL_TEXT = /https?:\/\//;
const NUDGE_MARK = 'You read code for this task';
const NOTE_EXT = '.md';
const CHECK_TAIL = 2000;
const CHECK_TIMEOUT_MS = 30 * 60 * 1000;

function options() {
  const args = process.argv.slice(2);
  const value = (name, fallback) => {
    const at = args.indexOf(`--${name}`);
    return at === -1 ? fallback : args[at + 1];
  };
  return {
    probes: value('probes', 'ab-portsapp.json'),
    only: value('only', ''),
    reps: Number(value('reps', '2')),
    model: value('model', 'anthropic/claude-sonnet-5-5'),
    label: value('label', 'run'),
    maxCost: value('max-cost', '3'),
    base: value('base', ''),
    vault: process.env.SNAWYS_VAULT || join(homedir(), 'Vault'),
  };
}

// Sorts one tool call into vault, code, web or other.
function classify(name, input, vault) {
  const text = JSON.stringify(input || {});
  const isVault = name.startsWith(VAULT_TOOL) || text.includes(vault.replace(/\\/g, '/'))
    || text.includes(JSON.stringify(vault).slice(1, -1));
  if (isVault) {
    return 'vault';
  }
  const isWeb = WEB_TOOLS.has(name) || URL_TEXT.test(text);
  if (isWeb) {
    return 'web';
  }
  return CODE_TOOLS.has(name) ? 'code' : 'other';
}

function measure(events, probe, vault) {
  const r = {
    turns: 0, cost: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, peakContext: 0,
    calls: { vault: 0, code: 0, web: 0, other: 0 }, readChars: 0, injectedChars: 0,
    nudgeCost: 0, answer: '', error: null, callLog: [],
  };
  let isAfterNudge = false;
  for (const event of events) {
    const isMessageEnd = event.type === 'message_end';
    if (!isMessageEnd) {
      continue;
    }
    const message = event.message;
    const body = typeof message.content === 'string' ? message.content : JSON.stringify(message.content || '');
    const isInjected = message.role === 'custom' || message.role === 'user';
    if (isInjected) {
      isAfterNudge ||= body.includes(NUDGE_MARK);
      r.injectedChars += message.role === 'custom' ? body.length : 0;
      continue;
    }
    if (message.role === 'toolResult') {
      for (const part of message.content || []) {
        r.readChars += (part.text || '').length;
      }
      continue;
    }
    if (message.role !== 'assistant') {
      continue;
    }
    const usage = message.usage || {};
    const cost = usage.cost?.total || 0;
    r.turns += 1;
    r.cost += cost;
    r.nudgeCost += isAfterNudge ? cost : 0;
    r.input += usage.input || 0;
    r.output += usage.output || 0;
    r.cacheRead += usage.cacheRead || 0;
    r.cacheWrite += usage.cacheWrite || 0;
    r.peakContext = Math.max(r.peakContext, (usage.input || 0) + (usage.cacheRead || 0) + (usage.cacheWrite || 0));
    // A failed API call (rate limit, overload) says nothing about the plugin.
    if (message.stopReason === 'error') {
      r.error = String(message.errorMessage || 'model call failed').slice(0, 200);
    }
    for (const part of message.content || []) {
      if (part.type === 'toolCall') {
        const kind = classify(part.name, part.arguments, vault);
        r.calls[kind] += 1;
        r.callLog.push(`${isAfterNudge ? 'nudged ' : ''}${kind}:${part.name}:${JSON.stringify(part.arguments).slice(0, 200)}`);
      }
      // Every reply before the nudge counts: a last "same as above" must not hide the answer.
      const isAnswer = part.type === 'text' && part.text.trim() !== '' && !isAfterNudge;
      if (isAnswer) {
        r.answer = [r.answer, part.text].filter(Boolean).join('\n');
      }
    }
  }
  r.facts = probe.facts.map((fact) => new RegExp(fact, 'im').test(r.answer));
  r.score = r.facts.filter(Boolean).length / r.facts.length;
  return r;
}

// Points every note's mention of the real project folder at the run's clone.
function rewritePaths(dir, from, to) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    const isNote = entry.isFile() && entry.name.endsWith(NOTE_EXT);
    if (entry.isDirectory() && entry.name !== '.git') {
      rewritePaths(path, from, to);
    } else if (isNote) {
      const text = readFileSync(path, 'utf8');
      const isMentioned = text.includes(from);
      if (isMentioned) {
        writeFileSync(path, text.split(from).join(to));
      }
    }
  }
}

// A copy of the vault committed as it is, so the session's own edits show apart.
function freshVault(dir, source, task) {
  const vault = join(dir, 'vault');
  spawnSync('cp', ['-a', source, vault]);
  if (task) {
    rewritePaths(vault, task.repo, task.workdir);
  }
  spawnSync('git', ['-C', vault, 'add', '-A']);
  spawnSync('git', ['-C', vault, '-c', 'user.name=ab', '-c', 'user.email=ab@local',
    'commit', '-q', '--no-verify', '-m', 'ab start']);
  return vault;
}

function changedNotes(vault) {
  const status = spawnSync('git', ['-C', vault, 'status', '--porcelain'], { encoding: 'utf8' }).stdout || '';
  return status.split('\n').filter(Boolean);
}

// One clone of the task's repo, shared by every run's clone.
function sourceClone(file, outDir) {
  const source = join(outDir, 'source');
  const isCloned = existsSync(join(source, '.git'));
  if (!isCloned) {
    const cloned = spawnSync('git', ['clone', '-q', file.clone || file.repo, source], { stdio: 'inherit' });
    if (cloned.status !== 0) {
      throw new Error(`cannot clone ${file.clone || file.repo}`);
    }
  }
  return source;
}

function taskClone(source, repo, dir) {
  const workdir = join(dir, basename(dirname(repo)), basename(repo));
  spawnSync('git', ['clone', '-q', '--local', source, workdir]);
  const start = spawnSync('git', ['-C', workdir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  return { repo, workdir, start };
}

// The run's change against where it started: commits, edits and new files.
function taskDiff(task) {
  spawnSync('git', ['-C', task.workdir, 'add', '-A', '-N']);
  return spawnSync('git', ['-C', task.workdir, 'diff', task.start], { encoding: 'utf8', maxBuffer: 64 << 20 }).stdout || '';
}

function scoreTask(result, probe, check) {
  const diff = taskDiff(result.task);
  const ran = spawnSync('bash', ['-c', check], {
    cwd: result.task.workdir, encoding: 'utf8', timeout: CHECK_TIMEOUT_MS, maxBuffer: 64 << 20,
  });
  const output = `${ran.stdout || ''}${ran.stderr || ''}`;
  const isPassed = ran.status === 0;
  const text = `${result.answer}\n${diff}`;
  const facts = [...probe.facts.map((fact) => new RegExp(fact, 'im').test(text)), isPassed];
  const changed = diff.split('\n').filter((line) => /^[+-](?![+-])/.test(line)).length;
  const files = [...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((match) => match[1]);
  return {
    ...result, facts, score: facts.filter(Boolean).length / facts.length,
    check: { passed: isPassed, exit: ran.status, tail: output.slice(-CHECK_TAIL) }, changed, files,
  };
}

function runOnce(config, cwd, probe, arm, rep, outDir, task) {
  const dir = join(outDir, probe.id, `${arm}-${rep}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const isWith = arm !== 'without';
  const plugin = arm === 'base' ? resolve(config.base) : pluginRoot;
  const clone = task ? taskClone(task.source, task.repo, dir) : null;
  const workdir = clone ? clone.workdir : cwd;
  const vault = isWith ? freshVault(dir, config.vault, clone) : join(dir, 'no-vault');
  const args = [
    '-p', '--mode', 'json', '--model', config.model, '--thinking', 'medium', '--no-session', '--no-title',
    '--no-extensions', '--no-rules', '--no-context-files', '--approval-mode', 'yolo',
    '-e', join(benchDir, 'dump-prompt.mjs'), '--max-cost', config.maxCost, '--max-time', '12m',
    ...(isWith ? ['-e', join(plugin, 'omp', 'snawys-law.mjs')] : ['--no-skills', '--only-mcp', 'none']),
    probe.prompt,
  ];
  const env = { ...process.env, SNAWYS_VAULT: vault, SNAWYS_BENCH_DUMP: join(dir, 'prompt.txt') };
  const started = Date.now();
  return new Promise((done) => {
    const child = spawn('omp', args, { cwd: workdir, env, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.pipe(createWriteStream(join(dir, 'events.jsonl')));
    child.stderr.pipe(createWriteStream(join(dir, 'stderr.txt')));
    child.on('close', (code) => {
      const events = readFileSync(join(dir, 'events.jsonl'), 'utf8').split('\n').filter(Boolean)
        .flatMap((line) => {
          try {
            return [JSON.parse(line)];
          } catch {
            return [];
          }
        });
      let promptChars = 0;
      try {
        promptChars = readFileSync(join(dir, 'prompt.txt'), 'utf8').length;
      } catch {
        promptChars = 0;
      }
      const result = {
        probe: probe.id, arm, rep, exit: code, seconds: Math.round((Date.now() - started) / 1000), promptChars,
        notes: isWith ? changedNotes(vault) : [], ...measure(events, probe, vault), task: clone,
      };
      writeFileSync(join(dir, 'result.json'), JSON.stringify(result, null, 2));
      process.stderr.write(`${probe.id} ${arm}#${rep} exit ${code} score ${result.score.toFixed(2)} $${result.cost.toFixed(3)} ${result.seconds}s\n`);
      done(result);
    });
  });
}

async function main() {
  const config = options();
  const file = JSON.parse(readFileSync(resolve(benchDir, config.probes), 'utf8'));
  const wanted = config.only.split(',').filter(Boolean);
  const probes = file.probes.filter((probe) => wanted.length === 0 || wanted.includes(probe.id));
  const outDir = join(tmpdir(), 'snawys-ab', config.label);
  const arms = config.base ? VERSION_ARMS : PLAIN_ARMS;
  const task = file.repo ? { repo: file.repo, source: sourceClone(file, outDir) } : null;
  const jobs = probes.flatMap((probe) => Array.from({ length: config.reps }, (_, rep) => rep)
    .flatMap((rep) => arms.map((arm) => runOnce(config, probe.cwd || file.cwd, probe, arm, rep, outDir, task))));
  let results = await Promise.all(jobs);
  if (task) {
    // One at a time: the checks may share a build folder and its lock.
    results = results.map((result) => {
      const probe = probes.find((p) => p.id === result.probe);
      const scored = scoreTask(result, probe, probe.check || file.check);
      process.stderr.write(`${result.probe} ${result.arm}#${result.rep} check ${scored.check.passed ? 'passed' : 'failed'}\n`);
      return scored;
    });
  }
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
  console.table(results.map((r) => ({
    probe: r.probe, arm: r.arm, rep: r.rep, error: r.error ? 'yes' : '', score: r.score.toFixed(2),
    cost: r.cost.toFixed(3), nudgeCost: r.nudgeCost.toFixed(3), turns: r.turns, sec: r.seconds,
    sysPromptK: (r.promptChars / 1000).toFixed(1), peakCtxK: (r.peakContext / 1000).toFixed(1),
    inK: ((r.input + r.cacheRead + r.cacheWrite) / 1000).toFixed(0), outK: (r.output / 1000).toFixed(1),
    readK: (r.readChars / 1000).toFixed(1), vault: r.calls.vault, code: r.calls.code, web: r.calls.web,
    notes: r.notes.length, ...(r.check ? { check: r.check.passed ? 'pass' : 'fail', changed: r.changed } : {}),
  })));
  console.log(`runs: ${outDir}`);
}

main();
