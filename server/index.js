import express from 'express';
import cors from 'cors';
import fetch from 'node-fetch';
import path from 'path';
import { fileURLToPath } from 'url';
import { existsSync } from 'fs';
import { ALL_INSTRUMENTS, STOCKS, findInstrument } from './instruments.js';
import {
  getCryptoWatchlist,
  getCryptoMarketsPage,
  MARKETS_MAX_PAGE,
  MARKET_CATEGORIES,
  getCryptoLive,
  getCryptoQuotes,
  getCryptoHistory,
  getCryptoCandles,
  searchCryptoMarkets,
} from './crypto.js';
import { withCache } from './cache.js';
import { createChatRouter } from './chat.js';
import { searchMarkets } from './search.js';
import { getFavorites, setFavorites, sanitizeFavorites, MAX_FAVORITES } from './favorites.js';
import { rankMovers, toMover } from './movers.js';
import { marketStatusFromPeriod } from './marketStatus.js';
import { createSessionStore } from './sessions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// Demo user credentials
const DEMO_USER = {
  email: 'talal@gmail.com',
  password: 'm12341234',
};

const sessions = createSessionStore();

// Authentication endpoints
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  if (email !== DEMO_USER.email || password !== DEMO_USER.password) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  try {
    const token = await sessions.create(email);
    res.json({ email, token });
  } catch (err) {
    console.error('Failed to create session:', err.message);
    res.status(500).json({ error: 'Unable to save the sign-in session' });
  }
});

async function requireAuth(req, res, next) {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return res.status(401).json({ error: 'Invalid or expired token' });
  try {
    const session = await sessions.get(token);
    if (!session) return res.status(401).json({ error: 'Invalid or expired token' });
    req.user = session;
    req.sessionToken = token;
    next();
  } catch (err) {
    console.error('Failed to read session:', err.message);
    res.status(500).json({ error: 'Unable to verify the sign-in session' });
  }
}

app.get('/api/auth/verify', requireAuth, (req, res) => {
  res.json({ valid: true, email: req.user.email });
});

app.post('/api/auth/logout', requireAuth, async (req, res) => {
  try {
    await sessions.revoke(req.sessionToken);
    res.sendStatus(204);
  } catch (err) {
    console.error('Failed to revoke session:', err.message);
    res.status(500).json({ error: 'Unable to revoke the sign-in session' });
  }
});

app.get('/api/favorites', requireAuth, async (req, res) => {
  try {
    res.json(await getFavorites(req.user.email));
  } catch (err) {
    console.error('Failed to load favorites:', err.message);
    res.status(500).json({ error: 'Failed to load favorites' });
  }
});

app.put('/api/favorites', requireAuth, async (req, res) => {
  const items = sanitizeFavorites(req.body?.items);
  if (!items) {
    return res.status(400).json({ error: `Provide up to ${MAX_FAVORITES} valid favorites in "items"` });
  }
  try {
    res.json(await setFavorites(req.user.email, items));
  } catch (err) {
    console.error('Failed to save favorites:', err.message);
    res.status(500).json({ error: 'Failed to save favorites' });
  }
});

const YAHOO_HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; GoldPriceApp/1.0)' };
const GOLD_API_BASE = 'https://api.gold-api.com/price';
const YAHOO_CHART_URL = 'https://query1.finance.yahoo.com/v8/finance/chart';

app.get('/api/instruments', (_req, res) => {
  res.json(
    ALL_INSTRUMENTS.map(({ id, label, symbolLabel, type }) => ({ id, label, symbolLabel, type }))
  );
});

app.get('/api/search', async (req, res) => {
  try {
    res.json(await searchMarkets(String(req.query.q || '')));
  } catch (err) {
    console.error('Search failed:', err.message);
    res.status(502).json({ error: 'Search is temporarily unavailable' });
  }
});

// ---------------------------------------------------------------------------
// Live price
// ---------------------------------------------------------------------------
async function getMetalLivePrice(instrument) {
  const response = await fetch(`${GOLD_API_BASE}/${instrument.liveSymbol}`);
  if (!response.ok) throw new Error(`Upstream responded with ${response.status}`);
  const data = await response.json();
  return {
    price: data.price,
    currency: data.currency,
    updatedAt: data.updatedAt,
    previousClose: null,
    changePercent: null,
  };
}

