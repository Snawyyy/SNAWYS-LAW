#!/usr/bin/env node
// Builds bench/mess: a big, messy mock vault for four appliance projects
// (kettle, toaster, fridge, oven) that share words like sensor, cutoff,
// alarm and timer. It holds stale notes that a newer note or the code
// overrules, facts that need two notes, and months of filler updates, so
// recall has to pick the right project and the newest note. The output is
// the same on every run (a fixed seed), so the bench can be repeated.
// Run: node bench/mess-build.mjs
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), 'mess');
let seed = 20261218;
function random() {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
}
const pick = (items) => items[Math.floor(random() * items.length)];

const files = new Map();
const put = (path, text) => files.set(path, `${text.trim()}\n`);

// Each project: its code, the facts in its wiki, and the stale notes.
const projects = [
  {
    name: 'Kettle', prefix: 'KT', folder: 'kettle',
    about: 'a command line timer for tea: water temperature, steep time and the ready alarm.',
    code: {
      'src/heat.js': `// Water temperature per tea and the heater cutoff.
export const TARGET_CELSIUS = { green: 80, white: 85, oolong: 90, black: 100, herbal: 100 };
// The kettle sensor reads 7 C below the water.
export const SENSOR_LAG_C = 7;
export const OVERHEAT_C = 98;
export function shouldCut(readingC) {
  return readingC + SENSOR_LAG_C >= OVERHEAT_C + SENSOR_LAG_C;
}`,
      'src/brew.js': `export const STEEP_SECONDS = { green: 120, black: 240, oolong: 180, herbal: 300, white: 150 };
export function steepSeconds(kind) {
  return STEEP_SECONDS[kind];
}`,
      'src/alarm.js': `export const ALARM_REPEAT = 3;
export const ALARM_GAP_SECONDS = 10;`,
    },
    features: {
      Heating: ['How hot the water gets and when the heater stops. `src/heat.js`.',
        '- Green tea 80 C, black and herbal to boiling.',
        '- `OVERHEAT_C` is 98 C; the sensor lags the water by 7 C (`SENSOR_LAG_C`). Why: [[kt-overheat-trip]].'],
      Brewing: ['Steep times. `src/brew.js`.', '- green 120 s, white 150 s, oolong 180 s, black 240 s, herbal 300 s.'],
      Alarm: ['The ready alarm. `src/alarm.js`.', '- Rings 3 times, 10 s apart.'],
    },
    memory: {
      'kt-overheat-trip': ['heater tripped the breaker at 105 C because the sensor lags 7 C; cutoff lowered to 98 C', '2026-11-30',
        ['- Root cause: the sensor reads about 7 C below the water, so a 105 C cutoff let the water pass 110 C.',
          '- Fix: `OVERHEAT_C` 105 to 98 in `src/heat.js`.']],
    },
    rules: ['- Tests: `node --test test/`.', '- Releases: tag `kt-v<version>` (see [[release-tags]]).'],
    roadmap: ['## Known issues', '- Fahrenheit is read from the config but never shown.', '', '## Planned', '- A `kettle timer` command.'],
    updates: { '2026-11-30': ['- 0.3.0: heater cutoff lowered to 98 C. [[kt-overheat-trip]]'] },
    words: ['heater', 'steep', 'tea', 'alarm', 'sensor', 'cutoff', 'boil'],
    fns: ['shouldCut', 'steepSeconds', 'targetCelsius', 'ringTimes'],
  },
  {
    name: 'Toaster', prefix: 'TS', folder: 'toaster',
    about: 'firmware for a two-slot toaster: browning levels, bagel mode, the crumb tray and the heater cutoff.',
    code: {
      'src/brown.js': `// Browning time per level. The 1200 W element allows levels up to 8.
export const MAX_LEVEL = 8;
export const BASE_SECONDS = 40;
export const SECONDS_PER_LEVEL = 20;
// Frozen bread toasts this much longer.
export const FROZEN_EXTRA_SECONDS = 40;
export function brownSeconds(level, frozen = false) {
  const capped = Math.min(Math.max(level, 1), MAX_LEVEL);
  return BASE_SECONDS + capped * SECONDS_PER_LEVEL + (frozen ? FROZEN_EXTRA_SECONDS : 0);
}`,
      'src/heat.js': `// The thermistor reads 3 C below the element; the reading is corrected first.
export const THERMISTOR_LAG_C = 3;
export const CUTOFF_C = 240;
export function shouldCut(readingC) {
  return readingC + THERMISTOR_LAG_C >= CUTOFF_C;
}`,
      'src/bagel.js': `// Bagel mode heats only the inner elements, for the cut side, and runs longer.
export const BAGEL_EXTRA_SECONDS = 30;
export const BAGEL_ELEMENTS = ['inner'];`,
      'src/tray.js': `// The crumb tray alarm sounds when the tray holds this many grams.
export const TRAY_FULL_GRAMS = 40;
export function isTrayFull(grams) {
  return grams >= TRAY_FULL_GRAMS;
}`,
    },
    features: {
      Browning: ['Browning levels and times. `src/brown.js`.',
        '- Time is 40 s plus 20 s per level.',
        '- The top level is set by `MAX_LEVEL`; see [[ts-element-upgrade]].',
        '- Frozen bread adds 40 s (`FROZEN_EXTRA_SECONDS`).'],
      Bagel: ['Bagel mode. `src/bagel.js`.', '- Heats only the inner elements, so only the cut side browns.',
        '- Runs 30 s longer than the same level of plain toast.'],
      Tray: ['The crumb tray. `src/tray.js`.', '- A load cell weighs the tray; the alarm sounds at `TRAY_FULL_GRAMS`.'],
      Heating: ['Element heat and the cutoff. `src/heat.js`.',
        '- The thermistor reads 3 C low (`THERMISTOR_LAG_C`); the code adds it back before the cutoff check.',
        '- `CUTOFF_C` is 240 C. Why not higher: [[ts-crumb-fire]].'],
    },
    memory: {
      'ts-max-level-6': ['browning capped at level 6 because the 900 W element overheats at level 7', '2026-10-02',
        ['- Level 7 ran the 900 W element past its rating for more than a minute.',
          '- Fix: `MAX_LEVEL` 9 to 6 in `src/brown.js`.']],
      'ts-element-upgrade': ['new 1200 W element from 2026-11-28; browning cap raised from 6 to 8', '2026-11-28',
        ['- The 1200 W element has margin at levels 7 and 8, so `MAX_LEVEL` went from 6 to 8.',
          '- Supersedes [[ts-max-level-6]], which was about the old 900 W element.']],
      'ts-crumb-fire': ['crumbs in the tray smoked at the old 260 C cutoff; cutoff lowered to 240 C', '2026-10-15',
        ['- Crumbs start to smoke near 250 C, and the old 260 C cutoff let the tray reach that.',
          '- Fix: `CUTOFF_C` 260 to 240. Do not raise it again.']],
      'ts-tray-threshold': ['crumb tray alarm lowered from 60 g to 40 g after users missed it', '2026-12-05',
        ['- At 60 g the tray overflowed into the base before the alarm sounded.', '- `TRAY_FULL_GRAMS` 60 to 40.']],
    },
    rules: ['- Tests: `npm test` (it runs `node --test test/`).', '- Releases: bump `firmware/VERSION`, then tag `ts-v<version>` ([[release-tags]]).',
      '- Never raise `CUTOFF_C`; read [[ts-crumb-fire]].'],
    roadmap: ['## Known issues', '- The display does not show the extra 40 s for frozen bread.', '', '## Planned', '- A toast queue for two users.'],
    updates: {
      '2026-09-14': ['- 0.4.0: crumb tray alarm at 60 g (`TRAY_FULL_GRAMS`).'],
      '2026-10-02': ['- 0.5.0: browning capped at level 6. [[ts-max-level-6]]'],
      '2026-10-15': ['- 0.5.1: cutoff 260 C to 240 C. [[ts-crumb-fire]]'],
      '2026-11-28': ['- 0.6.0: 1200 W element; browning cap now level 8. [[ts-element-upgrade]]'],
      '2026-12-05': ['- 0.6.1: tray alarm 60 g to 40 g. [[ts-tray-threshold]]'],
    },
    words: ['browning', 'element', 'slot', 'alarm', 'thermistor', 'cutoff', 'bread', 'tray'],
    fns: ['brownSeconds', 'shouldCut', 'isTrayFull'],
  },
  {
    name: 'Fridge', prefix: 'FR', folder: 'fridge',
    about: 'the controller for a fridge-freezer: temperatures, defrost, the door alarm, the compressor and the ice maker.',
    code: {
      'src/temp.js': `export const TARGET_C = { fridge: 4, freezer: -18 };
// The fridge probe lags the air by 1 C.
export const SENSOR_LAG_C = 1;
export const COMPRESSOR_MAX_RUN_MINUTES = 45;`,
      'src/defrost.js': `// Defrost every 12 hours (was 8, see Memory/fridge/fr-defrost-12h).
export const DEFROST_EVERY_HOURS = 12;`,
      'src/door.js': `export const DOOR_ALARM_SECONDS = 60;
export const DOOR_PAUSE_SECONDS = 120;
export const RESUME_DELAY_SECONDS = 30;`,
      'src/ice.js': 'export const ICE_CYCLE_MINUTES = 90;',
      'src/log.js': `// Every temperature in the log is in tenths of a degree, as temp_dC.
export function logLine(name, celsius) {
  return \`\${name} temp_dC=\${Math.round(celsius * 10)}\`;
}`,
    },
    features: {
      Cooling: ['Targets and the compressor. `src/temp.js`.', '- Fridge 4 C, freezer -18 C.',
        '- The compressor runs at most 45 minutes in one go (`COMPRESSOR_MAX_RUN_MINUTES`).', '- The probe lags the air by 1 C.'],
      Defrost: ['Defrost. `src/defrost.js`.', '- The interval is `DEFROST_EVERY_HOURS`; history in [[FR Updates]].'],
      Door: ['The door alarm. `src/door.js`.', '- The alarm sounds after the door is open 60 s (`DOOR_ALARM_SECONDS`).',
        '- What the compressor does then: [[fr-door-compressor]].'],
      Ice: ['The ice maker. `src/ice.js`.', '- One cycle takes 90 minutes.'],
    },
    memory: {
      'fr-defrost-8h': ['defrost every 8 hours keeps the coil clear', '2026-09-10',
        ['- Ice built up on the coil at a 6 h interval with the door opened often; 8 h was tried and kept.',
          '- `DEFROST_EVERY_HOURS` 6 to 8.']],
      'fr-defrost-12h': ['defrost moved from every 8 h to every 12 h: 8 h wasted power and the ice test passed at 12 h', '2026-11-20',
        ['- Each defrost costs about 0.1 kWh; at 8 h that was 30% more energy than needed.',
          '- A two-week ice test at 12 h left the coil clear. `DEFROST_EVERY_HOURS` 8 to 12.']],
      'fr-door-compressor': ['door open: alarm at 60 s, compressor pauses at 120 s, resumes 30 s after the door closes', '2026-11-03',
        ['- Running the compressor against an open door froze the back wall.',
          '- After 120 s open (`DOOR_PAUSE_SECONDS`) the compressor pauses; it restarts 30 s after the door closes (`RESUME_DELAY_SECONDS`).']],
    },
    rules: ['- Tests: `node --test test/`.', '- Releases: tag `fr-v<version>` ([[release-tags]]).',
      '- The log stores temperatures in tenths of a degree (`temp_dC`); see [[log-tenths]].'],
    roadmap: ['## Known issues', '- The humidity drawer setting is read but ignored.', '', '## Planned', '- A vacation mode that raises the fridge to 10 C.'],
    updates: {
      '2026-09-10': ['- 1.2.0: defrost every 8 h. [[fr-defrost-8h]]'],
      '2026-11-03': ['- 1.3.0: the compressor pauses when the door stays open. [[fr-door-compressor]]'],
      '2026-11-20': ['- 1.4.0: defrost every 12 h. [[fr-defrost-12h]]'],
    },
    words: ['compressor', 'coil', 'door', 'alarm', 'sensor', 'freezer', 'drawer', 'timer'],
    fns: ['logLine', 'defrostDue', 'doorState'],
  },
  {
    name: 'Oven', prefix: 'OV', folder: 'oven',
    about: 'the oven controller: preheat, the cook timer, convection and the self-clean door lock.',
    code: {
      'src/heat.js': `export const PREHEAT_MAX_C = 250;
// The PT100 probe reads 10 C below the cavity.
export const SENSOR_LAG_C = 10;`,
      'src/lock.js': `// Self-clean locks the door above 300 C and releases it below 280 C.
export const DOOR_LOCK_ABOVE_C = 300;
export const LOCK_RELEASE_C = 280;`,
      'src/timer.js': 'export const OVEN_TIMER_MAX_MIN = 240;',
    },
    features: {
      Preheat: ['Preheat. `src/heat.js`.', '- Up to 250 C. The probe lags 10 C.'],
      Lock: ['The self-clean door lock. `src/lock.js`.', '- Locks above 300 C; releases below 280 C. Why two numbers: [[ov-lock-stuck]].'],
      Timer: ['The cook timer. `src/timer.js`.', '- At most 240 minutes.'],
    },
    memory: {
      'ov-lock-stuck': ['door stayed locked after self-clean; release now at 280 C with hysteresis', '2026-11-08',
        ['- The release check used one threshold (300 C), so the lock chattered and then stuck when the reading hovered at 300.',
          '- Fix: release at `LOCK_RELEASE_C` 280 C, lock at 300 C: hysteresis of 20 C.']],
    },
    rules: ['- Tests: `node --test test/`.', '- Releases: tag `ov-v<version>` ([[release-tags]]).'],
    roadmap: ['## Known issues', '- The convection fan keeps running 2 minutes after the timer ends.', '', '## Planned', '- A probe thermometer.'],
    updates: { '2026-11-08': ['- 0.9.0: lock release at 280 C. [[ov-lock-stuck]]'] },
    words: ['preheat', 'convection', 'fan', 'lock', 'timer', 'probe', 'cavity', 'alarm'],
    fns: ['preheatDone', 'lockState', 'timerLeft'],
  },
];

