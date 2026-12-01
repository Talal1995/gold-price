// Ordered list of selectable chart timeframes, matching the server's
// supported `range` values in server/index.js (RANGE_CONFIG).
export const TIME_RANGES = [
  { key: '1h', label: '1H', description: '1 hour' },
  { key: '1d', label: '1D', description: '1 day' },
  { key: '1w', label: '1W', description: '1 week' },
  { key: '1m', label: '1M', description: '1 month' },
  { key: '6m', label: '6M', description: '6 months' },
  { key: '1y', label: '1Y', description: '1 year' },
  { key: '5y', label: '5Y', description: '5 years' },
];

async function getJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error || `Request to ${url} failed with ${response.status}`);
  }
  return data;
}

export function fetchInstruments() {
  return getJson('/api/instruments');
}

export function searchInstruments(query) {
  return getJson(`/api/search?q=${encodeURIComponent(query)}`);
}

async function authedJson(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error || `Request to ${url} failed with ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export function fetchFavorites(token) {
  return authedJson('/api/favorites', token);
}

export function verifySession(token) {
  return authedJson('/api/auth/verify', token);
}

export async function logoutSession(token) {
  const response = await fetch('/api/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok && response.status !== 401) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `Logout failed with ${response.status}`);
  }
}

export function saveFavorites(token, items) {
  return authedJson('/api/favorites', token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
}

export function fetchLivePrice(id) {
  return getJson(`/api/price/live?id=${encodeURIComponent(id)}`);
}

export function fetchMetalChange(id) {
  return getJson(`/api/price/metal-change?id=${encodeURIComponent(id)}`);
}

export function fetchLivePriceBatch(ids) {
  return getJson(`/api/price/live-batch?ids=${encodeURIComponent(ids.join(','))}`);
}

export function fetchTopMovers(type) {
  return getJson(`/api/movers?type=${encodeURIComponent(type)}`);
}

export function fetchMarketSummary() {
  return getJson('/api/market/summary');
}

export function fetchPriceHistory(id, range) {
  return getJson(`/api/price/history?id=${encodeURIComponent(id)}&range=${encodeURIComponent(range)}`);
}

export function fetchCryptoList() {
  return getJson('/api/crypto/list');
}

export function fetchCryptoMarkets(page, category = '') {
  const params = new URLSearchParams({ page });
  if (category) params.set('category', category);
  return getJson(`/api/crypto/markets?${params}`);
}

export function searchCryptoMarkets(query, { signal } = {}) {
  return getJson(`/api/crypto/search?q=${encodeURIComponent(query)}`, { signal });
}

export function fetchCryptoLive(id) {
  return getJson(`/api/crypto/live?id=${encodeURIComponent(id)}`);
}

export function fetchCryptoQuotes(ids) {
  return getJson(`/api/crypto/quotes?ids=${encodeURIComponent(ids.join(','))}`);
}

export function fetchCryptoHistory(id, range) {
  return getJson(`/api/crypto/history?id=${encodeURIComponent(id)}&range=${encodeURIComponent(range)}`);
}

export function fetchCryptoCandles(id, range) {
  return getJson(`/api/crypto/candles?id=${encodeURIComponent(id)}&range=${encodeURIComponent(range)}`);
}

export function askMarketAssistant(assetType, assetId, messages) {
  return fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ assetType, assetId, messages }),
  }).then(async (response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Request failed with ${response.status}`);
    return data;
  });
}
