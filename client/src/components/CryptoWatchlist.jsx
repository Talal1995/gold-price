import { useEffect, useRef, useState } from 'react';
import { searchCryptoMarkets } from '../api';
import { formatCurrency } from '../utils/format';
import { handleRowKeyDown, matchesWatchlistQuery } from '../utils/watchlistFilter';
import ChangePill from './ChangePill';
import FavoriteButton from './FavoriteButton';
import WatchlistFilter from './WatchlistFilter';

const REMOTE_MIN_CHARS = 2;
const REMOTE_DEBOUNCE_MS = 350;

// Search can surface micro-caps ranked in the tens of thousands; keep the
// rank badge narrow so the table never overflows the card.
function formatRank(rank) {
  if (rank == null) return '—';
  return rank >= 1000 ? `${(rank / 1000).toFixed(rank >= 10000 ? 0 : 1)}k` : String(rank);
}

// Presentational table: unlike StockWatchlist (which polls its own batch
// endpoint), the crypto list + live quotes are already fetched together by
// the parent page, so this component just renders them. When `hasMore` is
// set, scrolling near the bottom of the list asks the parent for the next page.
export default function CryptoWatchlist({
  coins,
  selectedId,
  onSelect,
  loading,
  error,
  hasMore = false,
  loadingMore = false,
  loadMoreError = null,
  onLoadMore,
}) {
  const scrollRef = useRef(null);
  const sentinelRef = useRef(null);
  const [query, setQuery] = useState('');
  const [remote, setRemote] = useState({ query: '', coins: [], error: null });
  const trimmed = query.trim();
  const filtering = trimmed !== '';
  const searchesRemote = trimmed.length >= REMOTE_MIN_CHARS;

  // The filter only sees loaded pages, so also ask CoinGecko (debounced) to
  // find coins ranked beyond them.
  useEffect(() => {
    if (!searchesRemote) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchCryptoMarkets(trimmed, { signal: controller.signal })
        .then((data) => setRemote({ query: trimmed, coins: data.coins || [], error: null }))
        .catch((err) => {
          if (err.name !== 'AbortError') setRemote({ query: trimmed, coins: [], error: err.message });
        });
    }, REMOTE_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, searchesRemote]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || !onLoadMore || loadMoreError || filtering) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onLoadMore();
      },
      { root: scrollRef.current, rootMargin: '200px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, onLoadMore, loadMoreError, coins.length, filtering]);

  if (error && !coins.length) {
    return <div className="watchlist watchlist--error">Unable to load coins. {error}</div>;
  }

  if (loading && !coins.length) {
    return <div className="chart-status">Loading coins…</div>;
  }

  const localMatches = filtering ? coins.filter((coin) => matchesWatchlistQuery(coin, query)) : coins;
  const remoteReady = searchesRemote && remote.query === trimmed;
  const remoteSearching = searchesRemote && !remoteReady;
  const localIds = new Set(localMatches.map((c) => c.id));
  const remoteExtras = remoteReady ? remote.coins.filter((c) => !localIds.has(c.id)) : [];
  const visible = [...localMatches, ...remoteExtras];

  let filterNote = null;
  if (remoteSearching) filterNote = 'Searching all CoinGecko coins…';
  else if (!searchesRemote) filterNote = 'Type 2+ characters to search all coins.';
  else if (remoteExtras.length) {
    filterNote = `Includes ${remoteExtras.length} match${remoteExtras.length === 1 ? '' : 'es'} beyond the loaded list.`;
  } else if (remote.error && visible.length) filterNote = 'Showing loaded coins only. Searching all coins failed.';

  return (
    <>
      <WatchlistFilter
        value={query}
        onChange={setQuery}
        placeholder="Filter or search all coins"
        shown={visible.length}
        total={remoteExtras.length ? null : coins.length}
      />
      <div className="watchlist-scroll watchlist-scroll--tall" ref={scrollRef}>
        <table className="watchlist watchlist--ranked">
          <thead>
            <tr>
              <th aria-label="Favorite" />
              <th className="watchlist__num">#</th>
              <th>Coin</th>
              <th className="watchlist__num">Price</th>
              <th className="watchlist__num">24h</th>
            </tr>
          </thead>
          <tbody>
            {!visible.length && !remoteSearching && (
              <tr>
                <td colSpan={5} className="watchlist__empty">
                  {remoteReady && remote.error
                    ? `No loaded coins match “${trimmed}”, and searching all coins failed. ${remote.error}`
                    : `No coins match “${trimmed}”.`}
                </td>
              </tr>
            )}
            {visible.map((coin) => {
              const hasChange = typeof coin.changePercent === 'number';
              const changeDirection = hasChange ? (coin.changePercent >= 0 ? 'up' : 'down') : null;
              const rank = coin.marketCapRank;

              return (
                <tr
                  key={coin.id}
                  className={`watchlist__row${coin.id === selectedId ? ' selected' : ''}`}
                  onClick={() => onSelect(coin.id, coin)}
                  onKeyDown={(e) => handleRowKeyDown(e, () => onSelect(coin.id, coin))}
                  tabIndex={0}
                  aria-current={coin.id === selectedId ? 'true' : undefined}
                >
                  <td><FavoriteButton item={coin} /></td>
                  <td className="watchlist__num">
                    <span
                      className={`watchlist__rank${rank && rank <= 3 ? ' watchlist__rank--top' : ''}`}
                      title={rank ? `Market cap rank #${rank.toLocaleString()}` : undefined}
                    >
                      {formatRank(rank)}
                    </span>
                  </td>
                  <td>
                    <div className="watchlist__name" title={coin.label}>{coin.label}</div>
                    <div className="watchlist__symbol">{coin.symbolLabel}</div>
                  </td>
                  <td className="watchlist__num watchlist__price">{formatCurrency(coin.price, coin.currency)}</td>
                  <td className="watchlist__num">
                    <ChangePill value={hasChange ? coin.changePercent : null} direction={changeDirection} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtering ? (
          filterNote && <div className="watchlist__more">{filterNote}</div>
        ) : (
          <>
            {(hasMore || loadMoreError) && (
              <div className="watchlist__more" ref={sentinelRef}>
                {loadMoreError ? (
                  <>
                    Couldn't load more coins.{' '}
                    <button type="button" className="watchlist__retry" onClick={onLoadMore}>Retry</button>
                  </>
                ) : loadingMore ? (
                  'Loading more coins…'
                ) : (
                  <button type="button" className="watchlist__retry" onClick={onLoadMore}>Load more</button>
                )}
              </div>
            )}
            {!hasMore && !loadMoreError && coins.length > 100 && (
              <div className="watchlist__more">All {coins.length.toLocaleString()} coins loaded.</div>
            )}
          </>
        )}
      </div>
    </>
  );
}
