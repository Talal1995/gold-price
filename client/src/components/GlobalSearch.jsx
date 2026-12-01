import { useEffect, useId, useRef, useState } from 'react';
import { searchInstruments } from '../api';
import { useFavoritesContext } from '../context/FavoritesContext';
import FavoriteButton from './FavoriteButton';

const DEBOUNCE_MS = 250;

const TYPE_LABELS = {
  metal: 'Metals',
  stock: 'Stocks',
  index: 'Indices',
  etf: 'ETFs',
  crypto: 'Crypto',
};
const TYPE_ORDER = ['metal', 'stock', 'index', 'etf', 'crypto'];

// Global quote search + instrument picker. With an empty query the dropdown
// lists popular instruments; typing searches metals, stocks/ETFs/indices and
// crypto. Cmd/Ctrl+K or "/" focuses the box.
export default function GlobalSearch({ onPick }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);
  const rootRef = useRef(null);
  const listId = useId();
  const favorites = useFavoritesContext();

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(
      () => {
        searchInstruments(query.trim())
          .then((data) => {
            if (cancelled) return;
            setResults(data);
            setError(null);
            setActiveIndex(0);
          })
          .catch((err) => {
            if (!cancelled) setError(err.message);
          })
          .finally(() => {
            if (!cancelled) setLoading(false);
          });
      },
      query.trim() ? DEBOUNCE_MS : 0
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open]);

  useEffect(() => {
    const onKeyDown = (event) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || event.target.isContentEditable;
      if ((event.key === 'k' && (event.metaKey || event.ctrlKey)) || (event.key === '/' && !typing)) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  // Group by asset class while keeping a flat index for keyboard navigation.
  // With an empty query, signed-in users see their favorites first.
  const trimmed = query.trim();
  const groups = [
    ...(!trimmed && favorites.items.length
      ? [{ key: 'favorites', label: 'Favorites', items: favorites.items }]
      : []),
    ...TYPE_ORDER.map((type) => ({
      key: type,
      label: trimmed ? TYPE_LABELS[type] : `Popular · ${TYPE_LABELS[type]}`,
      items: results.filter((r) => r.type === type),
    })),
  ]
    .filter((g) => g.items.length > 0)
    .map((g, i, all) => ({
      ...g,
      start: all.slice(0, i).reduce((sum, prev) => sum + prev.items.length, 0),
    }));
  const flat = groups.flatMap((g) => g.items);

  const choose = (item) => {
    onPick(item);
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
  };

  const onInputKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (flat.length ? (i + 1) % flat.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => (flat.length ? (i - 1 + flat.length) % flat.length : 0));
    } else if (event.key === 'Enter' && open && flat[activeIndex]) {
      event.preventDefault();
      choose(flat[activeIndex]);
    } else if (event.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  const activeId = flat[activeIndex] ? `${listId}-${activeIndex}` : undefined;

  return (
    <div className="global-search" ref={rootRef}>
      <input
        ref={inputRef}
        type="search"
        className="global-search__input"
        placeholder="Search gold, AAPL, bitcoin…  ( / )"
        aria-label="Search quotes"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? activeId : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onInputKeyDown}
      />
      {open && (
        <div className="global-search__panel" id={listId} role="listbox">
          {error && <div className="global-search__status global-search__status--error">{error}</div>}
          {!error && loading && flat.length === 0 && <div className="global-search__status">Searching…</div>}
          {!error && !loading && flat.length === 0 && (
            <div className="global-search__status">No matches for “{query.trim()}”</div>
          )}
          {groups.map((group) => {
            return (
              <div key={group.key} role="group" aria-label={group.label}>
                <div className="global-search__group">{group.label}</div>
                {group.items.map((item, i) => {
                  const index = group.start + i;
                  return (
                    <div
                      key={`${item.type}:${item.id}`}
                      id={`${listId}-${index}`}
                      role="option"
                      aria-selected={index === activeIndex}
                      className={`global-search__option${index === activeIndex ? ' is-active' : ''}`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => choose(item)}
                    >
                      <span className="global-search__symbol">{item.symbolLabel}</span>
                      <span className="global-search__label">{item.label}</span>
                      {item.exchange && <span className="global-search__exchange">{item.exchange}</span>}
                      <FavoriteButton item={item} />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
