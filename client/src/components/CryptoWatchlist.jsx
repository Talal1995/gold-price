import { useEffect, useRef, useState } from 'react';
import { fetchCryptoMarkets, fetchCryptoQuotes, searchCryptoMarkets } from '../api';
import { useFavoritesContext } from '../context/FavoritesContext';
import { formatCurrency } from '../utils/format';
import { handleRowKeyDown, matchesWatchlistQuery } from '../utils/watchlistFilter';
import ChangePill from './ChangePill';
import FavoriteButton from './FavoriteButton';
import WatchlistFilter from './WatchlistFilter';

const REMOTE_MIN_CHARS = 2;
const REMOTE_DEBOUNCE_MS = 350;
const FILTERS = [
  ['all', 'All coins'],
  ['top', 'Top 20'],
  ['stablecoins', 'Stablecoins'],
  ['decentralized-finance-defi', 'DeFi'],
  ['layer-1', 'Layer 1'],
  ['favorites', 'Favorites'],
];
const CATEGORIES = new Set(['stablecoins', 'decentralized-finance-defi', 'layer-1']);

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
  const [filter, setFilter] = useState('all');
  const [categoryData, setCategoryData] = useState(null);
  const [categoryRetry, setCategoryRetry] = useState(0);
  const [favoriteData, setFavoriteData] = useState(null);
  const { enabled, ready: favoritesReady, loading: favoritesLoading, items } = useFavoritesContext();
  const favoriteIds = items.filter((item) => item.type === 'crypto').map((item) => item.id);
  const favoritesKey = JSON.stringify(favoriteIds);
  const categoryRequest = useRef(0);
  const categoryLoading = useRef(false);
  const [remote, setRemote] = useState({ query: '', coins: [], error: null });
  const trimmed = query.trim();
  const filtering = trimmed !== '';
  const searchesRemote = filter === 'all' && trimmed.length >= REMOTE_MIN_CHARS;

  useEffect(() => {
    const request = ++categoryRequest.current;
    categoryLoading.current = false;
    if (!CATEGORIES.has(filter)) return undefined;
    categoryLoading.current = true;
    fetchCryptoMarkets(1, filter)
      .then((data) => {
        if (categoryRequest.current === request) {
          setCategoryData({ filter, ...data, loadingMore: false, error: null });
        }
      })
      .catch((err) => {
        if (categoryRequest.current === request) {
          setCategoryData({ filter, coins: [], hasMore: false, error: err.message });
        }
      })
      .finally(() => {
        if (categoryRequest.current === request) categoryLoading.current = false;
      });
    return () => { categoryRequest.current += 1; };
  }, [filter, categoryRetry]);

  useEffect(() => {
    if (filter !== 'favorites' || !enabled) return undefined;
    const ids = JSON.parse(favoritesKey);
    if (!ids.length) return undefined;
    let active = true;
    const load = () => fetchCryptoQuotes(ids)
      .then((quotes) => {
        if (active) setFavoriteData({ key: favoritesKey, quotes, failed: quotes.length < ids.length });
      })
      .catch(() => {
        if (active) setFavoriteData((previous) => ({
          key: favoritesKey, quotes: previous?.key === favoritesKey ? previous.quotes : [], failed: true,
        }));
      });
    load();
    const interval = setInterval(load, 30000);
    return () => { active = false; clearInterval(interval); };
  }, [filter, enabled, favoritesKey]);

  const loadCategoryMore = async () => {
    if (!categoryData || categoryData.filter !== filter || categoryLoading.current) return;
    const request = categoryRequest.current;
    categoryLoading.current = true;
    setCategoryData((current) => ({ ...current, loadingMore: true, error: null }));
    try {
      const data = await fetchCryptoMarkets(categoryData.page + 1, filter);
      if (categoryRequest.current !== request) return;
      setCategoryData((current) => {
        const ids = new Set(current.coins.map((coin) => coin.id));
        return { ...data, filter, coins: [...current.coins, ...data.coins.filter((coin) => !ids.has(coin.id))], loadingMore: false, error: null };
      });
    } catch (err) {
      if (categoryRequest.current === request) {
        setCategoryData((current) => ({ ...current, loadingMore: false, error: err.message }));
      }
    } finally {
      if (categoryRequest.current === request) categoryLoading.current = false;
    }
  };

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
    if (!sentinel || filter !== 'all' || !hasMore || !onLoadMore || loadMoreError || filtering) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onLoadMore();
      },
      { root: scrollRef.current, rootMargin: '200px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [filter, hasMore, onLoadMore, loadMoreError, coins.length, filtering]);

  const category = CATEGORIES.has(filter);
  const categoryReady = categoryData?.filter === filter;
  const favoriteReady = favoriteData?.key === favoritesKey;
  const savedCoins = items.filter((item) => item.type === 'crypto');
  const favoriteQuotes = new Map((favoriteReady ? favoriteData.quotes : []).map((coin) => [coin.id, coin]));
  const loadedCoins = new Map(coins.map((coin) => [coin.id, coin]));
  const source = category ? (categoryReady ? categoryData.coins : [])
    : filter === 'top' ? coins.filter((coin) => coin.marketCapRank != null && coin.marketCapRank <= 20)
      : filter === 'favorites' ? savedCoins.map((coin) => favoriteQuotes.get(coin.id) ?? loadedCoins.get(coin.id) ?? coin)
        : coins;
  const waiting = category ? !categoryReady
    : filter === 'favorites' ? favoritesLoading || (enabled && savedCoins.length > 0 && !favoriteReady)
      : loading && !coins.length;
  const sourceError = category ? (categoryReady && !source.length ? categoryData.error : null)
    : filter === 'favorites' ? null : (!coins.length && error);
  const localMatches = filtering ? source.filter((coin) => matchesWatchlistQuery(coin, query)) : source;
  const remoteReady = searchesRemote && remote.query === trimmed;
  const remoteSearching = searchesRemote && !remoteReady;
  const localIds = new Set(localMatches.map((c) => c.id));
  const remoteExtras = remoteReady ? remote.coins.filter((c) => !localIds.has(c.id)) : [];
  const visible = [...localMatches, ...remoteExtras];

  let filterNote = null;
  if (remoteSearching) filterNote = 'Searching all CoinGecko coins…';
  else if (filter === 'all' && !searchesRemote) filterNote = 'Type 2+ characters to search all coins.';
  else if (category) filterNote = 'Searching loaded category coins. Load more to search further.';
  else if (remoteExtras.length) {
    filterNote = `Includes ${remoteExtras.length} match${remoteExtras.length === 1 ? '' : 'es'} beyond the loaded list.`;
  } else if (remote.error && visible.length) filterNote = 'Showing loaded coins only. Searching all coins failed.';

  return (
    <>
      <div className="crypto-filters" role="group" aria-label="Filter cryptocurrencies">
        {FILTERS.map(([key, label]) => (
          <button key={key} type="button" className={`crypto-filters__button${filter === key ? ' active' : ''}`}
            aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
        ))}
      </div>
      <WatchlistFilter
        value={query}
        onChange={setQuery}
        placeholder={filter === 'all' ? 'Filter or search all coins' : 'Filter shown coins'}
        shown={visible.length}
        total={remoteExtras.length ? null : source.length}
      />
      {waiting ? (
        <div className="watchlist-skeleton" role="status" aria-label="Loading coins">
          {[0, 1, 2, 3, 4, 5, 6].map((row) => (
            <div className="watchlist-skeleton__row" key={row} aria-hidden="true">
              <span className="skeleton-bar" /><span className="skeleton-bar" /><span className="skeleton-bar" /><span className="skeleton-bar" />
            </div>
          ))}
          <span className="visually-hidden">Loading coins…</span>
        </div>
      ) : sourceError ? (
        <div className="watchlist watchlist--error">Unable to load coins. {sourceError}
          {category && <button type="button" className="watchlist__retry" onClick={() => { setCategoryData(null); setCategoryRetry((n) => n + 1); }}>Retry</button>}
        </div>
      ) : filter === 'favorites' && !enabled ? (
        <p className="watchlist__note">Log in to see your favorite coins.</p>
      ) : filter === 'favorites' && !favoritesReady ? (
        <p className="watchlist__note">Watchlist unavailable.</p>
      ) : (
      <>
      {filter === 'favorites' && favoriteReady && favoriteData.failed > 0 && (
        <p className="watchlist__note" role="status">Some favorite quotes could not be refreshed. Showing available data; retrying automatically.</p>
      )}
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
                    : filtering ? `No coins match “${trimmed}”.`
                      : filter === 'favorites' ? 'No favorite coins yet.' : 'No coins found.'}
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
        {filtering && filterNote && <div className="watchlist__more">{filterNote}</div>}
        {category && categoryReady && (categoryData.hasMore || categoryData.error) && (
          <div className="watchlist__more">
            {categoryData.error && <>Couldn't load more coins. {categoryData.error} </>}
            <button type="button" className="watchlist__retry" onClick={loadCategoryMore} disabled={categoryData.loadingMore}>
              {categoryData.loadingMore ? 'Loading more coins…' : categoryData.error ? 'Retry' : 'Load more'}
            </button>
          </div>
        )}
        {filter === 'all' && !filtering && (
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
      )}
    </>
  );
}
