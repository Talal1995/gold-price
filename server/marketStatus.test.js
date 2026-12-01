import test from 'node:test';
import assert from 'node:assert/strict';
import { marketStatusFromPeriod } from './marketStatus.js';

const period = {
  pre: { start: 100, end: 200 },
  regular: { start: 200, end: 500 },
  post: { start: 500, end: 600 },
};

test('marketStatusFromPeriod maps the time to the right session', () => {
  assert.equal(marketStatusFromPeriod(period, 150).status, 'pre');
  assert.equal(marketStatusFromPeriod(period, 200).status, 'open');
  assert.equal(marketStatusFromPeriod(period, 500).status, 'post');
  assert.equal(marketStatusFromPeriod(period, 650).status, 'closed');
  assert.equal(marketStatusFromPeriod(period, 50).status, 'closed');
});

test('marketStatusFromPeriod reports the next open before the session and the close during it', () => {
  const pre = marketStatusFromPeriod(period, 150);
  assert.equal(pre.opensAt, new Date(200_000).toISOString());
  assert.equal(pre.closesAt, null);

  const open = marketStatusFromPeriod(period, 300);
  assert.equal(open.opensAt, null);
  assert.equal(open.closesAt, new Date(500_000).toISOString());

  // After the session (e.g. weekend), Yahoo still reports the last session — no next open is known.
  assert.equal(marketStatusFromPeriod(period, 700).opensAt, null);
});

test('marketStatusFromPeriod returns null without a regular session window', () => {
  assert.equal(marketStatusFromPeriod(undefined), null);
  assert.equal(marketStatusFromPeriod({ regular: { start: 1 } }), null);
});
