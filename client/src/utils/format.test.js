import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatCurrency } from './format.js';

test('formatCurrency keeps regular and sub-dollar formatting', () => {
  assert.equal(formatCurrency(60626), '$60,626.00');
  assert.equal(formatCurrency(0.014988), '$0.014988');
  assert.equal(formatCurrency(0.0001), '$0.000100');
});

test('formatCurrency uses subscript zeros for micro prices', () => {
  assert.equal(formatCurrency(6.2914e-8), '$0.0₇6291');
  assert.equal(formatCurrency(0.00001), '$0.0₄1');
  assert.equal(formatCurrency(0.0000099999), '$0.0₄1');
  assert.equal(formatCurrency(1.5e-12), '$0.0₁₁15');
});
