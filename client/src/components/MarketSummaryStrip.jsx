import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchMarketSummary } from '../api';
import { formatCurrency } from '../utils/format';

const POLL_MS = 30000;

const timeOf = (iso, withSeconds = false) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', ...(withSeconds && { second: '2-digit' }) });

function Change({ value }) {
  if (!Number.isFinite(value)) return <span className="market-strip__change">—</span>;
  const dir = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
  return (
    <span className={`market-strip__change market-strip__change--${dir}`}>
      {dir === 'up' ? '▲' : dir === 'down' ? '▼' : ''}
      {Math.abs(value).toFixed(2)}%
    </span>
  );
}

function sessionDetail(market) {
  if (market.closesAt) return `Closes ${timeOf(market.closesAt)}`;
  if (market.opensAt) return `Opens ${timeOf(market.opensAt)}`;
  return market.status === 'post' ? 'Extended trading' : 'Next session pending';
}

export default function MarketSummaryStrip({ onOpenMetals }) {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const mountedRef = useRef(true);

  const load = useCallback(async () => {
    try {
      const data = await fetchMarketSummary();
      if (!mountedRef.current) return;
      setSummary(data);
      setError(null);
    } catch (err) {
      if (mountedRef.current) setError(err.message);
    }
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      if (mountedRef.current) setRefreshing(false);
    }
  }, [load]);

  useEffect(() => {
    mountedRef.current = true;
    load();
    const id = setInterval(() => {
      if (!document.hidden) load();
    }, POLL_MS);
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      mountedRef.current = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  if (!summary) {
    return (
      <div className="market-strip-scroll">
        <div className="market-strip" aria-busy="true" aria-label="Market summary">
          {error ? (
            <div className="market-strip__item market-strip__item--error">
              Market summary unavailable.
              <button type="button" className="market-strip__refresh" onClick={refresh} disabled={refreshing}>
                Retry
              </button>
            </div>
          ) : (
            [0, 1, 2, 3, 4].map((i) => <div key={i} className="market-strip__item market-strip__item--placeholder" />)
          )}
        </div>
        <span className="horizontal-swipe-hint" aria-hidden="true">Swipe ↔</span>
      </div>
    );
  }

  const { market, usd, metals } = summary;

  return (
    <div className="market-strip-scroll">
      <div className="market-strip" role="region" aria-label="Market summary">
        {market && (
          <div className={`market-strip__item market-strip__session market-strip__session--${market.status}`}>
            <span className="market-strip__kicker">
              <span className="market-strip__dot" aria-hidden="true" />
              {market.exchange}
            </span>
            <span className="market-strip__value">{market.label}</span>
            <span className="market-strip__sub">{sessionDetail(market)}</span>
          </div>
        )}

        {usd.length > 0 && (
          <div className="market-strip__item market-strip__usd">
            <span className="market-strip__kicker">USD</span>
            {usd.map((q) => (
              <span key={q.id} className="market-strip__pair" title={q.label}>
                <span className="market-strip__symbol">{q.symbolLabel}</span>
                <span className="market-strip__value">{q.price?.toFixed(q.decimals)}</span>
                <span className="market-strip__source">{q.id === 'dxy' ? 'Index' : 'Spot'}</span>
                <Change value={q.changePercent} />
              </span>
            ))}
          </div>
        )}

        {metals.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`market-strip__item market-strip__metal market-strip__metal--${m.id}`}
            onClick={onOpenMetals}
            title={`${m.label} spot (${m.symbolLabel}) · day change from futures — open Metals`}
          >
            <span className="market-strip__kicker">{m.label} <span className="market-strip__source">Spot</span></span>
            <span className="market-strip__pair">
              <span className="market-strip__value">{formatCurrency(m.price, m.currency)}</span>
              <Change value={m.changePercent} />
            </span>
            {Number.isFinite(m.changePercent) && <span className="market-strip__source">Change: futures</span>}
          </button>
        ))}

        <div className={`market-strip__item market-strip__updated${error ? ' market-strip__updated--error' : ''}`}>
          <span className="market-strip__kicker">{error ? 'Update failed' : 'Last refresh'}</span>
          <span className="market-strip__pair">
            <span className="market-strip__value">{timeOf(summary.generatedAt, true)}</span>
            <button
              type="button"
              className={`market-strip__refresh${refreshing ? ' is-spinning' : ''}`}
              onClick={refresh}
              disabled={refreshing}
              aria-label="Refresh market summary"
              title={error ? `Showing earlier data. ${error}` : 'Refresh market summary'}
            >
              ↻
            </button>
          </span>
        </div>
      </div>
      <span className="horizontal-swipe-hint" aria-hidden="true">Swipe ↔</span>
    </div>
  );
}
