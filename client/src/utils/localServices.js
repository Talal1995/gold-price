export const DEFAULT_PRAYER_LOCATION = {
  id: 2684596, name: 'Påarp', admin2: 'Helsingborg Municipality',
  country: 'Sweden', latitude: 56.03333, longitude: 12.81667, timezone: 'Europe/Stockholm',
};

export function localDate(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, day: '2-digit', month: '2-digit', year: 'numeric',
  }).formatToParts(now);
  const part = (type) => parts.find((item) => item.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function validPrayerTime(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function nextPrayerToday(timings, timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type) => Number(parts.find((item) => item.type === type).value);
  const seconds = part('hour') * 3600 + part('minute') * 60 + part('second');
  return ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']
    .filter((name) => validPrayerTime(timings[name]))
    .map((name) => {
      const [hour, minute] = timings[name].split(':').map(Number);
      return { name, time: timings[name], seconds: hour * 3600 + minute * 60 };
    })
    .filter((prayer) => prayer.seconds >= seconds)
    .sort((a, b) => a.seconds - b.seconds)[0] || null;
}

async function getJson(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Service returned ${response.status}`);
  return response.json();
}

export async function searchLocations(query, signal) {
  const params = new URLSearchParams({ name: query, count: '10', language: 'en', format: 'json' });
  const data = await getJson(`https://geocoding-api.open-meteo.com/v1/search?${params}`, signal);
  if (data.results !== undefined && !Array.isArray(data.results)) throw new Error('Invalid location search response');
  return (data.results || []).filter((place) =>
    typeof place.name === 'string' && typeof place.country === 'string' &&
    Number.isFinite(place.latitude) && Number.isFinite(place.longitude) && typeof place.timezone === 'string'
  );
}

export async function fetchPrayerTimes(location, date, signal) {
  const params = new URLSearchParams({
    latitude: location.latitude, longitude: location.longitude, method: '3',
    timezonestring: location.timezone,
  });
  const formattedDate = date.split('-').reverse().join('-');
  const data = await getJson(`https://api.aladhan.com/v1/timings/${formattedDate}?${params}`, signal);
  if (data.code !== 200 || !data.data?.timings || data.data.date?.gregorian?.date !== formattedDate) {
    throw new Error('Invalid prayer times response');
  }
  return data.data.timings;
}

export async function fetchHijriDate(date, signal) {
  const formattedDate = date.split('-').reverse().join('-');
  const data = await getJson(`https://api.aladhan.com/v1/gToH/${formattedDate}`, signal);
  const year = Number(data.data?.hijri?.year);
  const month = Number(data.data?.hijri?.month?.number);
  if (data.code !== 200 || data.data?.gregorian?.date !== formattedDate || !Number.isInteger(year) || year < 1 ||
      !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error('Invalid Hijri date response');
  }
  return { year, month };
}

export async function fetchCalendarMonth(year, month, mode, signal) {
  if (!Number.isInteger(year) || year < 1000 || year > 9999 || !Number.isInteger(month) ||
      month < 1 || month > 12 || !['hijri', 'gregorian'].includes(mode)) {
    throw new Error('Invalid calendar month, year or type');
  }
  const endpoint = mode === 'hijri' ? 'hToGCalendar' : 'gToHCalendar';
  const data = await getJson(`https://api.aladhan.com/v1/${endpoint}/${month}/${year}`, signal);
  if (data.code !== 200 || !Array.isArray(data.data)) throw new Error('Invalid calendar response');
  const days = data.data.map((entry, index) => {
    const hijri = {
      year: Number(entry.hijri?.year),
      month: Number(entry.hijri?.month?.number),
      day: Number(entry.hijri?.day),
    };
    const rawDate = entry.gregorian?.date;
    if (!Number.isInteger(hijri.year) || !Number.isInteger(hijri.month) || hijri.month < 1 || hijri.month > 12 ||
        !Number.isInteger(hijri.day) || hijri.day < 1 || hijri.day > 30 || typeof rawDate !== 'string' ||
        !/^\d{2}-\d{2}-\d{4}$/.test(rawDate)) throw new Error('Invalid calendar date');
    const date = rawDate.split('-').reverse().join('-');
    const parsed = new Date(`${date}T00:00:00Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date ||
        (mode === 'hijri' && (hijri.year !== year || hijri.month !== month || hijri.day !== index + 1)) ||
        (mode === 'gregorian' && (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() + 1 !== month || parsed.getUTCDate() !== index + 1))) {
      throw new Error('Invalid calendar date');
    }
    return { date, hijri };
  });
  const expectedLength = mode === 'hijri' ? [29, 30] : [new Date(Date.UTC(year, month, 0)).getUTCDate()];
  if (!expectedLength.includes(days.length) || days.some((day, index) =>
    index > 0 && Date.parse(`${day.date}T00:00:00Z`) - Date.parse(`${days[index - 1].date}T00:00:00Z`) !== 86400000
  )) throw new Error('Incomplete calendar response');
  return days;
}

export async function fetchElectricityPrices(zone, date, signal) {
  if (!/^SE[1-4]$/.test(zone) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('Invalid electricity zone or date');
  }
  const [year, month, day] = date.split('-');
  const data = await getJson(`https://www.elprisetjustnu.se/api/v1/prices/${year}/${month}-${day}_${zone}.json`, signal);
  if (!Array.isArray(data) || !data.length || data.some((item) =>
    !Number.isFinite(item.SEK_per_kWh) || !Number.isFinite(Date.parse(item.time_start)) ||
    !Number.isFinite(Date.parse(item.time_end)) || Date.parse(item.time_end) <= Date.parse(item.time_start)
  )) throw new Error('Invalid electricity prices response');
  return data;
}
