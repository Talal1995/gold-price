import { TIME_RANGES } from '../api';

// Placeholder that occupies the same footprint as the rendered chart + legend,
// so the card doesn't collapse or jump while history loads.
export default function ChartSkeleton({ range, subject, chartType = 'line' }) {
  const rangeLabel = TIME_RANGES.find((r) => r.key === range)?.label;
  const what = chartType === 'candles' ? 'candles' : 'chart';
  const message = `Loading ${rangeLabel ? `${rangeLabel} ` : ''}${what}${subject ? ` · ${subject}` : ''}`;

  return (
    <div className="chart-skeleton" role="status" aria-live="polite" aria-busy="true">
      <div className="chart-skeleton__plot">
        <svg className="chart-skeleton__art" viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden="true">
          {[20, 60, 100, 140].map((y) => (
            <line key={y} x1="0" x2="400" y1={y} y2={y} className="chart-skeleton__grid" />
          ))}
          <path
            className="chart-skeleton__line"
            d="M0 118 C 30 112, 45 96, 70 100 S 110 128, 140 106 S 185 62, 215 74 S 260 112, 290 88 S 340 40, 370 52 S 395 46, 400 44"
          />
        </svg>
        <div className="chart-skeleton__progress">
          <span className="chart-skeleton__spinner" aria-hidden="true" />
          {message}…
        </div>
      </div>
      <div className="chart-skeleton__legend" aria-hidden="true">
        <span className="skeleton-bar" style={{ width: '34%' }} />
        <span className="skeleton-bar" style={{ width: '22%' }} />
      </div>
    </div>
  );
}
