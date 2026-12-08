import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import ConsumptionImport from '../components/ConsumptionImport';
import './ElectricityPage.css';

const PRICE_AREAS = [
  { code: 'SE1', name: 'Luleå', region: 'North' },
  { code: 'SE2', name: 'Sundsvall', region: 'North Central' },
  { code: 'SE3', name: 'Stockholm', region: 'South Central' },
  { code: 'SE4', name: 'Malmö / Påarp', region: 'South' },
];
const STOCKHOLM_ZONE = 'Europe/Stockholm';
const timeFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: STOCKHOLM_ZONE,
  hour: '2-digit',
  minute: '2-digit',
});
const dayFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: STOCKHOLM_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const priceFormatter = new Intl.NumberFormat('sv-SE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function swedishDateKey(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: STOCKHOLM_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}/${values.month}-${values.day}`;
}

function nextDateKey(dateKey) {
  const [year, month, day] = dateKey.replace('/', '-').split('-').map(Number);
  const tomorrow = new Date(Date.UTC(year, month - 1, day + 1));
  return `${tomorrow.getUTCFullYear()}/${String(tomorrow.getUTCMonth() + 1).padStart(2, '0')}-${String(tomorrow.getUTCDate()).padStart(2, '0')}`;
}

function toPricePoints(records) {
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error('The price feed returned no intervals.');
  }

  return records.map((record) => {
    const price = record.SEK_per_kWh;
    const start = Date.parse(record.time_start);
    const end = Date.parse(record.time_end);
    if (typeof price !== 'number' || !Number.isFinite(price)
      || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      throw new Error('The price feed returned an invalid interval.');
    }

    return {
      time: start,
      end,
      price: price * 100,
      label: timeFormatter.format(start),
    };
  });
}

async function fetchPrices(area, dateKey, signal) {
  const response = await fetch(
    `https://www.elprisetjustnu.se/api/v1/prices/${dateKey}_${area}.json`,
    { signal },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`The price service responded with ${response.status}.`);
  return toPricePoints(await response.json());
}

function formatPrice(value) {
  return `${priceFormatter.format(value)} öre`;
}

function PriceTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;

  return (
    <div className="electricity-tooltip">
      <span>{point.label}–{timeFormatter.format(point.end)}</span>
      <strong>{formatPrice(point.price)}<small>/kWh</small></strong>
    </div>
  );
}

