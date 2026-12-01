import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchCryptoLive, fetchCryptoMarkets } from '../api';
import CryptoWatchlist from '../components/CryptoWatchlist';
import CryptoDetailPanel from '../components/CryptoDetailPanel';
import TopMovers from '../components/TopMovers';
import { revealOnSingleColumn } from '../utils/reveal';

// The markets endpoint returns live quotes alongside each coin, so polling
// page 1 keeps the top of the list fresh. Deeper pages are loaded on scroll
// and only refreshed for the coin that's currently selected.
const LIST_POLL_MS = 30000;

function mergeById(current, incoming) {
  const fresh = new Map(incoming.map((c) => [c.id, c]));
  const merged = current.map((c) => fresh.get(c.id) ?? c);
  const seen = new Set(merged.map((c) => c.id));
  return [...merged, ...incoming.filter((c) => !seen.has(c.id))];
}

export default function CryptoPage() {
  const [coins, setCoins] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  // Live quote for a selected coin that isn't on page 1 (e.g. picked from
  // Top movers or deep in the list), so its price keeps updating too.
  const [selectedQuote, setSelectedQuote] = useState(null);
  const [selectedPreview, setSelectedPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(null);
  const mountedRef = useRef(true);
  const nextPageRef = useRef(2);
  const loadingMoreRef = useRef(false);
  const firstPageIdsRef = useRef(new Set());
  const selectedIdRef = useRef(null);
  const chartRef = useRef(null);

  const refreshSelected = useCallback(async (id) => {
    if (!id || firstPageIdsRef.current.has(id)) return;
    try {
      const quote = await fetchCryptoLive(id);
      if (mountedRef.current && selectedIdRef.current === id) setSelectedQuote(quote);
    } catch {
      // Keep showing the last known quote; the next poll retries.
    }
  }, []);

  const poll = useCallback(async () => {
    try {
      const { coins: firstPage, hasMore: more } = await fetchCryptoMarkets(1);
      if (!mountedRef.current) return;
      firstPageIdsRef.current = new Set(firstPage.map((c) => c.id));
      setCoins((current) => (current.length ? mergeById(current, firstPage) : firstPage));
      setHasMore((current) => current || more);
      setSelectedId((current) => current ?? firstPage[0]?.id ?? null);
      setError(null);
    } catch (err) {
      if (mountedRef.current) setError(err.message);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
    await refreshSelected(selectedIdRef.current);
  }, [refreshSelected]);

  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const { coins: page, hasMore: more } = await fetchCryptoMarkets(nextPageRef.current);
      if (!mountedRef.current) return;
      nextPageRef.current += 1;
      setCoins((current) => mergeById(current, page));
      setHasMore(more);
    } catch (err) {
      if (mountedRef.current) setLoadMoreError(err.message);
    } finally {
      loadingMoreRef.current = false;
      if (mountedRef.current) setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    poll();
    const intervalId = setInterval(poll, LIST_POLL_MS);
    return () => {
      mountedRef.current = false;
      clearInterval(intervalId);
    };
  }, [poll]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const handleSelect = useCallback((id, preview = null) => {
    selectedIdRef.current = id;
    setSelectedId(id);
    setSelectedQuote(null);
    setSelectedPreview(preview?.id === id ? preview : null);
    refreshSelected(id);
    revealOnSingleColumn(chartRef.current);
  }, [refreshSelected]);

  // The preview (the row/chip that was clicked) keeps the panel populated for
  // coins outside the loaded list until their live quote arrives.
  const selectedCoin =
    (selectedQuote?.id === selectedId ? selectedQuote : null) ??
    coins.find((c) => c.id === selectedId) ??
    (selectedPreview?.id === selectedId ? selectedPreview : null);

  return (
    <>
    <TopMovers type="crypto" selectedId={selectedId} onSelect={handleSelect} />
    <div className="stocks-layout">
      <aside className="stocks-layout__watchlist">
        <h2 className="chart-card__title">All coins by market cap</h2>
        <CryptoWatchlist
          coins={coins}
          selectedId={selectedId}
          onSelect={handleSelect}
          loading={loading}
          error={error}
          hasMore={hasMore}
          loadingMore={loadingMore}
          loadMoreError={loadMoreError}
          onLoadMore={loadMore}
        />
        <p className="watchlist__note">
          Historical charts for crypto are limited to the last 365 days by CoinGecko's free public
          API, so "5Y" shows the same 1-year window as "1Y".
        </p>
      </aside>
      {selectedId && (
        <div className="stocks-layout__chart" ref={chartRef}>
          <CryptoDetailPanel coinId={selectedId} coin={selectedCoin} defaultRange="1d" onRefresh={poll} />
        </div>
      )}
    </div>
    </>
  );
}