async function fetchYahooMeta(symbol) {
  const url = `${YAHOO_CHART_URL}/${encodeURIComponent(symbol)}?range=1d&interval=1m`;
  const response = await fetch(url, { headers: YAHOO_HEADERS });
  if (!response.ok) throw new Error(`Upstream responded with ${response.status}`);
  const payload = await response.json();
  const meta = payload?.chart?.result?.[0]?.meta;
  if (!meta) throw new Error('Unexpected response shape from Yahoo Finance');
  return meta;
}

function quoteFromYahooMeta(meta) {
  const price = meta.regularMarketPrice;
  const previousClose = meta.previousClose ?? meta.chartPreviousClose ?? null;
  const changePercent =
    typeof price === 'number' && typeof previousClose === 'number' && previousClose !== 0
      ? ((price - previousClose) / previousClose) * 100
      : null;

  return {
    price,
    currency: meta.currency || 'USD',
    updatedAt: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : null,
    previousClose,
    changePercent,
  };
}

async function getYahooLivePrice(instrument) {
  return quoteFromYahooMeta(await fetchYahooMeta(instrument.historySymbol));
}

async function fetchLivePrice(instrument) {
  const result =
    instrument.liveSource === 'metal'
      ? await getMetalLivePrice(instrument)
      : await getYahooLivePrice(instrument);

  return {
    id: instrument.id,
    label: instrument.label,
    symbolLabel: instrument.symbolLabel,
    type: instrument.type,
    source: instrument.liveSource === 'metal' ? 'gold-api.com spot' : 'Yahoo Finance',
    ...result,
  };
}

// Metals chart futures (spot has no free history), so the legend must say so.
function historySourceFor(instrument) {
  return instrument.type === 'metal'
    ? { kind: 'futures', label: `Futures history (${instrument.historySymbol}) · Yahoo Finance` }
    : { kind: 'history', label: `Price history (${instrument.historySymbol}) · Yahoo Finance` };
}

app.use(createChatRouter({
  getQuote: async (assetType, assetId) => {
    if (assetType === 'crypto') return getCryptoLive(assetId);
    const instrument = findInstrument(assetId);
    if (!instrument) throw new Error('Unknown instrument');
    return { ...await fetchLivePrice(instrument), type: instrument.type };
  },
  getMarketContext: () => withCache('assistant:snapshot', 30_000, buildAssistantSnapshot),
}));

app.get('/api/price/live', async (req, res) => {
  const instrument = findInstrument(req.query.id);
  if (!instrument) {
    return res.status(400).json({ error: `Unknown instrument id "${req.query.id}"` });
  }

  try {
    res.json(await fetchLivePrice(instrument));
  } catch (err) {
    console.error(`Failed to fetch live price for ${instrument.id}:`, err.message);
    res.status(502).json({ error: `Failed to fetch live price for ${instrument.label}` });
  }
});

app.get('/api/price/metal-change', async (req, res) => {
  const instrument = findInstrument(req.query.id);
  if (!instrument || instrument.type !== 'metal') {
    return res.status(400).json({ error: 'Provide a valid metal id' });
  }

  try {
    const quote = await withCache(`metal-change:${instrument.id}`, 30000, () =>
      getYahooLivePrice(instrument)
    );
    if (!Number.isFinite(quote.price) || !Number.isFinite(quote.previousClose) || quote.previousClose <= 0) {
      throw new Error('Futures quote or previous close is unavailable');
    }
    res.json({
      change: quote.price - quote.previousClose,
      changePercent: quote.changePercent,
      currency: quote.currency,
      price: quote.price,
      previousClose: quote.previousClose,
      source: `Yahoo Finance futures (${instrument.historySymbol})`,
    });
  } catch (err) {
    console.error(`Failed to fetch futures change for ${instrument.id}:`, err.message);
    res.status(502).json({ error: `Failed to fetch futures change for ${instrument.label}` });
  }
});

