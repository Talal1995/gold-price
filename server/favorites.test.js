import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeFavorites, MAX_FAVORITES } from './favorites.js';

const gold = { id: 'gold', type: 'metal', label: 'Gold', symbolLabel: 'XAU/USD' };

test('sanitizeFavorites de-duplicates and strips unknown fields', () => {
  const result = sanitizeFavorites([gold, { ...gold, extra: 'x' }]);
  assert.deepEqual(result, [gold]);
});

test('sanitizeFavorites rejects malformed payloads', () => {
  assert.equal(sanitizeFavorites('nope'), null);
  assert.equal(sanitizeFavorites([{ ...gold, type: 'bond' }]), null);
  assert.equal(sanitizeFavorites([{ ...gold, id: '' }]), null);
  assert.equal(sanitizeFavorites(Array.from({ length: MAX_FAVORITES + 1 }, () => gold)), null);
});
