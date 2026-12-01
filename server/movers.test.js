import test from 'node:test';
import assert from 'node:assert/strict';
import { rankMovers } from './movers.js';

const q = (id, changePercent, price = 10) => ({ id, changePercent, price });

test('rankMovers orders gainers and losers by magnitude and caps the count', () => {
  const quotes = [q('a', 1), q('b', 5), q('c', -2), q('d', -7), q('e', 3)];
  const { gainers, losers } = rankMovers(quotes, 2);
  assert.deepEqual(gainers.map((x) => x.id), ['b', 'e']);
  assert.deepEqual(losers.map((x) => x.id), ['d', 'c']);
});

test('rankMovers skips flat moves and quotes missing data', () => {
  const quotes = [q('flat', 0), q('stable', -0.0003), q('nochange', null), q('noprice', 4, null), { error: 'x' }, q('up', 2)];
  const { gainers, losers } = rankMovers(quotes);
  assert.deepEqual(gainers.map((x) => x.id), ['up']);
  assert.deepEqual(losers, []);
});