// Fetch live quotes for several instruments in one round trip (used by the
// stocks watchlist, so the browser doesn't open 20+ simultaneous requests).
// Per-item failures don't fail the whole batch; they're reported inline.
app.get('/api/price/live-batch', async (req, res) => {
  const ids = String(req.query.ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (ids.length === 0) {
    return res.status(400).json({ error: 'Provide at least one id via ?ids=a,b,c' });
  }

  const results = await Promise.all(
    ids.map(async (id) => {
      const instrument = findInstrument(id);
      if (!instrument) return { id, error: `Unknown instrument id "${id}"` };
      try {
        return await fetchLivePrice(instrument);
      } catch (err) {
        return { id, label: instrument.label, error: `Failed to fetch live price for ${instrument.label}` };
      }
    })
  );

  res.json(results);
});

// Top movers over the curated catalog (stocks) or the crypto watchlist. The
// stock variant fans out to one Yahoo request per ticker, so the whole
// result is cached briefly to keep polling cheap.
const MOVERS_TTL_MS = 30_000;

function getStockMovers() {
  return withCache('movers:stocks', MOVERS_TTL_MS, async () => {
    const stocks = STOCKS.filter((s) => s.type === 'stock');
    const settled = await Promise.allSettled(stocks.map((s) => fetchLivePrice(s)));
    const quotes = settled.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    if (quotes.length === 0) throw new Error('No stock quotes available');
    const { gainers, losers } = rankMovers(quotes);
    return {
      gainers: gainers.map((q) => toMover(q, 'stock')),
      losers: losers.map((q) => toMover(q, 'stock')),
    };
  });
}

// Compact cross-asset snapshot handed to the market assistant, built only from
// already-cached dashboard data. Missing pieces are omitted rather than failing.
async function buildAssistantSnapshot() {
  const value = (r) => (r.status === 'fulfilled' ? r.value : null);
  const pct = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : null);
  const brief = (q) => ({ asset: q.label, symbol: q.symbolLabel, price: q.price, changePercent: pct(q.changePercent) });
  const [summaryR, stocksR, cryptoR] = await Promise.allSettled([
    withCache('market:summary', SUMMARY_TTL_MS, buildMarketSummary),
    getStockMovers(),
    getCryptoWatchlist(),
  ]);
  const summary = value(summaryR);
  const stocks = value(stocksR);
  const coins = value(cryptoR);
  const cryptoMovers = coins ? rankMovers(coins) : null;
  const snapshot = {
    asOf: new Date().toISOString(),
    usEquitySession: summary?.market?.label ?? null,
    metals: summary?.metals.map((m) => ({ ...brief(m), changeBasis: 'spot price; day change from futures vs previous close' })) ?? null,
    usd: summary?.usd.map(brief) ?? null,
    crypto: coins
      ? {
          changeBasis: '24h',
          majors: coins.filter((c) => ['bitcoin', 'ethereum'].includes(c.id)).map(brief),
          topGainers: cryptoMovers.gainers.map(brief),
          topLosers: cryptoMovers.losers.map(brief),
        }
      : null,
    stocks: stocks
      ? { changeBasis: 'vs previous close', topGainers: stocks.gainers.map(brief), topLosers: stocks.losers.map(brief) }
      : null,
  };
  if (!snapshot.metals && !snapshot.usd && !snapshot.crypto && !snapshot.stocks) {
    throw new Error('No market data available for the snapshot');
  }
  return snapshot;
}

app.get('/api/movers', async (req, res) => {
  const { type } = req.query;
  try {
    if (type === 'stocks') {
      return res.json(await getStockMovers());
    }
    if (type === 'crypto') {
      const { gainers, losers } = rankMovers(await getCryptoWatchlist());
      return res.json({
        gainers: gainers.map((q) => toMover(q, 'crypto')),
        losers: losers.map((q) => toMover(q, 'crypto')),
      });
    }
    res.status(400).json({ error: 'Provide ?type=stocks or ?type=crypto' });
  } catch (err) {
    console.error(`Failed to compute ${type} movers:`, err.message);
    res.status(err.status || 502).json({ error: `Failed to load top movers` });
  }
});

// Compact dashboard header: US session state, dollar context, and a gold/silver
// snapshot. Each piece is fetched independently so one failing upstream only
// blanks its own slot.
const SUMMARY_TTL_MS = 30_000;
const SESSION_SYMBOL = '^IXIC';
const USD_SYMBOLS = [
  { id: 'dxy', label: 'US Dollar Index', symbolLabel: 'DXY', symbol: 'DX-Y.NYB', decimals: 2 },
  { id: 'eurusd', label: 'Euro / US Dollar', symbolLabel: 'EUR/USD', symbol: 'EURUSD=X', decimals: 4 },
];
const SUMMARY_METALS = ['gold', 'silver'];