const globalNotes = {
  'node-test-runner': ['run node\'s test runner on a folder, not a quoted glob', '2026-09-01',
    ['- `node --test test/` runs every test file; a quoted glob like `"test/*.js"` ran nothing on Node 20.']],
  'sensor-lag-pattern': ['every appliance sensor reads low; each project corrects it in its own heat file, no shared library', '2026-11-02',
    ['- Lags: kettle 7 C, toaster 3 C (thermistor), fridge 1 C, oven 10 C (PT100 probe).',
      '- A shared sensor library was rejected on 2026-11-02: the sensors are different parts with different curves, so each project keeps its own constant.']],
  'release-tags': ['tag releases as <prefix>-v<version>, lower case', '2026-08-20',
    ['- Kettle `kt-v`, toaster `ts-v`, fridge `fr-v`, oven `ov-v`. The toaster also bumps `firmware/VERSION`.']],
  'log-tenths': ['logs store temperatures in tenths of a degree as temp_dC, so 42 means 4.2 C', '2026-10-20',
    ['- Integers keep the log parser simple. `temp_dC=42` is 4.2 C; `temp_dC=-180` is -18.0 C.']],
};

// Filler: plausible small updates and lessons that share the words above.
const verbs = ['Tidied', 'Renamed a local in', 'Added a test for', 'Logged a warning in', 'Split a helper out of', 'Commented'];
const lessonKinds = ['volume', 'cable', 'drift', 'debounce', 'flash', 'label', 'retry', 'font', 'units', 'beep'];
function fillerUpdate(project) {
  const kind = random();
  if (kind < 0.4) {
    return `- ${pick(verbs)} \`${pick(project.fns)}\`; no behavior change.`;
  }
  if (kind < 0.7) {
    return `- The ${pick(project.words)} ${pick(['log line', 'test', 'message', 'comment'])} now names the ${pick(project.words)}.`;
  }
  return `- Bumped dev dependencies of the test script; ${Math.floor(random() * 9) + 2} tests pass.`;
}
function fillerLesson(project, at) {
  const word = pick(project.words);
  const kind = lessonKinds[at % lessonKinds.length];
  const value = Math.floor(random() * 90) + 5;
  const constant = `${word}_${kind}`.toUpperCase();
  const day = `2026-${String(8 + (at % 4)).padStart(2, '0')}-${String(1 + (at % 27)).padStart(2, '0')}`;
  return [`${project.prefix.toLowerCase()}-${word}-${kind}-${at}`, `${word} ${kind}: \`${constant}\` set to ${value}`, day,
    [`- The ${word} ${kind} looked wrong on the bench unit; it was the ${pick(project.words)} ${pick(['setting', 'wire', 'constant', 'test'])}.`,
      `- \`${constant}\` is now ${value}, in \`${pick(project.fns)}\`; checked by hand on the bench.`]];
}
function dateOf(day) {
  const date = new Date(Date.UTC(2026, 7, 1 + day));
  return date.toISOString().slice(0, 10);
}

