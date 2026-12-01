import { useEffect, useState } from 'react';
import { fetchCryptoCandles, fetchCryptoHistory } from '../api';
import PriceTicker from './PriceTicker';
import RangeSelector from './RangeSelector';
import PriceChart from './PriceChart';

// Unlike InstrumentPanel, this does NOT poll its own live-price endpoint:
// the parent CryptoPage already polls /api/crypto/list once for the whole
// watchlist (which includes live price/change per coin), so we just reuse
// that data here to avoid doubling up on CoinGecko's free-tier rate limit.
export default function CryptoDetailPanel({ coinId: coinIdProp, coin, defaultRange = '1d', onRefresh }) {
  const coinId = coinIdProp ?? coin?.id ?? null;
  const [range, setRange] = useState(defaultRange);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [history, setHistory] = useState({ points: [], currency: 'USD' });
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(null);
  const [candlesResponse, setCandlesResponse] = useState({ key: null, candles: [], error: null });
  const [chartType, setChartType] = useState('line');
  const candlesKey = `${coinId || ''}:${range}`;
  const candlesReady = candlesResponse.key === candlesKey;
  const candles = candlesReady ? candlesResponse.candles : [];
  const candlesLoading = chartType === 'candles' && Boolean(coinId) && !candlesReady;
  const candlesError = candlesReady ? candlesResponse.error : null;

  useEffect(() => {
    if (!coinId) return undefined;
    let cancelled = false;
    setHistoryLoading(true);
    setHistoryError(null);

    fetchCryptoHistory(coinId, range)
      .then((data) => {
        if (cancelled) return;
        setHistory({ points: data.points || [], currency: data.currency || 'USD', source: data.source || null });
      })
      .catch((err) => {
        if (cancelled) return;
        setHistoryError(err.message);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [coinId, range, refreshNonce]);

  useEffect(() => {
    if (chartType !== 'candles' || !coinId || candlesResponse.key === candlesKey) return undefined;

    let cancelled = false;

    fetchCryptoCandles(coinId, range)
      .then((data) => {
        if (!cancelled) {
          setCandlesResponse({ key: candlesKey, candles: data.candles || [], error: null });
        }
      })
      .catch((err) => {
        if (!cancelled) setCandlesResponse({ key: candlesKey, candles: [], error: err.message });
      });

    return () => {
      cancelled = true;
    };
  }, [coinId, range, chartType, candlesKey, candlesResponse.key]);

  if (!coinId) return null;

  const handleRefresh = onRefresh
    ? async () => {
        setRefreshing(true);
        setRefreshNonce((n) => n + 1);
        // Drop cached candles so candle mode refetches too.
        setCandlesResponse({ key: null, candles: [], error: null });
        try {
          await onRefresh();
        } finally {
          setRefreshing(false);
        }
      }
    : undefined;

  return (
    <section className="chart-card">
      <PriceTicker data={coin} previousPrice={null} loading={!coin} error={null} onRefresh={handleRefresh} refreshing={refreshing} />
      <RangeSelector selected={range} onSelect={setRange} disabled={historyLoading} />
      <PriceChart
        points={history.points}
        candles={candles}
        range={range}
        currency={history.currency}
        loading={historyLoading}
        error={historyError}
        candlesLoading={candlesLoading}
        candlesError={candlesError}
        chartType={chartType}
        onChartTypeChange={setChartType}
        historySource={history.source}
        spot={coin && { label: 'Last price', value: coin.price, source: coin.source }}
        subject={coin?.symbolLabel}
      />
    </section>
  );
}