async function buildMarketSummary() {
  const settledValue = (r) => (r.status === 'fulfilled' ? r.value : null);
  const [sessionMeta, usd, metals] = await Promise.all([
    fetchYahooMeta(SESSION_SYMBOL).then((m) => m, () => null),
    Promise.allSettled(
      USD_SYMBOLS.map(async ({ symbol, ...rest }) => {
        const quote = quoteFromYahooMeta(await fetchYahooMeta(symbol));
        return { ...rest, price: quote.price, changePercent: quote.changePercent, updatedAt: quote.updatedAt };
      })
    ),
    Promise.allSettled(
      SUMMARY_METALS.map(async (id) => {
        const instrument = findInstrument(id);
        const [spot, futures] = await Promise.allSettled([
          fetchLivePrice(instrument),
          withCache(`metal-change:${id}`, 30000, () => getYahooLivePrice(instrument)),
        ]);
        if (spot.status !== 'fulfilled') throw spot.reason;
        return {
          id,
          label: instrument.label,
          symbolLabel: instrument.symbolLabel,
          price: spot.value.price,
          currency: spot.value.currency,
          updatedAt: spot.value.updatedAt,
          // Spot has no previous close, so the day's move comes from the futures contract.
          changePercent: settledValue(futures)?.changePercent ?? null,
        };
      })
    ),
  ]);

  const summary = {
    generatedAt: new Date().toISOString(),
    market: sessionMeta
      ? { exchange: 'US equities', ...marketStatusFromPeriod(sessionMeta.currentTradingPeriod) }
      : null,
    usd: usd.map(settledValue).filter(Boolean),
    metals: metals.map(settledValue).filter(Boolean),
  };
  if (!summary.market?.status) summary.market = null;
  if (!summary.market && !summary.usd.length && !summary.metals.length) {
    throw new Error('All market summary sources failed');
  }
  return summary;
}

app.get('/api/market/summary', async (_req, res) => {
  try {
    res.json(await withCache('market:summary', SUMMARY_TTL_MS, buildMarketSummary));
  } catch (err) {
    console.error('Failed to build market summary:', err.message);
    res.status(502).json({ error: 'Market summary is temporarily unavailable' });
  }
});

// ---------------------------------------------------------------------------
// Historical price: Yahoo Finance chart API. Yahoo doesn't expose a native
// "last 1 hour" range, so for that case we request a 1-day/1-minute series
// and trim it down on the server.
// ---------------------------------------------------------------------------
const RANGE_CONFIG = {
  '1h': { range: '1d', interval: '1m', trimToMs: 60 * 60 * 1000 },
  '1d': { range: '1d', interval: '2m' },
  '1w': { range: '5d', interval: '15m' },
  '1m': { range: '1mo', interval: '1d' },
  '6m': { range: '6mo', interval: '1d' },
  '1y': { range: '1y', interval: '1d' },
  '5y': { range: '5y', interval: '1wk' },
};

app.get('/api/price/history', async (req, res) => {
  const instrument = findInstrument(req.query.id);
  if (!instrument) {
    return res.status(400).json({ error: `Unknown instrument id "${req.query.id}"` });
  }

  const rangeKey = req.query.range;
  const config = RANGE_CONFIG[rangeKey];
  if (!config) {
    return res.status(400).json({
      error: `Invalid range "${rangeKey}". Valid values: ${Object.keys(RANGE_CONFIG).join(', ')}`,
    });
  }

  try {
    const url = `${YAHOO_CHART_URL}/${encodeURIComponent(instrument.historySymbol)}?range=${config.range}&interval=${config.interval}`;
    const response = await fetch(url, { headers: YAHOO_HEADERS });
    if (!response.ok) {
      throw new Error(`Upstream responded with ${response.status}`);
    }
    const payload = await response.json();
    const result = payload?.chart?.result?.[0];
    if (!result) {
      throw new Error('Unexpected response shape from Yahoo Finance');
    }

    const timestamps = result.timestamp || [];
    const quote = result.indicators?.quote?.[0] || {};
    const closes = quote.close || [];

    let points = timestamps
      .map((t, i) => ({ time: t * 1000, price: closes[i] }))
      .filter((p) => typeof p.price === 'number');
    let candles = timestamps
      .map((t, i) => ({
        time: t * 1000,
        open: quote.open?.[i],
        high: quote.high?.[i],
        low: quote.low?.[i],
        close: closes[i],
        price: closes[i],
      }))
      .filter((candle) =>
        [candle.open, candle.high, candle.low, candle.close].every(Number.isFinite)
      );

    if (config.trimToMs) {
      const cutoff = Date.now() - config.trimToMs;
      points = points.filter((p) => p.time >= cutoff);
      candles = candles.filter((candle) => candle.time >= cutoff);
    }

    res.json({
      id: instrument.id,
      range: rangeKey,
      currency: result.meta?.currency || 'USD',
      points,
      candles,
      source: historySourceFor(instrument),
    });
  } catch (err) {
    console.error(`Failed to fetch price history for ${instrument.id}:`, err.message);
    res.status(502).json({ error: `Failed to fetch price history for ${instrument.label}` });
  }
});

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