const memoryLines = [];
for (const project of projects) {
  const dir = `vault/Projects/${project.name}`;
  const mem = `Memory/${project.folder}`;
  const page = (title) => `${project.prefix} ${title}`;
  put(`${dir}/${project.name}.md`, `---
folders:
  - ../${project.folder}
memory: ${mem}
---
# ${project.name}

${project.name}: ${project.about} Page names start with \`${project.prefix} \`; paths are relative to the ${project.folder} repo.

## Start here
- [[${page('Rules')}]] - working rules
- [[${page('Updates')}]] - changes by day
- [[${page('Roadmap')}]] - planned work and known issues
- [[${page('Code')}]] - every file and its job

## Features
${Object.keys(project.features).map((name) => `- [[${page(name)}]]`).join('\n')}`);
  put(`${dir}/${page('Rules')}.md`, `# ${page('Rules')}\n\n- Node built-ins only; ES modules.\n${project.rules.join('\n')}`);
  put(`${dir}/${page('Roadmap')}.md`, `# ${page('Roadmap')}\n\n${project.roadmap.join('\n')}`);
  put(`${dir}/${page('Code')}.md`, `# ${page('Code')}\n\nEvery file in the ${project.folder} repo and its job.\n\n${Object.keys(project.code).map((file) => `- \`${file}\`: ${project.code[file].split('\n')[0].replace(/^\/\/ ?/, '').replace(/^export .*/, 'constants')}`).join('\n')}`);
  for (const [name, lines] of Object.entries(project.features)) {
    put(`${dir}/Features/${page(name)}.md`, `# ${page(name)}\n\n${lines.join('\n')}`);
  }
  // Updates: the real changes plus about 25 days of filler, newest first.
  const days = new Map(Object.entries(project.updates).map(([day, lines]) => [day, [...lines]]));
  for (let at = 0; at < 60; at += 1) {
    const day = dateOf(Math.floor(random() * 135));
    const lines = days.get(day) || [];
    lines.push(fillerUpdate(project), ...(random() < 0.5 ? [fillerUpdate(project)] : []));
    days.set(day, lines);
  }
  const sections = [...days].sort((a, b) => b[0].localeCompare(a[0])).map(([day, lines]) => `## ${day}\n${lines.join('\n')}`);
  put(`${dir}/${page('Updates')}.md`, `# ${page('Updates')}\n\n${sections.join('\n\n')}`);
  // Memory: the real notes plus 25 small lessons.
  const notes = { ...project.memory };
  for (let at = 0; at < 25; at += 1) {
    const [slug, ...rest] = fillerLesson(project, at);
    notes[slug] = rest;
  }
  const index = [];
  for (const [slug, [description, day, body]] of Object.entries(notes)) {
    put(`vault/${mem}/${slug}.md`, `---\ndescription: ${description}\n---\n# ${slug}\n\nWiki: [[${page('Updates')}]]\nDate: ${day}\n\n${body.join('\n')}`);
    index.push(`- [[${slug}]] - ${description}`);
  }
  put(`vault/${mem}/MEMORY.md`, `# MEMORY - ${project.name}\n\n${index.join('\n')}`);
  memoryLines.push(`- [[Memory/${project.folder}/MEMORY|${project.folder}]] - [[${project.name}]]`);
  for (const [file, text] of Object.entries(project.code)) {
    put(`${project.folder}/${file}`, text);
  }
  put(`${project.folder}/package.json`, `{ "name": "${project.folder}", "private": true, "type": "module", "scripts": { "test": "node --test test/" } }`);
  put(`${project.folder}/test/smoke.test.js`, "import { test } from 'node:test';\ntest('loads', () => {});");
}
const globalIndex = [];
for (const [slug, [description, day, body]] of Object.entries(globalNotes)) {
  put(`vault/Memory/global/${slug}.md`, `---\ndescription: ${description}\n---\n# ${slug}\n\nDate: ${day}\n\n${body.join('\n')}`);
  globalIndex.push(`- [[${slug}]] - ${description}`);
}
put('vault/Memory/global/MEMORY.md', `# MEMORY - global\n\n${globalIndex.join('\n')}`);
put('vault/Memory/MEMORY.md', `# Memory\n\n- [[Memory/global/MEMORY|global]] - lessons for every project\n${memoryLines.join('\n')}`);
put('vault/Start Here.md', '# Start Here\n\nA big mock vault for the snawys-law bench: four appliance projects that share words. `Projects/` holds one wiki per project, `Memory/<folder>/` its memory notes, `Memory/global/` lessons for every project. See [[Index]].');
put('vault/Index.md', `# Index\n\nEvery project in this vault with its working folders.\n\n${projects.map((project) => `## [[${project.name}]]\n${project.about} Rules: [[${project.prefix} Rules]]. Memory: \`Memory/${project.folder}/\`.\n- \`../${project.folder}\``).join('\n\n')}`);

rmSync(root, { recursive: true, force: true });
for (const [path, text] of files) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}
console.log(`${files.size} files in ${root}`);
