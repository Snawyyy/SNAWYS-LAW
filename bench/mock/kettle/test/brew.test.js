import { test } from 'node:test';
import assert from 'node:assert';
import { steepSeconds } from '../src/brew.js';

test('strong black steeps five minutes', () => {
  assert.equal(steepSeconds('black', 'strong'), 300);
});
