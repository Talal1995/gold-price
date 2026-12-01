import test from 'node:test';
import assert from 'node:assert/strict';
import { readStoredFavorites, writeStoredFavorites } from './favoritesStorage.js';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test('stores watchlists independently per account, including an intentionally empty list', () => {
  const storage = memoryStorage();
  const gold = { type: 'metal', id: 'gold', label: 'Gold', symbolLabel: 'XAU/USD' };
  assert.equal(readStoredFavorites('a', storage), null);
  writeStoredFavorites('a', [gold], storage);
  writeStoredFavorites('b', [], storage);
  assert.deepEqual(readStoredFavorites('a', storage), [gold]);
  assert.deepEqual(readStoredFavorites('b', storage), []);
  writeStoredFavorites('a', [], storage);
  assert.deepEqual(readStoredFavorites('a', storage), []);
});

test('reports malformed saved data rather than treating it as an empty watchlist', () => {
  const storage = memoryStorage();
  storage.setItem('market_watchlist_v1:a', '{"invalid":true}');
  assert.throws(() => readStoredFavorites('a', storage), /Invalid saved watchlist/);
  storage.setItem('market_watchlist_v1:a', '[broken');
  assert.throws(() => readStoredFavorites('a', storage), SyntaxError);
});
