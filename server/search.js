import fetch from 'node-fetch';
import { ALL_INSTRUMENTS, DYNAMIC_PREFIX } from './instruments.js';
import { searchCrypto } from './crypto.js';
import { withCache } from './cache.js';

const YAHOO_SEARCH_URL = 'https://query1.finance.yahoo.com/v1/finance/search';
const YAHOO_HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; GoldPriceApp/1.0)' };
const SEARCH_TTL_MS = 60_000;
const MAX_RESULTS = 20;
const MAX_REMOTE_PER_SOURCE = 8;

const YAHOO_TYPES = { EQUITY: 'stock', ETF: 'etf', INDEX: 'index' };

function toResult({ id, label, symbolLabel, type, exchange = null }) {
  return { id, label, symbolLabel, type, exchange };
}

// Catalog instruments that are always selectable without a network call.
// An empty query returns the metals plus the first few stocks as the
// "popular" picker list.
export function searchCatalog(query, limit = MAX_RESULTS) {
  const q = query.trim().toLowerCase();
  if (!q) {
    const metals = ALL_INSTRUMENTS.filter((i) => i.type === 'metal');
    const others = ALL_INSTRUMENTS.filter((i) => i.type !== 'metal').slice(0, 8);
    return [...metals, ...others].map(toResult);
  }

  const score = (i) => {
    const symbol = i.symbolLabel.toLowerCase();
    const label = i.label.toLowerCase();
    if (symbol === q || i.id === q) return 0;
    if (symbol.startsWith(q)) return 1;
    if (label.startsWith(q)) return 2;
    if (label.includes(q) || symbol.includes(q)) return 3;
    return -1;
  };

  return ALL_INSTRUMENTS.map((i) => ({ i, s: score(i) }))
    .filter(({ s }) => s >= 0)
    .sort((a, b) => a.s - b.s)
    .slice(0, limit)
    .map(({ i }) => toResult(i));
}

async function searchYahoo(query) {
  return withCache(`search:yahoo:${query.toLowerCase()}`, SEARCH_TTL_MS, async () => {
    const url = `${YAHOO_SEARCH_URL}?q=${encodeURIComponent(query)}&quotesCount=${MAX_REMOTE_PER_SOURCE}&newsCount=0`;
    const response = await fetch(url, { headers: YAHOO_HEADERS });
    if (!response.ok) throw new Error(`Yahoo search responded with ${response.status}`);
    const payload = await response.json();
    return (payload.quotes || [])
      .filter((r) => r.symbol && YAHOO_TYPES[r.quoteType])
      .map((r) =>
        toResult({
          id: `${DYNAMIC_PREFIX}${r.symbol}`,
          label: r.shortname || r.longname || r.symbol,
          symbolLabel: r.symbol,
          type: YAHOO_TYPES[r.quoteType],
          exchange: r.exchDisp || r.exchange || null,
        })
      );
  });
}

// Combines the local catalog with Yahoo Finance (stocks/ETFs/indices) and
// CoinGecko (crypto) search. Remote sources fail independently so one
// upstream hiccup never blanks the whole result list.
export async function searchMarkets(query) {
  const q = query.trim().slice(0, 40);
  const catalog = searchCatalog(q);
  if (!q) return catalog;

  const [yahoo, crypto] = await Promise.allSettled([searchYahoo(q), searchCrypto(q)]);
  const remote = [
    ...(yahoo.status === 'fulfilled' ? yahoo.value : []),
    ...(crypto.status === 'fulfilled'
      ? crypto.value.slice(0, MAX_REMOTE_PER_SOURCE).map(toResult)
      : []),
  ];
  for (const settled of [yahoo, crypto]) {
    if (settled.status === 'rejected') console.error('Search source failed:', settled.reason.message);
  }

  // Yahoo symbols already in the catalog resolve to the catalog entry.
  const catalogSymbols = new Set(catalog.map((r) => r.symbolLabel.toUpperCase()));
  const seen = new Set(catalog.map((r) => r.id));
  const merged = [...catalog];
  for (const r of remote) {
    const duplicate =
      seen.has(r.id) || (r.type !== 'crypto' && catalogSymbols.has(r.symbolLabel.toUpperCase()));
    if (duplicate) continue;
    seen.add(r.id);
    merged.push(r);
  }
  return merged.slice(0, MAX_RESULTS);
}
