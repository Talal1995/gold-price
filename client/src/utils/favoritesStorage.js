const STORAGE_PREFIX = 'market_watchlist_v1:';
const VALID_TYPES = new Set(['metal', 'stock', 'index', 'etf', 'crypto']);

export function favoritesStorageKey(email) {
  return STORAGE_PREFIX + email;
}

export function readStoredFavorites(email, storage = localStorage) {
  const raw = storage.getItem(favoritesStorageKey(email));
  if (raw === null) return null;
  const items = JSON.parse(raw);
  if (!Array.isArray(items) || items.length > 100 || items.some((item) =>
    !item || !VALID_TYPES.has(item.type) ||
    !['id', 'label', 'symbolLabel'].every((key) =>
      typeof item[key] === 'string' && item[key].length > 0 && item[key].length <= 120)
  )) {
    throw new Error('Invalid saved watchlist data');
  }
  return items;
}

export function writeStoredFavorites(email, items, storage = localStorage) {
  storage.setItem(favoritesStorageKey(email), JSON.stringify(items));
}
