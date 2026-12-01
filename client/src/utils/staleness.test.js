import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAge, getStaleness } from './staleness.js';

const NOW = Date.parse('2026-12-01T12:00:00Z');
const ago = (minutes) => new Date(NOW - minutes * 60000).toISOString();

test('getStaleness applies per-type thresholds', () => {
  assert.equal(getStaleness(ago(12), 'metal', NOW).stale, true);
  assert.equal(getStaleness(ago(12), 'stock', NOW).stale, false);
  assert.equal(getStaleness(ago(25), 'stock', NOW).stale, true);
  assert.equal(getStaleness(ago(25), 'unknown', NOW).stale, true);
});

test('getStaleness ignores missing or invalid timestamps', () => {
  assert.deepEqual(getStaleness(null, 'stock', NOW), { stale: false, ageMs: null });
  assert.deepEqual(getStaleness('not a date', 'stock', NOW), { stale: false, ageMs: null });
});

test('formatAge picks a compact unit', () => {
  assert.equal(formatAge(30 * 1000), '1m');
  assert.equal(formatAge(45 * 60000), '45m');
  assert.equal(formatAge(3 * 3600000), '3h');
  assert.equal(formatAge(3 * 86400000), '3d');
});
