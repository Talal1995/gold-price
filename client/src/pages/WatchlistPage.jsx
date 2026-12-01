import { useEffect, useState } from 'react';
import { fetchCryptoLive, fetchLivePriceBatch } from '../api';
import { useFavoritesContext } from '../context/FavoritesContext';
import FavoriteButton from '../components/FavoriteButton';
import ChangePill from '../components/ChangePill';
import { formatCurrency } from '../utils/format';

const POLL_MS = 30000;

// The signed-in user's saved instruments with live prices. Clicking a row
// opens the full quote view via onOpenQuote.
export default function WatchlistPage({ onOpenQuote }) {
  const { items, error: favoritesError } = useFavoritesContext();
  const [quotes, setQuotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const itemsKey = items.map((i) => `${i.type}:${i.id}`).join('|');

  useEffect(() => {
    if (!itemsKey) return undefined;
    let cancelled = false;
    const entries = itemsKey.split('|').map((k) => {
      const [type, ...rest] = k.split(':');
      return { type, id: rest.join(':') };
    });

    async function poll() {
      const marketIds = entries.filter((e) => e.type !== 'crypto').map((e) => e.id);
      const cryptoIds = entries.filter((e) => e.type === 'crypto').map((e) => e.id);
      const [market, ...crypto] = await Promise.allSettled([
        marketIds.length ? fetchLivePriceBatch(marketIds) : Promise.resolve([]),
        ...cryptoIds.map((id) => fetchCryptoLive(id)),
      ]);
      if (cancelled) return;

      const next = {};
      if (market.status === 'fulfilled') {
        for (const q of market.value) next[`market:${q.id}`] = q;
      }
      crypto.forEach((result, i) => {
        if (result.status === 'fulfilled') next[`crypto:${cryptoIds[i]}`] = result.value;
      });
      setQuotes((prev) => ({ ...prev, ...next }));
      setError(market.status === 'rejected' && !Object.keys(next).length ? market.reason.message : null);
      setLoading(false);
    }

    poll();
    const intervalId = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [itemsKey]);

  return (
    <section className="chart-card">
      <h2 className="chart-card__title">My Watchlist</h2>
      {favoritesError && <div className="chart-status chart-status--error">{favoritesError}</div>}
      {items.length === 0 ? (
        <p className="watchlist__note">
          Nothing saved yet. Tap the ☆ next to any instrument, or search for one above, to add it
          here.
        </p>
      ) : (
        <div className="watchlist-scroll">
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
              {items.map((item) => {
                const quote = quotes[`${item.type === 'crypto' ? 'crypto' : 'market'}:${item.id}`];
                const hasChange = quote && typeof quote.changePercent === 'number';
                const direction = hasChange ? (quote.changePercent >= 0 ? 'up' : 'down') : null;
                return (
                  <tr
                    key={`${item.type}:${item.id}`}
                    className="watchlist__row"
                    onClick={() => onOpenQuote?.(item)}
                  >
                    <td><FavoriteButton item={item} /></td>
                    <td>
                      <div className="watchlist__name" title={item.label}>{item.label}</div>
                      <div className="watchlist__symbol">{item.symbolLabel}</div>
                    </td>
                    <td className="watchlist__num watchlist__price">{loading && !quote ? '…' : quote?.error ? '—' : formatCurrency(quote?.price, quote?.currency)}</td>
                    <td className="watchlist__num">
                      <ChangePill value={hasChange ? quote.changePercent : null} direction={direction} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {error && <div className="watchlist watchlist--error">Unable to load quotes. {error}</div>}
    </section>
  );
}
