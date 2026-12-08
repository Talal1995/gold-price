import { useEffect, useState } from 'react';
import { fetchHijriDate, fetchCalendarMonth } from '../utils/localServices';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HIJRI_MONTHS = ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Awwal', 'Jumada al-Thani', 'Rajab', 'Shaban', 'Ramadan', 'Shawwal', 'Dhu al-Qidah', 'Dhu al-Hijjah'];
const HIJRI_SHORT = ['Muh', 'Saf', 'Rab I', 'Rab II', 'Jum I', 'Jum II', 'Raj', 'Sha', 'Ram', 'Shaw', 'Dhu Q', 'Dhu H'];
const fullDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const monthName = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long' });
const GREGORIAN_MONTHS = Array.from({ length: 12 }, (_, month) => monthName.format(new Date(Date.UTC(2024, month, 1))));
const asDate = (date) => new Date(`${date}T00:00:00Z`);

function celebration(hijri) {
  if (hijri.month === 10 && hijri.day === 1) return 'Eid al-Fitr';
  if (hijri.month === 12 && hijri.day === 10) return 'Eid al-Adha';
  if (hijri.month === 9) return 'Ramadan';
  return '';
}

export default function IslamicCalendar({ date }) {
  const [mode, setMode] = useState('gregorian');
  const [currentHijri, setCurrentHijri] = useState(null);
  const [offset, setOffset] = useState(0);
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [calendar, setCalendar] = useState(null);
  const [yearError, setYearError] = useState('');
  const [calendarError, setCalendarError] = useState('');
  const [retry, setRetry] = useState(0);
  const hijri = currentHijri?.date === date ? currentHijri.hijri : null;
  const baseYear = mode === 'hijri' ? hijri?.year ?? null : Number(date.slice(0, 4));
  const year = baseYear === null ? null : baseYear + offset;
  const baseMonth = mode === 'hijri' ? hijri?.month ?? null : Number(date.slice(5, 7));
  const month = selectedMonth ?? baseMonth;
  const days = calendar?.year === year && calendar.month === month && calendar.mode === mode ? calendar.days : null;

  useEffect(() => {
    const controller = new AbortController();
    setYearError('');
    fetchHijriDate(date, controller.signal)
      .then((hijri) => setCurrentHijri({ date, hijri }))
      .catch((err) => { if (!controller.signal.aborted) setYearError(err.message); });
    return () => controller.abort();
  }, [date, retry]);

  useEffect(() => {
    if (year === null || month === null) return;
    const controller = new AbortController();
    setCalendarError('');
    fetchCalendarMonth(year, month, mode, controller.signal)
      .then((days) => setCalendar({ year, month, mode, days }))
      .catch((err) => { if (!controller.signal.aborted) setCalendarError(err.message); });
    return () => controller.abort();
  }, [year, month, mode, retry]);

  const error = (mode === 'hijri' && yearError) || calendarError;
  const changeMode = (newMode) => {
    if (newMode === mode) return;
    setOffset(0);
    setSelectedMonth(null);
    setCalendarError('');
    setMode(newMode);
  };
  const moveMonth = (step) => {
    const next = month + step;
    if (next < 1) { setOffset((value) => value - 1); setSelectedMonth(12); }
    else if (next > 12) { setOffset((value) => value + 1); setSelectedMonth(1); }
    else setSelectedMonth(next);
  };
  const monthNames = mode === 'hijri' ? HIJRI_MONTHS : GREGORIAN_MONTHS;
  const leadingDays = days ? (asDate(days[0].date).getUTCDay() + 6) % 7 : 0;

  return (
    <section className="islamic-calendar" aria-labelledby="islamic-calendar-title">
      <div className="islamic-calendar__heading">
        <div>
          <p className="prayer-section-label">Dates to remember</p>
          <h3 id="islamic-calendar-title">Hijri &amp; Gregorian calendar</h3>
          <p>View one month at a time, with both dates shown each day.</p>
        </div>
        <div className="islamic-calendar__controls">
          <div className="islamic-calendar__modes" role="group" aria-label="Calendar type">
            <button type="button" aria-pressed={mode === 'gregorian'} onClick={() => changeMode('gregorian')}>Gregorian</button>
            <button type="button" aria-pressed={mode === 'hijri'} onClick={() => changeMode('hijri')}>Hijri</button>
          </div>
          {year !== null && (
            <div className="islamic-calendar__navigation" aria-label={`${mode} year`}>
              <button type="button" aria-label="Previous year" disabled={year <= 1000} onClick={() => setOffset((value) => value - 1)}>‹</button>
              <strong>{year} {mode === 'hijri' ? 'AH' : 'AD'}</strong>
              <button type="button" aria-label="Next year" disabled={year >= 9999} onClick={() => setOffset((value) => value + 1)}>›</button>
            </div>
          )}
        </div>
      </div>
      <div className="islamic-calendar__legend" aria-label="Calendar legend">
        <span><i className="calendar-legend__ramadan" />Ramadan</span>
        <span><i className="calendar-legend__fitr" />Eid al-Fitr</span>
        <span><i className="calendar-legend__adha" />Eid al-Adha</span>
        <span><i className="calendar-legend__today" />Today</span>
      </div>

      {error ? (
        <p className="local-page__error" role="alert">Unable to load calendar: {error} <button type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></p>
      ) : (
        <div className="calendar-month">
          {month !== null && year !== null && (
            <div className="calendar-month__navigation">
              <button type="button" aria-label="Previous month" disabled={year === 1000 && month === 1} onClick={() => moveMonth(-1)}>‹</button>
              <label>Month
                <select value={month} onChange={(event) => setSelectedMonth(Number(event.target.value))}>
                  {monthNames.map((name, index) => <option value={index + 1} key={name}>{name}</option>)}
                </select>
              </label>
              <button type="button" aria-label="Next month" disabled={year === 9999 && month === 12} onClick={() => moveMonth(1)}>›</button>
            </div>
          )}
          {!days ? <p className="prayer-schedule__status" role="status">Loading calendar month...</p> : (
            <div className="calendar-month__grid" role="group" aria-label={`${monthNames[month - 1]} ${year} ${mode === 'hijri' ? 'AH' : 'AD'}`}>
              {WEEKDAYS.map((day) => <span className="calendar-month__weekday" key={day}>{day}</span>)}
              {Array.from({ length: leadingDays }, (_, empty) => <span key={`empty-${empty}`} aria-hidden="true" />)}
              {days.map((day) => {
                const event = celebration(day.hijri);
                const eventClass = event === 'Ramadan' ? 'ramadan' : event === 'Eid al-Fitr' ? 'fitr' : event === 'Eid al-Adha' ? 'adha' : '';
                const hijriDate = `${day.hijri.day} ${HIJRI_MONTHS[day.hijri.month - 1]} ${day.hijri.year} AH`;
                const gregorianDate = fullDate.format(asDate(day.date));
                return (
                  <div role="group" className={`calendar-month__day${eventClass ? ` is-${eventClass}` : ''}${day.date === date ? ' is-today' : ''}`} key={day.date} aria-label={`${gregorianDate}; ${hijriDate}${event ? `; ${event}` : ''}${day.date === date ? '; today' : ''}`}>
                    <strong>{mode === 'hijri' ? day.hijri.day : asDate(day.date).getUTCDate()}</strong>
                    <span>{mode === 'hijri' ? shortDate.format(asDate(day.date)) : `${day.hijri.day} ${HIJRI_SHORT[day.hijri.month - 1]}`}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      <p className="islamic-calendar__note">Hijri dates are estimates from <a href="https://aladhan.com/prayer-times-api" target="_blank" rel="noreferrer">AlAdhan</a>. Actual dates can vary by location and moon sighting; confirm with your local mosque. Eid markers indicate the first day of each Eid.</p>
    </section>
  );
}
