import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseConsumptionCsv, summarizeConsumption } from './consumptionCsv.js';

test('imports semicolon-delimited Swedish decimals and quoted fields', () => {
  const csv = '\uFEFFDatum;Förbrukning (kWh);Notering\r\n2026-12-01;1,25;"A; B"\r\n2026-12-02;0,75;C\r\n';
  const { headers, rows } = parseConsumptionCsv(csv);
  assert.deepEqual(headers, ['Datum', 'Förbrukning (kWh)', 'Notering']);
  assert.equal(rows[0][2], 'A; B');
  assert.deepEqual(summarizeConsumption(rows, 1, 'kWh'), { total: 2, values: [1.25, 0.75] });
});

test('imports comma-delimited Wh values and converts to kWh', () => {
  const { rows } = parseConsumptionCsv('Date,Energy\n2026-12-01,500\n2026-12-02,1500\n');
  assert.equal(summarizeConsumption(rows, 1, 'Wh').total, 2);
});

test('rejects malformed, missing, or ambiguous values instead of undercounting', () => {
  assert.throws(() => parseConsumptionCsv('Date;Energy\n2026-12-01;1;extra'), /different number/);
  assert.throws(() => summarizeConsumption([['date', '']], 1, 'kWh'), /row 1/);
  assert.throws(() => summarizeConsumption([['date', '1,234.5']], 1, 'kWh'), /row 1/);
  assert.throws(() => summarizeConsumption([['date', '1']], 1, ''), /unit/);
});