function PriceChart({ points, currentPoint }) {
  const average = points.reduce((sum, point) => sum + point.price, 0) / points.length;
  const tickInterval = points.length > 24 ? 11 : 2;

  return (
    <div className="electricity-chart" role="img" aria-label="Electricity spot price throughout the day">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ top: 12, right: 8, left: 0, bottom: 0 }} barCategoryGap="18%">
          <CartesianGrid vertical={false} stroke="#e8efeb" />
          <XAxis
            dataKey="time"
            axisLine={false}
            tickLine={false}
            tickFormatter={(value) => timeFormatter.format(value)}
            tick={{ fill: '#81908a', fontSize: 11 }}
            interval={tickInterval}
            minTickGap={18}
            tickMargin={12}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#81908a', fontSize: 11 }}
            tickFormatter={(value) => `${Math.round(value)}`}
            width={40}
            tickCount={5}
          />
          <Tooltip content={<PriceTooltip />} cursor={{ fill: '#eef4f0', radius: 5 }} />
          <ReferenceLine y={average} stroke="#90a69a" strokeDasharray="4 5" />
          {currentPoint && <ReferenceLine x={currentPoint.time} stroke="#24684f" strokeDasharray="3 4" />}
          <Bar dataKey="price" radius={[4, 4, 1, 1]} maxBarSize={18} isAnimationActive>
            {points.map((point) => (
              <Cell
                key={point.time}
                fill={point.price <= average ? '#4c9a70' : '#d5a35b'}
                opacity={currentPoint?.time === point.time ? 1 : 0.84}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function SummaryStat({ label, value, detail, tone = '' }) {
  return (
    <div className="electricity-stat">
      <span className="electricity-stat__label">{label}</span>
      <strong className={`electricity-stat__value${tone ? ` electricity-stat__value--${tone}` : ''}`}>
        {value}
      </strong>
      <span className="electricity-stat__detail">{detail}</span>
    </div>
  );
}

export default function ElectricityPage() {
  const [areaCode, setAreaCode] = useState('SE4');
  const [selectedDay, setSelectedDay] = useState('today');
  const [refresh, setRefresh] = useState(0);
  const [response, setResponse] = useState(null);
  const [clock, setClock] = useState(0);
  const todayKey = clock ? swedishDateKey(new Date(clock)) : null;
  const tomorrowKey = todayKey ? nextDateKey(todayKey) : null;
  const selectedArea = PRICE_AREAS.find((area) => area.code === areaCode);
  const requestKey = todayKey ? `${areaCode}:${todayKey}:${refresh}` : null;
  const feed = response?.requestKey === requestKey
    ? response
    : { loading: true, today: null, tomorrow: null, error: null, tomorrowError: null };

  useEffect(() => {
    const updateClock = () => setClock(Date.now());
    const firstTick = setTimeout(updateClock, 0);
    const interval = setInterval(updateClock, 30_000);
    return () => {
      clearTimeout(firstTick);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!todayKey || !tomorrowKey) return undefined;
    const controller = new AbortController();
    Promise.allSettled([
      fetchPrices(areaCode, todayKey, controller.signal),
      fetchPrices(areaCode, tomorrowKey, controller.signal),
    ]).then(([todayResult, tomorrowResult]) => {
      if (controller.signal.aborted) return;
      if (todayResult.status === 'rejected') {
        setResponse({
          requestKey,
          loading: false,
          today: null,
          tomorrow: null,
          error: todayResult.reason.message,
          tomorrowError: null,
        });
        return;
      }

      setResponse({
        requestKey,
        loading: false,
        today: todayResult.value,
        tomorrow: tomorrowResult.status === 'fulfilled' ? tomorrowResult.value : null,
        error: todayResult.value ? null : 'Today’s prices are not available yet.',
        tomorrowError: tomorrowResult.status === 'rejected' ? tomorrowResult.reason.message : null,
      });
    });
    return () => controller.abort();
  }, [areaCode, todayKey, tomorrowKey, requestKey]);

  const points = selectedDay === 'today' ? feed.today : feed.tomorrow;
  const stats = useMemo(() => {
    if (!points?.length) return null;
    const total = points.reduce((sum, point) => sum + point.price, 0);
    const cheapest = points.reduce((best, point) => point.price < best.price ? point : best);
    const priciest = points.reduce((best, point) => point.price > best.price ? point : best);
    return { average: total / points.length, cheapest, priciest };
  }, [points]);
  const now = clock;
  const currentPoint = feed.today?.find((point) => point.time <= now && now < point.end) ?? null;
  const dayDate = selectedDay === 'today' ? todayKey : tomorrowKey;
  const dayLabel = dayDate
    ? dayFormatter.format(new Date(`${dayDate.replace('/', '-')}T12:00:00Z`))
    : 'Loading prices';
  const unavailableTomorrow = selectedDay === 'tomorrow' && !feed.loading && !feed.tomorrow && !feed.tomorrowError;

  return (
    <main className="electricity-page">
      <section className="electricity-welcome">
        <div className="electricity-welcome__copy">
          <span className="electricity-eyebrow"><span className="electricity-eyebrow__dot" /> SWEDISH SPOT PRICES</span>
          <h2>Make room for<br /><em>the cheaper hours.</em></h2>
          <p>See when electricity costs less, and plan your day around it.</p>
        </div>
        <div className="electricity-welcome__art" aria-hidden="true">
          <span className="electricity-orbit electricity-orbit--one" />
          <span className="electricity-orbit electricity-orbit--two" />
          <span className="electricity-sun" />
          <span className="electricity-hill electricity-hill--back" />
          <span className="electricity-hill electricity-hill--front" />
          <span className="electricity-spark electricity-spark--one">✦</span>
          <span className="electricity-spark electricity-spark--two">✦</span>
        </div>
        <div className="electricity-welcome__foot">
          <span>ONE SIMPLE VIEW</span>
          <span>SEK · PER KWH</span>
        </div>
      </section>

      <section className="electricity-toolbar" aria-label="Price preferences">
        <div>
          <span className="electricity-control-label">Your price area</span>
          <div className="electricity-area-picker" role="group" aria-label="Swedish electricity price area">
            {PRICE_AREAS.map((area) => (
              <button type="button" key={area.code} className={`electricity-area${area.code === areaCode ? ' is-selected' : ''}`} aria-pressed={area.code === areaCode} onClick={() => setAreaCode(area.code)}>{area.code}</button>
            ))}
          </div>
        </div>
        <div className="electricity-area-caption">
          <span className="electricity-pin" aria-hidden="true">⌖</span>
          <span><strong>{selectedArea.name}</strong><small>{selectedArea.region} Sweden</small></span>
        </div>
        <button
          type="button"
          className="electricity-refresh"
          onClick={() => setRefresh((value) => value + 1)}
          disabled={feed.loading}
          aria-label="Refresh electricity prices"
        >
          <span className={feed.loading ? 'is-spinning' : ''} aria-hidden="true">↻</span>
          <span>Refresh</span>
        </button>
      </section>

      <section className="electricity-dashboard">
        <div className="electricity-dashboard__heading">
          <div>
            <span className="electricity-eyebrow electricity-eyebrow--dark">YOUR DAY, IN ENERGY</span>
            <h2>Price forecast</h2>
            <p>{dayLabel} <span>·</span> {selectedArea.code} · {selectedArea.name}</p>
          </div>
          <div className="electricity-day-switch" role="tablist" aria-label="Choose day">
            <button
              type="button"
              role="tab"
              aria-selected={selectedDay === 'today'}
              className={selectedDay === 'today' ? 'is-selected' : ''}
              onClick={() => setSelectedDay('today')}
            >
              Today
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={selectedDay === 'tomorrow'}
              className={selectedDay === 'tomorrow' ? 'is-selected' : ''}
              onClick={() => setSelectedDay('tomorrow')}
            >
              Tomorrow <span className="electricity-tomorrow-dot" />
            </button>
          </div>
        </div>

        {feed.loading ? (
          <div className="electricity-status" role="status">
            <span className="electricity-loader" /> Finding the latest prices…
          </div>
        ) : feed.error ? (
          <div className="electricity-status electricity-status--error" role="alert">
            <strong>Couldn’t load today’s prices</strong>
            <span>{feed.error}</span>
            <button type="button" onClick={() => setRefresh((value) => value + 1)}>Try again</button>
          </div>
        ) : unavailableTomorrow ? (
          <div className="electricity-status electricity-status--empty" role="status">
            <span className="electricity-empty-icon" aria-hidden="true">☼</span>
            <strong>Tomorrow’s prices are on their way</strong>
            <span>They’re usually published after 13:00. Check back a little later.</span>
          </div>
        ) : feed.tomorrowError && selectedDay === 'tomorrow' ? (
          <div className="electricity-status electricity-status--error" role="alert">
            <strong>Couldn’t load tomorrow’s prices</strong>
            <span>{feed.tomorrowError}</span>
            <button type="button" onClick={() => setRefresh((value) => value + 1)}>Try again</button>
          </div>
        ) : points && stats ? (
          <>
            <div className="electricity-highlights">
              <article className="electricity-current">
                <div className="electricity-current__top">
                  <span>{selectedDay === 'today' ? 'PRICE RIGHT NOW' : 'TOMORROW’S AVERAGE'}</span>
                  {selectedDay === 'today' && currentPoint && <span className="electricity-live"><i /> LIVE</span>}
                </div>
                <strong className="electricity-current__price">
                  {formatPrice(selectedDay === 'today' ? currentPoint?.price ?? stats.average : stats.average)}
                </strong>
                <span className="electricity-current__unit">per kWh · spot price</span>
                <div className="electricity-current__foot">
                  <span>{selectedDay === 'today' && !currentPoint ? 'Daily average' : 'Average for this day'}</span>
                  <span>{points.length} price intervals</span>
                </div>
              </article>
              <div className="electricity-stat-row">
                <SummaryStat
                  label="Lowest"
                  value={formatPrice(stats.cheapest.price)}
                  detail={`at ${stats.cheapest.label}`}
                  tone="low"
                />
                <SummaryStat
                  label="Daily average"
                  value={formatPrice(stats.average)}
                  detail="spot price"
                />
                <SummaryStat
                  label="Peak"
                  value={formatPrice(stats.priciest.price)}
                  detail={`at ${stats.priciest.label}`}
                  tone="high"
                />
              </div>
            </div>

            <div className="electricity-chart-card">
              <div className="electricity-chart-card__heading">
                <div>
                  <h3>Across the day</h3>
                  <p>Each bar shows the spot price for a {points.length > 24 ? '15-minute' : 'hourly'} interval.</p>
                </div>
                <span className="electricity-chart-legend"><i /> Lower price</span>
              </div>
              <PriceChart points={points} currentPoint={selectedDay === 'today' ? currentPoint : null} />
              <div className="electricity-chart-card__note">
                <span>Dashed line is the daily average</span>
                <span>All prices shown in öre/kWh</span>
              </div>
            </div>
          </>
        ) : null}
      </section>

      <ConsumptionImport />

      <aside className="electricity-disclaimer">
        <span className="electricity-info" aria-hidden="true">i</span>
        <p><strong>A helpful heads-up</strong> These are spot prices, not your final electricity bill. VAT, energy tax, grid fees and your supplier’s markup may be added.</p>
        <a href="https://www.elprisetjustnu.se" target="_blank" rel="noreferrer">About the data <span aria-hidden="true">↗</span></a>
      </aside>
    </main>
  );
}
