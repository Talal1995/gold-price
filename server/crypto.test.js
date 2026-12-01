import test from 'node:test';
import assert from 'node:assert/strict';
import { cryptoMarketsQuery, MARKET_CATEGORIES } from './crypto.js';

test('market queries preserve paging and restrict category to supported CoinGecko IDs', () => {
  const all = new URLSearchParams(cryptoMarketsQuery(2));
  assert.equal(all.get('page'), '2');
  assert.equal(all.get('per_page'), '100');
  assert.equal(all.has('category'), false);
  for (const category of MARKET_CATEGORIES) {
    const filtered = new URLSearchParams(cryptoMarketsQuery(3, category));
    assert.equal(filtered.get('category'), category);
    assert.equal(filtered.get('page'), '3');
  }
  assert.throws(() => cryptoMarketsQuery(1, 'unsupported'), { status: 400 });
});
