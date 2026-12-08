import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchQuranPage, fetchSurahFirstPage, fetchSurahs } from './quran.js';

test('opens the page containing the first verse of the selected surah', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.match(url, /\/ayah\/114:1\/quran-uthmani$/);
    return { ok: true, json: async () => ({ code: 200, data: { surah: { number: 114 }, numberInSurah: 1, page: 604 } }) };
  });
  assert.equal(await fetchSurahFirstPage(114), 604);
  await assert.rejects(fetchSurahFirstPage(115), /Invalid surah/);
});

test('returns a complete requested page without changing verse text', async (t) => {
  const ayah = { number: 6236, numberInSurah: 6, page: 604, text: 'النص', surah: { number: 114, name: 'الناس', englishName: 'An-Naas' } };
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.match(url, /\/page\/604\/quran-uthmani$/);
    return { ok: true, json: async () => ({ code: 200, data: { number: 604, edition: { identifier: 'quran-uthmani' }, ayahs: [ayah] } }) };
  });
  assert.deepEqual(await fetchQuranPage(604), [ayah]);
  await assert.rejects(fetchQuranPage(0), /Invalid page/);
  await assert.rejects(fetchQuranPage(605), /Invalid page/);
});

test('rejects mismatched page responses and incomplete surah lists', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({ code: 200, data: { number: 2, edition: { identifier: 'quran-uthmani' }, ayahs: [] } }) }));
  await assert.rejects(fetchQuranPage(1), /Invalid Quran page/);
  globalThis.fetch.mock.mockImplementation(async () => ({ ok: true, json: async () => ({ code: 200, data: [] }) }));
  await assert.rejects(fetchSurahs(), /Invalid surah list/);
});
