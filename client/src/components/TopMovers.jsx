import { useEffect, useState } from 'react';
import { fetchTopMovers } from '../api';
import { formatCurrency } from '../utils/format';

const POLL_MS = 30000;

// Horizontal strip of the day's biggest gainers and losers for one asset
// class ('stocks' | 'crypto'). Clicking a chip calls onSelect(id).
export default function TopMovers({ type, selectedId, onSelect }) {
  const [movers, setMovers] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const data = await fetchTopMovers(type);
        if (!cancelled) {
          setMovers(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    }
    poll();
    const intervalId = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [type]);

  if (error && !movers) {
    return <div className="movers movers--status">Top movers unavailable. {error}</div>;
  }
  if (!movers) {
    return <div className="movers movers--status">Loading top movers…</div>;
  }
  if (!movers.gainers.length && !movers.losers.length) {
    return <div className="movers movers--status">No significant moves right now.</div>;
  }

  const renderGroup = (items, direction, label) =>
    items.length > 0 && (
      <div className="movers__group" role="group" aria-label={label}>
        <span className={`movers__heading movers__heading--${direction}`}>{label}</span>
        {items.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`movers__chip movers__chip--${direction}${m.id === selectedId ? ' is-selected' : ''}`}
            onClick={() => onSelect(m.id, m)}
            title={`${m.label} · ${formatCurrency(m.price, m.currency)}`}
          >
            <span className="movers__symbol">{m.symbolLabel}</span>
            <span className="movers__change">
              {direction === 'up' ? '▲' : '▼'} {Math.abs(m.changePercent).toFixed(2)}%
            </span>
          </button>
        ))}
      </div>
    );

  return (
    <section className="movers" aria-label="Top movers">
      {renderGroup(movers.gainers, 'up', 'Top gainers')}
      {renderGroup(movers.losers, 'down', 'Top losers')}
    </section>
  );
}
