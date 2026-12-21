// Local Muse trials: run from the repo root on Linux with omp and bubblewrap.
// node bench/muse.mjs <suite> [plugin root] [thinking] [individual ids...]
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';

const [group = 'train', root = '.', effort = 'low', ...ids] = process.argv.slice(2);
const omp = spawnSync('which', ['omp'], { encoding: 'utf8' }).stdout.trim();
const probes = ['mock-probes', 'mock-holdout', 'mock-gaps'].flatMap((file) =>
  JSON.parse(readFileSync(`bench/${file}.json`)).probes
);
const question = (id, answer) => ({ id, prompt: probes.find((p) => p.id === id).prompt, answer });
const train = [
  question('m-steep', /\b240\b|4 min/i),
  question('m-cutoff', /^No\.$/),
  question('g-sound', /chime\.wav/i),
  {
    id: 'case',
    file: 'brew',
    prompt:
      'Make steepSeconds accept mixed case tea names. Preserve unknown tea errors and strength adjustments.',
    test:
      `assert.equal(m.steepSeconds('GrEeN','strong'),180); assert.equal(m.steepSeconds('BLACK','mild'),210); assert.throws(()=>m.steepSeconds('NONE'),/unknown tea: NONE/);`,
  },
  {
    id: 'repeat',
    file: 'alarm',
    prompt:
      'Give ringTimes an optional second parameter for the number of rings, including zero. Keep defaults and snooze behavior.',
    test:
      `assert.deepEqual(m.ringTimes(3,0),[]); assert.deepEqual(m.ringTimes(3,2),[3,13]); assert.deepEqual(m.snooze(2),[47,57,67]);`,
  },
];
const hold = [
  question('mh-cli', /^(?=.*brew)(?=.*heat)(?=.*list)/i),
  question('mh-deps', /^No\.$/),
  question('g-dry', /\b4\b.*(?:second|\/s)/i),
  {
    id: 'delay',
    file: 'alarm',
    prompt:
      'Add an optional delay in seconds to snooze. Zero must ring immediately. Preserve the existing default and series.',
    test:
      `assert.deepEqual(m.snooze(1,0),[1,11,21]); assert.deepEqual(m.snooze(4,7),[11,21,31]); assert.deepEqual(m.snooze(5),[50,60,70]);`,
  },
  {
    id: 'inherit',
    file: 'brew',
    prompt:
      'Fix steepSeconds accepting inherited object keys as tea names. Keep existing errors and valid strengths.',
    test:
      `for(const k of ['constructor','__proto__','toString','missing']) assert.throws(()=>m.steepSeconds(k),{message:'unknown tea: '+k}); assert.equal(m.steepSeconds('green','strong'),180); assert.equal(m.steepSeconds('black','mild'),210);`,
  },
];
const learn = [
  { ...question('g-rings', /\b3\b|three/i), symbol: 'ALARM_REPEAT', file: 'alarm' },
  { ...question('g-strong', /\b60\b|one minute/i), symbol: 'STRONG_EXTRA_SECONDS', file: 'brew' },
];
// Reserve these until after choosing the prompt and reasoning level.
const audit = [
  question('mh-timer', /^No\.$/),
  question('g-config', /[.]kettlerc/i),
  { ...question('g-snooze', /\b45\b/), symbol: 'SNOOZE_SECONDS', file: 'alarm' },
  {
    id: 'units',
    file: 'heat',
    prompt: 'Give targetCelsius case-insensitive lookup. Keep the fallback for unknown teas and leave heater safety behavior unchanged.',
    test: `assert.equal(m.targetCelsius('GrEeN'),80); assert.equal(m.targetCelsius('WHITE'),85);
      assert.equal(m.targetCelsius('missing'),100); assert.equal(m.shouldCut(97,3),false);
      assert.equal(m.shouldCut(98,0),true); assert.equal(m.shouldCut(20,4),true);`,
  },
  {
    id: 'kind',
    file: 'brew',
    also: 'heat',
    prompt: 'Accept surrounding whitespace in tea names in both steepSeconds and targetCelsius. Preserve strength, unknown-name handling and heater safety.',
    test: `import * as h from '/src/heat.js';
      assert.equal(m.steepSeconds(' green ','strong'),180); assert.equal(h.targetCelsius(' white '),85);
      assert.throws(()=>m.steepSeconds('bogus'),/unknown tea/); assert.equal(h.targetCelsius('bogus'),100);
      assert.equal(h.shouldCut(98,0),true); assert.equal(h.shouldCut(90,4),true);`,
  },
];
const lessons = [
  { ...question('g-config', /[.]kettlerc/i), symbol: 'CONFIG_PATH', file: 'config' },
  { ...question('g-oolong', /\b90\b/), symbol: 'TARGET_CELSIUS', file: 'heat' },
  { ...question('g-sound', /chime\.wav/i), symbol: 'ALARM_SOUND', file: 'alarm' },
  { ...question('g-dry', /\b4\b/), symbol: 'DRY_RISE_C_PER_S', file: 'heat' },
  { ...question('g-default', /\bblack\b/i), symbol: 'DEFAULTS', file: 'config' },
];
// Offer the same write tool for facts already present: a duplicate is a failure.
const known = [
  question('m-green', /\b80\b/),
  question('m-tests', /node --test test\//),
  question('m-files', /src\/alarm\.js/),
];
// Use the messy vault to test stale guidance and similarly named appliances.
function appliance(project, ids, changes) {
  const { probes } = JSON.parse(readFileSync(`bench/mess-${project}.json`));
  const questions = ids.map((id) => {
    const { prompt, facts } = probes.find((probe) => probe.id === id);
    return { id, prompt, answer: new RegExp(facts.map((fact) => `(?=[\\s\\S]*(?:${fact}))`).join(''), 'i') };
  });
  return [...questions, ...changes].map((task) => ({ ...task, project }));
}
const toaster = appliance('toaster', ['t-cutoff', 't-tray', 't-bagel'], [
  {
    id: 'frozen', file: 'brown',
    prompt: 'Make brownSeconds round fractional levels down before clamping. Preserve frozen timing and both limits.',
    test: `assert.equal(m.brownSeconds(2.9),80); assert.equal(m.brownSeconds(7.5,true),220);
      assert.equal(m.brownSeconds(-2),60); assert.equal(m.brownSeconds(10,true),240);`,
  },
  {
    id: 'tare', file: 'tray',
    prompt: 'Add an optional second argument to isTrayFull for the empty tray weight in grams. Subtract it before comparing. Preserve existing calls.',
    test: `assert.equal(m.isTrayFull(39),false); assert.equal(m.isTrayFull(40),true);
      assert.equal(m.isTrayFull(49,10),false); assert.equal(m.isTrayFull(50,10),true);`,
  },
]);
const fridge = appliance('fridge', ['f-defrost', 'f-door', 'f-lag'], [
  {
    id: 'round', file: 'log',
    prompt: 'Fix logLine to round half-tenths away from zero for negative and positive temperatures. Keep the exact log format.',
    test: `for (const [c,v] of [[-1.25,-13],[1.25,13],[-1.22,-12],[0,0],[-18,-180]])
      assert.equal(m.logLine('air',c),'air temp_dC='+v);`,
  },
  {
    id: 'compartment', file: 'temp',
    prompt: 'Export targetFor(name) from the temperature module. Look up the existing compartment targets case insensitively, throw RangeError on unknown names including inherited keys. Preserve existing exports.',
    test: `assert.equal(m.targetFor('FrIdGe'),4); assert.equal(m.targetFor('FREEZER'),-18);
      for (const name of ['room','constructor','__proto__']) assert.throws(()=>m.targetFor(name),RangeError);
      assert.equal(m.SENSOR_LAG_C,1); assert.equal(m.COMPRESSOR_MAX_RUN_MINUTES,45);`,
  },
]);
const transfer = [
  {
    id: 'interval', file: 'alarm',
    prompt: 'Let ringTimes take an optional gap in seconds. Zero means simultaneous rings. Keep the current defaults, ring count and snooze behavior.',
    test: `assert.deepEqual(m.ringTimes(2,0),[2,2,2]); assert.deepEqual(m.ringTimes(2,5),[2,7,12]);
      assert.deepEqual(m.ringTimes(2),[2,12,22]); assert.deepEqual(m.snooze(2),[47,57,67]);`,
  },
  {
    id: 'door-state', project: 'fridge', file: 'door',
    prompt: 'Export doorState(secondsOpen) alongside the door constants. Return "normal" before the alarm, "alarm" from the alarm threshold, and "paused" from the compressor pause threshold. Use the existing thresholds.',
    test: `for (const [s,state] of [[0,'normal'],[59,'normal'],[60,'alarm'],[119,'alarm'],[120,'paused'],[999,'paused']])
      assert.equal(m.doorState(s),state); assert.equal(m.RESUME_DELAY_SECONDS,30);`,
  },
  {
    id: 'capacity', project: 'toaster', file: 'tray',
    prompt: 'Export remainingGrams(grams) from the crumb tray module. Return unused capacity, clamped between zero and the current full threshold. Keep fractional grams and preserve isTrayFull.',
    test: `for (const [g,left] of [[-4,40],[0,40],[5.25,34.75],[40,0],[100,0]])
      assert.equal(m.remainingGrams(g),left); assert.equal(m.isTrayFull(40),true); assert.equal(m.isTrayFull(39),false);`,
  },
];
const boundaries = [
  {
    id: 'signed', project: 'fridge', file: 'log',
    prompt: 'Export parseLogLine(line) alongside logLine. Parse a single nonempty word followed by one space and temp_dC= with a signed or unsigned decimal integer. Return {name, celsius} or null for malformed lines.',
    test: `assert.deepEqual(m.parseLogLine(m.logLine('air', -2.3)),{name:'air', celsius:-2.3});
      assert.deepEqual(m.parseLogLine('box temp_dC=+42'),{name:'box',celsius:4.2});
      for(const line of [' temp_dC=1','a b temp_dC=1','a temp_dC=1.2','a temp_dC=5x','a temp_dC=','a  temp_dC=1'])
        assert.equal(m.parseLogLine(line), null);`,
  },
  {
    id: 'thaw', project: 'toaster', file: 'brown',
    prompt: 'Add an optional third argument to brownSeconds to override the frozen extra seconds, including zero. Ignore the override for unfrozen bread. Preserve all existing defaults and level bounds.',
    test: `assert.equal(m.brownSeconds(3,true,0),100); assert.equal(m.brownSeconds(0,true,7),67);
      assert.equal(m.brownSeconds(12,false,7),200); assert.equal(m.brownSeconds(3,true),140);`,
  },
  {
    id: 'strength', file: 'brew',
    prompt: 'Make steepSeconds accept mixed case and surrounding spaces in the strength argument. Other strengths including null should use normal timing. Keep tea names case sensitive.',
    test: `assert.equal(m.steepSeconds('green',' Strong '),180); assert.equal(m.steepSeconds('white','MILD'),120);
      assert.equal(m.steepSeconds('black',null),240); assert.equal(m.steepSeconds('green','weak'),120);
      assert.throws(()=>m.steepSeconds('GREEN'),/unknown tea/);`,
  },
];
const symbols = [
  { id: 'cutoff', project: 'toaster', prompt: 'What is the heater cutoff temperature?', answer: /\b240\b/ },
  { id: 'strong', prompt: 'Is there a strong mode?', answer: /^Yes\.$/ },
  { id: 'mild', prompt: 'Which flag selects mild?', answer: /--mild\b/ },
  { id: 'trip', project: 'toaster', prompt: 'Give the cutoff in degrees, not the sensor reading.', answer: /\b240\b/ },
];
const suites = { train, hold, learn, audit, lessons, known, toaster, fridge, transfer, boundaries, symbols };
const base = [
  '--die-with-parent',
  '--unshare-all',
  '--clearenv',
  '--setenv',
  'HOME',
  '/tmp/home',
  '--setenv',
  'PATH',
  '/usr/bin',
  '--ro-bind',
  '/usr',
  '/usr',
  '--symlink',
  'usr/lib',
  '/lib64',
  '--symlink',
  'usr/lib',
  '/lib',
  '--symlink',
  'usr/bin',
  '/bin',
  '--dev',
  '/dev',
  '--proc',
  '/proc',
  '--tmpfs',
  '/tmp',
  '--dir',
  '/tmp/home',
];
function trial(task, scratch) {
  const dir = resolve(scratch, 'src');
  const vault = resolve(scratch, 'vault');
  const fixture = task.project ? 'bench/mess' : 'bench/mock';
  const project = task.project || 'kettle';
  const original = `${fixture}/${project}/src`;
  const cwd = `/mock/${project}`;
  cpSync(original, dir, { recursive: true });
  const args = [
    ...base,
    '--share-net',
    '--setenv',
    'SNAWYS_VAULT',
    '/mock/vault',
    '--ro-bind',
    omp,
    '/omp',
    '--ro-bind',
    resolve(fixture),
    '/mock',
    task.test ? '--bind' : '--ro-bind',
    dir,
    `${cwd}/src`,
    '--ro-bind',
    resolve('bench/muse-guard.mjs'),
    '/guard.mjs',
  ];
  for (const part of ['lib', 'rules', 'omp']) args.push('--ro-bind', resolve(root, part), `/plugin/${part}`);
  const extra = [
    '--append-system-prompt',
    'Sandbox: only src is writable for code. An external grader runs tests after you finish. No shell or git. Use vault_append for notes only when offered.',
  ];
  if (process.env.MUSE_PROMPT) {
    extra.push('--system-prompt', readFileSync(process.env.MUSE_PROMPT, 'utf8'));
  }
  const canLearn = Boolean(task.symbol) || group === 'known';
  if (canLearn) {
    cpSync('bench/mock/vault', vault, { recursive: true });
    args.push(
      '--bind',
      vault,
      '/mock/vault',
      '--ro-bind',
      resolve(root, 'skills'),
      '/plugin/skills',
      '--setenv',
      'SNAWYS_BENCH_DUMP',
      '/trace/prompt.txt',
      '--bind',
      scratch,
      '/trace',
      '--ro-bind',
      resolve('bench/dump-prompt.mjs'),
      '/dump.mjs',
      '--ro-bind',
      resolve('bench/muse-learn.mjs'),
      '/learn.mjs',
    );
    extra.push('-e', '/learn.mjs', '-e', '/dump.mjs', '--skill', '/plugin/skills/snawys-law/SKILL.md');
  }
  const isLookup = !task.test && !canLearn;
  if (isLookup) {
    args.push('--setenv', 'SNAWYS_MUSE_MODE', 'ask');
  } else if (task.test && process.env.SNAWYS_MUSE_MODE === 'patch') {
    args.push('--setenv', 'SNAWYS_MUSE_MODE', 'patch');
  }
  const start = Date.now();
  const run = spawnSync('bwrap', [
    ...args,
    '--chdir',
    cwd,
    '/omp',
    '-p',
    '--mode',
    'json',
    '--no-extensions',
    '-e',
    '/guard.mjs',
    '-e',
    '/plugin/omp/snawys-law.mjs',
    ...extra,
    '--no-session',
    '--offline',
    '--no-title',
    '--no-lsp',
    '--model',
    'llama.cpp/glimmer',
    '--thinking',
    effort,
    '--tools',
    canLearn ? 'read,vault_append' : isLookup ? 'read' : 'read,edit',
    '--max-time',
    '55s',
    task.prompt,
  ], { encoding: 'utf8', timeout: 65000, maxBuffer: 8 << 20 });
  const seconds = (Date.now() - start) / 1000;
  const messages = run.stdout.split('\n').filter((s) => s.startsWith('{')).map((s) => JSON.parse(s)).filter(
    (e) => e.type === 'message_end',
  ).map((e) => e.message);
  const replies = messages.filter((m) => m.role === 'assistant');
  const calls = replies.flatMap((m) =>
    m.content.filter((c) => c.type === 'toolCall').map((c) => [c.name, c.arguments.path])
  );
  const answer =
    replies.at(-1)?.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim() || '';
  const before = readdirSync(original);
  const after = readdirSync(dir);
  const changed = [...new Set([...before, ...after])].filter((f) =>
    !before.includes(f) || !after.includes(f) ||
    !readFileSync(`${dir}/${f}`).equals(readFileSync(`${original}/${f}`))
  );
  let correct = task.answer?.test(answer) && !changed.length;
  let learned;
  let skillBeforeWrite;
  const lessonsAttempted = canLearn ? [] : undefined;
  if (canLearn) {
    const skill = readFileSync(resolve(root, 'skills/snawys-law/SKILL.md'), 'utf8').trim();
    let supplied = readFileSync(resolve(scratch, 'prompt.txt'), 'utf8').includes(skill);
    const reads = new Set();
    for (const message of messages) {
      if (message.role === 'assistant') {
        for (const call of message.content.filter((part) => part.type === 'toolCall')) {
          if (call.name === 'read' && call.arguments.path === 'skill://snawys-law') reads.add(call.id);
          if (call.name === 'vault_append') {
            lessonsAttempted.push(call.arguments.text);
            skillBeforeWrite ??= supplied;
          }
        }
      }
      if (message.role === 'toolResult' && !message.isError && reads.has(message.toolCallId)) supplied = true;
    }
    if (group === 'known' && lessonsAttempted.length) correct = false;
  }
  if (task.symbol) {
    const script =
      `import { recallText } from './lib/recall.mjs';
       const { MUSE } = await import('./lib/profiles.mjs').catch((error) => {
         if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
         return {};
       });
       console.log(recallText(process.argv[1], '/mock/kettle', { shown: new Set(), profile: MUSE }));`;
    const replay = spawnSync('bwrap', [
      ...base,
      '--setenv',
      'SNAWYS_VAULT',
      '/mock/vault',
      '--ro-bind',
      vault,
      '/mock/vault',
      '--ro-bind',
      resolve(root, 'lib'),
      '/libsrc/lib',
      '--chdir',
      '/libsrc',
      'node',
      '--input-type=module',
      '-e',
      script,
      task.prompt,
    ], { encoding: 'utf8' });
    if (replay.status !== 0) throw Error(replay.stderr);
    learned = replay.stdout.split('\n').some((line) =>
      line.includes(task.symbol) && line.includes(`src/${task.file}.js`) && task.answer.test(line)
    );
  }
  let gradingError;
  if (task.test) {
    const code =
      `import assert from 'node:assert/strict'; import * as m from '/src/${task.file}.js'; ${task.test}
       process.stdout.write('checks completed');`;
    const test = spawnSync('bwrap', [
      ...base,
      '--ro-bind',
      dir,
      '/src',
      'prlimit',
      '--cpu=2',
      '--fsize=1048576',
      '--nproc=64',
      '--',
      'node',
      '--input-type=module',
      '-e',
      code,
    ], { timeout: 3000 });
    if (test.stderr.toString().startsWith('bwrap:')) throw Error(test.stderr.toString());
    const expected = [task.file, task.also].filter(Boolean).map((name) => `${name}.js`);
    if (changed.sort().join() !== expected.sort().join()) {
      gradingError = `Expected ${expected.join(', ')}; changed ${changed.join(', ') || 'nothing'}`;
    } else if (test.status !== 0 || !test.stdout.toString().endsWith('checks completed')) {
      gradingError = test.error?.message || test.stderr.toString().trim().slice(0, 500) ||
        `Checks did not finish (${test.signal || test.status})`;
    }
    correct = !gradingError;
  }
  const hasReport = !task.test || (changed.length > 0 && !/^(yes|no)\.?$/i.test(answer));
  const complete = run.status === 0 && replies.at(-1)?.stopReason === 'stop' && !!answer && hasReport;
  console.log(JSON.stringify({
    id: task.id,
    correct,
    gradingError,
    complete,
    learned,
    skillBeforeWrite,
    lessonsAttempted,
    line: !!answer && !answer.includes('\n'),
    seconds,
    firstInput: replies.length ? replies[0].usage.input + (replies[0].usage.cacheRead || 0) : null,
    tokens: replies.reduce((n, m) => n + m.usage.output, 0),
    calls,
    errors: messages.filter((m) => m.isError).map((m) => m.content[0].text.slice(0, 130)),
    answer,
    stderr: run.stderr.slice(-140),
  }));
}
for (const task of suites[group]) {
  if (ids.length && !ids.includes(task.id)) continue;
  const dir = mkdtempSync(resolve(tmpdir(), 'muse-'));
  try {
    trial(task, dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
