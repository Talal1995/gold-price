import { useEffect, useState } from 'react';
import { fetchPrayerTimes, localDate, nextPrayerToday, searchLocations, validPrayerTime } from '../utils/localServices';
import IslamicCalendar from '../components/IslamicCalendar';
import QuranReader from '../components/QuranReader';
import '../styles/PrayerPage.css';
import '../styles/QuranReader.css';

const PRAYERS = [
  { name: 'Fajr', description: 'Before sunrise', icon: 'moon' },
  { name: 'Sunrise', description: 'Daybreak', icon: 'horizon' },
  { name: 'Dhuhr', description: 'Midday', icon: 'sun' },
  { name: 'Asr', description: 'Afternoon', icon: 'sun' },
  { name: 'Maghrib', description: 'At sunset', icon: 'horizon' },
  { name: 'Isha', description: 'Night', icon: 'moon' },
];
const locationLabel = (place) => [place.name, place.admin2 || place.admin1, place.country].filter(Boolean).join(', ');

function PrayerIcon({ type }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {type === 'moon' ? <path d="M19.5 15.1A8.3 8.3 0 0 1 8.9 4.5a8.3 8.3 0 1 0 10.6 10.6Z" /> : (
        <>
          {type === 'sun' ? <circle cx="12" cy="12" r="4" /> : <path d="M7 17a5 5 0 0 1 10 0M3 17h18M5 20h14" />}
          <path d={type === 'sun' ? 'M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4' : 'M12 5v3M5 10l2 2m12-2-2 2'} />
        </>
      )}
    </svg>
  );
}

export default function PrayerPage({ location, onLocationChange }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [searchError, setSearchError] = useState('');
  const [searching, setSearching] = useState(false);
  const [schedule, setSchedule] = useState(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [retry, setRetry] = useState(0);
  const [readingQuran, setReadingQuran] = useState(false);
  const date = localDate(location.timezone, now);
  const timings = schedule?.location === location && schedule.date === date ? schedule.timings : null;
  const formattedDate = new Intl.DateTimeFormat('en-GB', {
    timeZone: location.timezone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(now);
  const nextPrayer = timings && nextPrayerToday(timings, location.timezone, now);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    fetchPrayerTimes(location, date, controller.signal)
      .then((timings) => setSchedule({ location, date, timings }))
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [location, date, retry]);

  useEffect(() => {
    const controller = new AbortController();
    const trimmed = query.trim();
    setResults(null);
    setSearchError('');
    setSearching(false);
    if (trimmed.length < 2) return () => controller.abort();
    const timer = setTimeout(() => {
      setSearching(true);
      searchLocations(trimmed, controller.signal)
        .then(setResults)
        .catch((err) => { if (!controller.signal.aborted) setSearchError(err.message); })
        .finally(() => { if (!controller.signal.aborted) setSearching(false); });
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  return (
    <section className="prayer-page">
      <div className="prayer-hero">
        <div className="prayer-hero__art" aria-hidden="true"><span /></div>
        <div className="prayer-hero__content">
          <p className="prayer-eyebrow"><span aria-hidden="true">✦</span> A moment for reflection</p>
          <h2>Prayer Times</h2>
          <p className="prayer-hero__date">{formattedDate}</p>
          <p className="prayer-hero__location">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.2" /></svg>
            {locationLabel(location)}
          </p>
        </div>
        {timings && !error && (
          <div className="prayer-hero__next">
            <span>Next available today</span>
            {nextPrayer ? <strong>{nextPrayer.name} <time>{nextPrayer.time}</time></strong> : <strong>No available times remaining</strong>}
            <small>{location.timezone}</small>
          </div>
        )}
      </div>

      <div className="prayer-content">
        <div className="prayer-location">
          <div>
            <p className="prayer-section-label">Your location</p>
            <h3>Find times near you</h3>
            <p>Search for a city or town to update your schedule.</p>
          </div>
          <div className="location-search prayer-location__search">
            <label htmlFor="prayer-location">Change location</label>
            <div className="prayer-location__input">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 4 4" /></svg>
              <input id="prayer-location" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search for a city or town" autoComplete="off" />
            </div>
            {searching && <p role="status">Searching locations...</p>}
            {searchError && <p className="local-page__error" role="alert">Location search failed: {searchError}</p>}
            {results && !results.length && <p role="status">No locations found. Try another name.</p>}
            {results?.length > 0 && (
              <ul className="location-search__results">
                {results.map((place) => (
                  <li key={place.id}>
                    <button type="button" onClick={() => { onLocationChange(place); setQuery(''); }}>{locationLabel(place)}</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="prayer-schedule__heading">
          <div><p className="prayer-section-label">Daily schedule</p><h3>Today's prayer times</h3></div>
          <span>Local time · {location.timezone}</span>
        </div>
        {error ? (
          <p className="local-page__error" role="alert">Unable to load prayer times: {error} <button type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></p>
        ) : !timings ? <p className="prayer-schedule__status" role="status">Loading prayer times...</p> : (
          <div className="prayer-schedule">
            {PRAYERS.map(({ name, description, icon }) => (
              <div className={`prayer-card${nextPrayer?.name === name ? ' prayer-card--next' : ''}`} key={name}>
                <div className="prayer-card__top">
                  <span className="prayer-card__icon"><PrayerIcon type={icon} /></span>
                  {nextPrayer?.name === name && <span className="prayer-card__badge">Next</span>}
                </div>
                <div className="prayer-card__name">{name}</div>
                <p>{description}</p>
                <strong>{validPrayerTime(timings[name]) ? timings[name] : 'Unavailable'}</strong>
              </div>
            ))}
          </div>
        )}
        <div className="prayer-note">
          <span className="prayer-note__icon" aria-hidden="true">i</span>
          <p>Calculated using the Muslim World League method with high-latitude adjustment. Times may differ from your local mosque. Prayer times by <a href="https://aladhan.com/prayer-times-api" target="_blank" rel="noreferrer">AlAdhan</a> · Location search by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>.</p>
        </div>
        <div className="quran-invitation">
          <div><h3>Read the Quran</h3><p>Choose a surah or continue from a page number.</p></div>
          <button type="button" aria-expanded={readingQuran} aria-controls="quran-reader-container" onClick={() => setReadingQuran((value) => !value)}>{readingQuran ? 'Close reader' : 'Read Quran'}</button>
        </div>
        <div id="quran-reader-container">{readingQuran && <QuranReader />}</div>
        <IslamicCalendar date={date} />
      </div>
    </section>
  );
}
