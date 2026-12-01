export default function ChangePill({ value, direction }) {
  if (typeof value !== 'number') return <span className="watchlist__change watchlist__change--none">—</span>;
  return (
    <span className={`watchlist__change watchlist__change--${direction}`}>
      {value >= 0 ? '▲' : '▼'} {Math.abs(value).toFixed(2)}%
    </span>
  );
}
