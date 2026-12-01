export default function WatchlistFilter({ value, onChange, placeholder, shown, total }) {
  return (
    <div className="watchlist-filter">
      <svg className="watchlist-filter__icon" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M10.5 10.5 14 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        className="watchlist-filter__input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') onChange(''); }}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      {value && (
        <>
          <span className="watchlist-filter__count" aria-live="polite">
          {total == null ? `${shown} found` : `${shown}/${total}`}
        </span>
          <button type="button" className="watchlist-filter__clear" onClick={() => onChange('')} aria-label="Clear filter">×</button>
        </>
      )}
    </div>
  );
}
