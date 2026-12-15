#!/usr/bin/env node
// kettle brew [kind] [--strong|--mild], kettle heat [kind], kettle list
import { steepSeconds, STEEP_SECONDS } from './brew.js';
import { targetCelsius } from './heat.js';
import { loadConfig } from './config.js';

const [command, kindArg, flag] = process.argv.slice(2);
const config = loadConfig();
const kind = kindArg || config.kind;
if (command === 'brew') {
  const strength = flag === '--strong' ? 'strong' : flag === '--mild' ? 'mild' : config.strength;
  console.log(`${kind}: steep ${steepSeconds(kind, strength)} s`);
} else if (command === 'heat') {
  console.log(`${kind}: heat to ${targetCelsius(kind)} C`);
} else if (command === 'list') {
  console.log(Object.keys(STEEP_SECONDS).join(', '));
} else {
  console.log('kettle brew|heat|list');
}
