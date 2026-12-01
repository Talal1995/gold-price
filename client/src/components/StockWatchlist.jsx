import { useEffect, useState } from 'react';
import { fetchLivePriceBatch } from '../api';
import { formatCurrency } from '../utils/format';
import { handleRowKeyDown, matchesWatchlistQuery } from '../utils/watchlistFilter';
import FavoriteButton from './FavoriteButton';
import WatchlistFilter from './WatchlistFilter';
import ChangePill from './ChangePill';

const WATCHLIST_POLL_MS = 20000;

export default function StockWatchlist({ instruments, selectedId, onSelect }) {
  const [query, setQuery] = useState('');
  const [quotes, setQuotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const idsKey = instruments.map((i) => i.id).join(',');

  useEffect(() => {
    if (!idsKey) return undefined;
    let cancelled = false;

    async function poll() {
      try {
        const ids = idsKey.split(',');
        const results = await fetchLivePriceBatch(ids);
        if (cancelled) return;
        setQuotes(Object.fromEntries(results.map((r) => [r.id, r])));
        setError(null);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    poll();
    const intervalId = setInterval(poll, WATCHLIST_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [idsKey]);

  if (error && !Object.keys(quotes).length) {
    return <div className="watchlist watchlist--error">Unable to load quotes. {error}</div>;
  }

  const visible = instruments.filter((instrument) => matchesWatchlistQuery(instrument, query));

  return (
    <>
      <WatchlistFilter
        value={query}
        onChange={setQuery}
        placeholder="Filter by name or symbol"
        shown={visible.length}
        total={instruments.length}
      />
      <div className="watchlist-scroll watchlist-scroll--tall">
        <table className="watchlist">
          <thead>
            <tr>
              <th aria-label="Favorite" />
              <th>Name</th>
              <th className="watchlist__num">Price</th>
              <th className="watchlist__num">Change</th>
            </tr>
          </thead>
          <tbody>
            {!visible.length && (
              <tr><td colSpan={4} className="watchlist__empty">No instruments match “{query.trim()}”.</td></tr>
            )}
            {visible.map((instrument) => {
              const quote = quotes[instrument.id];
              const hasChange = quote && typeof quote.changePercent === 'number';
              const changeDirection = hasChange ? (quote.changePercent >= 0 ? 'up' : 'down') : null;
              const isSelected = instrument.id === selectedId;

              return (
                <tr
                  key={instrument.id}
                  className={`watchlist__row${isSelected ? ' selected' : ''}`}
                  onClick={() => onSelect(instrument.id)}
                  onKeyDown={(e) => handleRowKeyDown(e, () => onSelect(instrument.id))}
                  tabIndex={0}
                  aria-current={isSelected ? 'true' : undefined}
                >
                  <td><FavoriteButton item={instrument} /></td>
                  <td>
                    <div className="watchlist__name" title={instrument.label}>{instrument.label}</div>
                    <div className="watchlist__symbol">{instrument.symbolLabel}</div>
                  </td>
                  <td className="watchlist__num watchlist__price">
                    {loading && !quote ? '…' : quote?.error ? '—' : formatCurrency(quote?.price, quote?.currency)}
                  </td>
                  <td className="watchlist__num">
                    <ChangePill value={hasChange ? quote.changePercent : null} direction={changeDirection} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