// ---------------------------------------------------------------------------
// Crypto: CoinGecko public API (free, no API key). One cached call to
// /coins/markets covers the whole watchlist (top 20 by market cap + Cookie
// DAO / Official Trump / World Liberty Financial) *and* live quotes, since
// that endpoint already returns current price and 24h change per coin.
// ---------------------------------------------------------------------------
app.get('/api/crypto/list', async (_req, res) => {
  try {
    res.json(await getCryptoWatchlist());
  } catch (err) {
    console.error('Failed to fetch crypto watchlist:', err.message);
    res.status(err.status || 502).json({ error: `Failed to fetch crypto watchlist: ${err.message}` });
  }
});

app.get('/api/crypto/markets', async (req, res) => {
  const page = Number(req.query.page ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > MARKETS_MAX_PAGE) {
    return res.status(400).json({ error: `Provide ?page=1..${MARKETS_MAX_PAGE}` });
  }
  const category = req.query.category ?? '';
  if (typeof category !== 'string' || (category && !MARKET_CATEGORIES.includes(category))) {
    return res.status(400).json({ error: 'Invalid crypto category' });
  }

  try {
    res.json(await getCryptoMarketsPage(page, category));
  } catch (err) {
    console.error(`Failed to fetch crypto markets page ${page}:`, err.message);
    res.status(err.status || 502).json({ error: `Failed to fetch coins: ${err.message}` });
  }
});

app.get('/api/crypto/quotes', async (req, res) => {
  const ids = typeof req.query.ids === 'string' ? req.query.ids.split(',') : [];
  if (!ids.length || ids.length > MAX_FAVORITES || ids.some((id) => !id || id.length > 120)) {
    return res.status(400).json({ error: `Provide 1 to ${MAX_FAVORITES} coin ids` });
  }
  try {
    res.json(await getCryptoQuotes(ids));
  } catch (err) {
    console.error('Failed to fetch crypto quotes:', err.message);
    res.status(err.status || 502).json({ error: `Failed to fetch crypto quotes: ${err.message}` });
  }
});

app.get('/api/crypto/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2 || q.length > 50) {
    return res.status(400).json({ error: 'Provide ?q= with 2-50 characters' });
  }

  try {
    res.json({ query: q, coins: await searchCryptoMarkets(q) });
  } catch (err) {
    console.error(`Failed to search coins for "${q}":`, err.message);
    res.status(err.status || 502).json({ error: `Failed to search coins: ${err.message}` });
  }
});

app.get('/api/crypto/live', async (req, res) => {
  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'Provide ?id=<coingecko-id>' });

  try {
    res.json(await getCryptoLive(id));
  } catch (err) {
    console.error(`Failed to fetch live crypto price for ${id}:`, err.message);
    res.status(err.status || 502).json({ error: err.message });
  }
});

app.get('/api/crypto/history', async (req, res) => {
  const { id, range } = req.query;
  if (!id) return res.status(400).json({ error: 'Provide ?id=<coingecko-id>' });

  try {
    res.json(await getCryptoHistory(id, range));
  } catch (err) {
    console.error(`Failed to fetch crypto history for ${id}:`, err.message);
    res.status(err.status || 502).json({ error: err.message });
  }
});

app.get('/api/crypto/candles', async (req, res) => {
  const { id, range } = req.query;
  if (!id) return res.status(400).json({ error: 'Provide ?id=<coingecko-id>' });

  try {
    res.json(await getCryptoCandles(id, range));
  } catch (err) {
    console.error(`Failed to fetch crypto candles for ${id}:`, err.message);
    res.status(err.status || 502).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Serve the built React app (client/dist) in production, e.g. on Render,
// where this single Express service handles both the API and the frontend.
// In local dev, the frontend is served separately by the Vite dev server
// (see client/vite.config.js), and client/dist won't exist until built.
// ---------------------------------------------------------------------------
const clientDist = path.join(__dirname, '..', 'client', 'dist');

if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Gold price server listening on http://localhost:${PORT}`);
});
