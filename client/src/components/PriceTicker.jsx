import { useEffect, useState } from 'react';
import { formatCurrency } from '../utils/format';
import { formatAge, getStaleness } from '../utils/staleness';

const AGE_TICK_MS = 30000;

function RefreshButton({ onRefresh, refreshing }) {
  if (!onRefresh) return null;
  return (
    <button
      type="button"
      className={`refresh-btn${refreshing ? ' refresh-btn--spinning' : ''}`}
      onClick={onRefresh}
      disabled={refreshing}
      aria-label="Refresh price"
      title="Refresh price"
    >
      <span className="refresh-btn__icon" aria-hidden="true">↻</span>
      {refreshing ? 'Refreshing…' : 'Refresh'}
    </button>
  );
}

export default function PriceTicker({ data, previousPrice, loading, error, metalChange, metalChangeError, showMetalChange, onRefresh, refreshing = false, placeholder = null }) {
  // Ticks so the stale badge appears even when polling keeps returning the same old timestamp.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), AGE_TICK_MS);
    return () => clearInterval(id);
  }, []);

  if (error) {
    return (
      <div className="price-ticker price-ticker--error">
        Unable to load the live price. {error}
        <RefreshButton onRefresh={onRefresh} refreshing={refreshing} />
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="price-ticker price-ticker--loading" aria-busy="true">
        <div className="price-ticker__label">
          {placeholder?.label
            ? `${placeholder.label}${placeholder.symbolLabel ? ` (${placeholder.symbolLabel})` : ''}`
            : <span className="skeleton-bar" style={{ width: '40%' }} />}
        </div>
        <span className="skeleton-bar skeleton-bar--value" />
        <span className="skeleton-bar" style={{ width: '28%' }} />
        <span className="visually-hidden">Loading live price…</span>
      </div>
    );
  }

  if (!data) return null;

  // Prefer the server-computed daily change (available for stocks/indices
  // via Yahoo's previousClose); fall back to comparing against the last
  // polled price for instruments that don't expose a previous close
  // (precious metals spot price).
  const tickDirection =
    typeof previousPrice === 'number' && data.price !== previousPrice
      ? data.price > previousPrice
        ? 'up'
        : 'down'
      : null;

  const changeDirection =
    typeof data.changePercent === 'number'
      ? data.changePercent > 0
        ? 'up'
        : data.changePercent < 0
          ? 'down'
          : null
      : tickDirection;

  const updated = data.updatedAt ? new Date(data.updatedAt) : null;
  const { stale, ageMs } = getStaleness(data.updatedAt, data.type, now);

  return (
    <div className="price-ticker">
      <div className="price-ticker__label">
        {data.label} {data.symbolLabel ? `(${data.symbolLabel})` : ''}
      </div>
      <div className={`price-ticker__value${tickDirection ? ` price-ticker__value--${tickDirection}` : ''}`}>
        {formatCurrency(data.price, data.currency)}
      </div>
      {typeof data.changePercent === 'number' && (
        <div className={`price-ticker__change price-ticker__change--${changeDirection}`}>
          {data.changePercent > 0 ? '▲' : '▼'} {Math.abs(data.changePercent).toFixed(2)}% today
        </div>
      )}
      {showMetalChange && (
        <div className={`price-ticker__change${metalChange ? ` price-ticker__change--${metalChange.change > 0 ? 'up' : metalChange.change < 0 ? 'down' : 'flat'}` : ''}`}>
          {metalChangeError ? (
            <>Futures change unavailable: {metalChangeError}</>
          ) : metalChange ? (
            <>
              {metalChange.change > 0 ? '+' : metalChange.change < 0 ? '−' : ''}
              {formatCurrency(Math.abs(metalChange.change), metalChange.currency)}
              {' '}({metalChange.changePercent > 0 ? '+' : metalChange.changePercent < 0 ? '−' : ''}{Math.abs(metalChange.changePercent).toFixed(2)}%)
              {' '}futures vs previous close
            </>
          ) : (
            <>Loading futures change…</>
          )}
        </div>
      )}
      <div className="price-ticker__meta">
        {updated && (
          <span className="price-ticker__updated">
            Last updated {ageMs > 86400000 ? updated.toLocaleString() : updated.toLocaleTimeString()}
          </span>
        )}
        {stale && (
          <span
            className="stale-badge"
            role="status"
            title="The provider's quote timestamp is old — the market may be closed or the feed delayed."
          >
            Stale · {formatAge(ageMs)} old
          </span>
        )}
        <RefreshButton onRefresh={onRefresh} refreshing={refreshing} />
      </div>
    </div>
  );
}
