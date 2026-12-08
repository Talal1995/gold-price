import { useEffect, useState } from 'react';
import { fetchElectricityPrices, localDate } from '../utils/localServices';

const SWEDEN_TIMEZONE = 'Europe/Stockholm';
const timeFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: SWEDEN_TIMEZONE, hour: '2-digit', minute: '2-digit' });
const priceFormatter = new Intl.NumberFormat('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 3 });

export default function ElectricityPage() {
  const [zone, setZone] = useState('SE4');
  const [now, setNow] = useState(() => new Date());
  const [prices, setPrices] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const date = localDate(SWEDEN_TIMEZONE, now);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setPrices(null);
    setError('');
    fetchElectricityPrices(zone, date, controller.signal)
      .then(setPrices)
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [zone, date, retry]);

  const current = prices?.find((item) => Date.parse(item.time_start) <= now.getTime() && now.getTime() < Date.parse(item.time_end));

  return (
    <section className="local-page">
      <div className="local-page__header">
        <div><h2>Electricity</h2><p>Swedish spot prices · {date} · Sweden local time</p></div>
        <label className="local-page__select">Price area
          <select value={zone} onChange={(event) => setZone(event.target.value)}>
            <option value="SE1">SE1 - Luleå</option>
            <option value="SE2">SE2 - Sundsvall</option>
            <option value="SE3">SE3 - Stockholm</option>
            <option value="SE4">SE4 - Malmö / Påarp</option>
          </select>
        </label>
      </div>
      {error ? (
        <p className="local-page__error" role="alert">Unable to load electricity prices: {error} <button type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></p>
      ) : !prices ? <p role="status">Loading electricity prices...</p> : (
        <>
          <div className="local-page__cards">
            <div className="local-page__card"><span>Current spot price</span><strong>{current ? `${priceFormatter.format(current.SEK_per_kWh)} SEK/kWh` : 'Unavailable'}</strong></div>
            <div className="local-page__card"><span>Today's lowest</span><strong>{priceFormatter.format(Math.min(...prices.map((item) => item.SEK_per_kWh)))} SEK/kWh</strong></div>
            <div className="local-page__card"><span>Today's highest</span><strong>{priceFormatter.format(Math.max(...prices.map((item) => item.SEK_per_kWh)))} SEK/kWh</strong></div>
          </div>
          <h3>Today's prices</h3>
          <div className="electricity-prices">
            <table><thead><tr><th>Time</th><th>Spot price (SEK/kWh)</th></tr></thead>
              <tbody>{prices.map((item) => (
                <tr key={item.time_start} className={item === current ? 'is-current' : ''}>
                  <td>{timeFormatter.format(new Date(item.time_start))}–{timeFormatter.format(new Date(item.time_end))}{item === current && ' (now)'}</td>
                  <td>{priceFormatter.format(item.SEK_per_kWh)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </>
      )}
      <p className="local-page__note">Source: <a href="https://www.elprisetjustnu.se/" target="_blank" rel="noreferrer">Elpriset just nu</a>. Spot prices exclude VAT, grid charges, taxes and supplier fees; your actual price may differ.</p>
    </section>
  );
}
