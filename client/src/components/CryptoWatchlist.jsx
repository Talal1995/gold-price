import { useEffect, useRef } from 'react';
import { formatCurrency } from '../utils/format';
import FavoriteButton from './FavoriteButton';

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

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || !onLoadMore || loadMoreError) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onLoadMore();
      },
      { root: scrollRef.current, rootMargin: '200px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, onLoadMore, loadMoreError, coins.length]);

  if (error && !coins.length) {
    return <div className="watchlist watchlist--error">Unable to load coins. {error}</div>;
  }

  if (loading && !coins.length) {
    return <div className="chart-status">Loading coins…</div>;
  }

  return (
    <div className="watchlist-scroll watchlist-scroll--tall" ref={scrollRef}>
      <table className="watchlist">
        <thead>
          <tr>
            <th aria-label="Favorite" />
            <th>#</th>
            <th>Coin</th>
            <th>Price</th>
            <th>24h</th>
          </tr>
        </thead>
        <tbody>
          {coins.map((coin) => {
            const hasChange = typeof coin.changePercent === 'number';
            const changeDirection = hasChange ? (coin.changePercent >= 0 ? 'up' : 'down') : null;

            return (
              <tr
                key={coin.id}
                className={`watchlist__row${coin.id === selectedId ? ' selected' : ''}`}
                onClick={() => onSelect(coin.id)}
              >
                <td><FavoriteButton item={coin} /></td>
                <td className="watchlist__rank">{coin.marketCapRank ?? '—'}</td>
                <td>
                  <div className="watchlist__name" title={coin.label}>{coin.label}</div>
                  <div className="watchlist__symbol">{coin.symbolLabel}</div>
                </td>
                <td>{formatCurrency(coin.price, coin.currency)}</td>
                <td className={changeDirection ? `watchlist__change--${changeDirection}` : ''}>
                  {hasChange ? `${coin.changePercent >= 0 ? '▲' : '▼'} ${Math.abs(coin.changePercent).toFixed(2)}%` : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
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
    </div>
  );
}
