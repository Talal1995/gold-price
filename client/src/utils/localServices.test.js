import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchCalendarMonth, fetchElectricityPrices, fetchHijriDate, fetchPrayerTimes, localDate, nextPrayerToday, searchLocations } from './localServices.js';

test('local dates use the selected location timezone across midnight and DST', () => {
  const now = new Date('2026-03-29T22:30:00Z');
  assert.equal(localDate('Europe/Stockholm', now), '2026-03-30');
  assert.equal(localDate('America/New_York', now), '2026-03-29');
});

test('prayer request uses the location, date and calculation method', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    const request = new URL(url);
    assert.equal(request.pathname, '/v1/timings/30-03-2026');
    assert.equal(request.searchParams.get('latitude'), '56.03333');
    assert.equal(request.searchParams.get('timezonestring'), 'Europe/Stockholm');
    assert.equal(request.searchParams.get('method'), '3');
    return { ok: true, json: async () => ({ code: 200, data: { date: { gregorian: { date: '30-03-2026' } }, timings: { Fajr: '04:30' } } }) };
  });
  assert.deepEqual(await fetchPrayerTimes({ latitude: 56.03333, longitude: 12.81667, timezone: 'Europe/Stockholm' }, '2026-03-30'), { Fajr: '04:30' });
});

test('rejects stale prayer dates and service errors', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({ code: 200, data: { date: { gregorian: { date: '29-03-2026' } }, timings: {} } }) }));
  await assert.rejects(fetchPrayerTimes({ latitude: 56, longitude: 12, timezone: 'Europe/Stockholm' }, '2026-03-30'), /Invalid prayer/);
  globalThis.fetch.mock.mockImplementation(async () => ({ ok: false, status: 503 }));
  await assert.rejects(searchLocations('Påarp'), /503/);
});

test('electricity prices preserve negative values and quarter-hour intervals', async (t) => {
  const intervals = [{ SEK_per_kWh: -0.02, time_start: '2026-03-29T03:00:00+02:00', time_end: '2026-03-29T03:15:00+02:00' }];
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.match(url, /2026\/03-29_SE4\.json$/);
    return { ok: true, json: async () => intervals };
  });

  assert.deepEqual(await fetchElectricityPrices('SE4', '2026-03-29'), intervals);
  await assert.rejects(fetchElectricityPrices('SE5', '2026-03-29'), /Invalid electricity/);
});

test('next prayer uses the selected timezone, skips sunrise and invalid times, and does not wrap to tomorrow', () => {
  const timings = { Fajr: '06:05', Sunrise: '08:26', Dhuhr: '12:01', Asr: 'invalid', Maghrib: '15:35', Isha: '17:48' };
  assert.equal(nextPrayerToday(timings, 'Europe/Stockholm', new Date('2026-12-08T06:30:00Z')).name, 'Dhuhr');
  assert.equal(nextPrayerToday(timings, 'Europe/Stockholm', new Date('2026-12-08T11:01:00Z')).name, 'Dhuhr');
  assert.equal(nextPrayerToday(timings, 'Europe/Stockholm', new Date('2026-12-08T11:01:01Z')).name, 'Maghrib');
  assert.equal(nextPrayerToday(timings, 'Europe/Stockholm', new Date('2026-12-08T17:00:00Z')), null);
});

test('calendar loads the selected month in Gregorian and Hijri modes with both date systems', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/gToH/08-12-2026')) {
      return { ok: true, json: async () => ({ code: 200, data: { hijri: { year: '1448', month: { number: 6 } }, gregorian: { date: '08-12-2026' } } }) };
    }
    const match = url.match(/(hToGCalendar|gToHCalendar)\/(\d+)\/(\d+)$/);
    assert.ok(match);
    const [, endpoint, monthString, yearString] = match;
    const month = Number(monthString);
    const year = Number(yearString);
    const hijriMode = endpoint === 'hToGCalendar';
    const count = hijriMode ? 30 : new Date(Date.UTC(year, month, 0)).getUTCDate();
    const start = hijriMode ? Date.UTC(2026, 0, 1) + (month - 1) * 30 * 86400000 : Date.UTC(year, month - 1, 1);
    const data = Array.from({ length: count }, (_, index) => {
      const date = new Date(start + index * 86400000).toISOString().slice(0, 10);
      return {
        hijri: { year: hijriMode ? String(year) : '1448', month: { number: hijriMode ? month : 9 }, day: String(hijriMode ? index + 1 : index % 30 + 1) },
        gregorian: { date: date.split('-').reverse().join('-') },
      };
    });
    return { ok: true, json: async () => ({ code: 200, data }) };
  });
  assert.deepEqual(await fetchHijriDate('2026-12-08'), { year: 1448, month: 6 });
  const gregorian = await fetchCalendarMonth(2026, 2, 'gregorian');
  assert.equal(gregorian.length, 28);
  assert.deepEqual(gregorian[0], { date: '2026-02-01', hijri: { year: 1448, month: 9, day: 1 } });
  const hijri = await fetchCalendarMonth(1448, 10, 'hijri');
  assert.equal(hijri.length, 30);
  assert.deepEqual(hijri[0].hijri, { year: 1448, month: 10, day: 1 });
});

test('Islamic calendar rejects incomplete upstream months', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({ code: 200, data: [] }) }));
  await assert.rejects(fetchCalendarMonth(1448, 9, 'hijri'), /Incomplete calendar/);
});
