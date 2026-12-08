# Markets Tracker

A full-stack app with public **Electricity**, **Metals**, **Stocks**, **Crypto**, and
**Prayer Times** tabs. Electricity shows today's and tomorrow's Swedish spot prices by price
area; market tabs show live prices and historical charts with switchable time ranges
(1H, 1D, 1W, 1M, 6M, 1Y, 5Y).
Use **Log in** to open the sign-in form and access **My Portfolio** alongside the market tabs.
Logging out returns to the public markets.

Signed-in watchlists are saved in this browser, separately for each account, and survive signing
out and server restarts. On first sign-in in a browser, the app imports the server's watchlist.
Later changes are also sent to the server, but the browser copy is authoritative on that device:
watchlists do not automatically synchronize between devices, and clearing browser site data removes
the local copy. The free Render service's server files are temporary, so they are not a durable
backup. Use the same browser and device to retain the watchlist.

Sign-in remains active on the same browser until logout. Sessions are stored in the browser and
validated against the server; server session records are stored in `server/data/sessions.json`
(or the path in `SESSIONS_FILE`). The server storage must persist across restarts: free Render
instances use temporary storage, so a redeploy or instance replacement can require signing in
again. Clearing browser site data also signs the user out.

The portfolio and sign-in are a demo, not a privacy boundary: holdings and demo credentials are
included in the source, and sessions do not expire automatically. Do not use this setup for
private data or on a shared device.

## Market assistant

The public assistant answers general questions and discusses possible scenarios for a selected
metal, stock from the app's watchlist, or CoinGecko coin. Select "General questions" to chat
without a market quote. For a selected asset it receives the latest available quote and its
timestamp, not news or historical trends. Numerical scenarios are hypothetical, not validated
price forecasts or financial advice.
Questions and recent chat messages are sent to Groq; do not enter personal or financial information.

Create a free API key at [Groq Console](https://console.groq.com/keys), then set `GROQ_API_KEY`
in the server environment before starting the server. On Render, add it as a secret environment
variable in the service dashboard and redeploy. Never put the key in client code or commit it.
The [free plan](https://console.groq.com/docs/rate-limits) has shared quotas and may change; a
public assistant can exhaust them. The app also limits chat requests per server instance, but this
is not a substitute for production abuse protection. Without a key, the assistant reports that
it is not configured.

## Stack

- **`server/`** — Node.js + Express API that proxies free public APIs:
  - [gold-api.com](https://www.gold-api.com) for live gold (XAU) and silver (XAG) spot prices.
  - [Yahoo Finance chart API](https://query1.finance.yahoo.com) for metals/stocks/index history and
    live stock quotes (no API key, works for any ticker/future symbol: `GC=F`, `SI=F`, `AAPL`, `^IXIC`, …).
  - [CoinGecko](https://www.coingecko.com) public API for crypto (keyless by default; an optional
    free API key is strongly recommended in production — see "Deploying to Render" below).
- **Electricity prices** — the client reads today's and tomorrow's Swedish spot prices directly
  from [Elpriset just nu](https://www.elprisetjustnu.se/elpris-api), without an API key. Prices are
  shown in öre/kWh and exclude VAT, energy tax, grid fees, and supplier markups.
- **`client/`** — React 19 app (Vite) with a [Recharts](https://recharts.org) area chart, tabs,
  range selectors, and watchlist tables that poll for live updates.

The backend avoids CORS issues with the market-data endpoints, normalizes their response shapes,
and (for crypto) caches/batches requests to stay within CoinGecko's rate limit. The electricity
price API allows direct browser requests. No paid API keys or secrets are required anywhere.

## Tabs

- **Electricity** — today's and tomorrow's quarter-hour spot prices by Swedish price area,
  defaulting to SE4 (Malmö / Påarp), including the
  current interval, daily low/average/high, and a price chart. Tomorrow's prices appear after they
  are published (usually after 13:00). Data is credited to Elpriset just nu; spot prices are not
  the final bill.
  To view consumption, export a CSV from Mitt E.ON, then choose the file, the energy-used column
  and its unit (kWh or Wh). Select a date/time column to label the preview if available. The total
  covers every row in the selected file, so export only the desired period and consumption series;
  power (kW), cumulative readings, production and cost must not be used. CSV must have a header
  row, consistent columns and numeric values; semicolon, comma and tab delimiters are supported.
  The import is manual, processed locally in the browser, and cleared on reload or leaving the page.
- **Metals** — Gold and Silver charts side by side, each with its own range selector. Each
  spot quote also shows the corresponding futures price change in dollars per troy ounce and
  percent versus the previous trading close (Yahoo Finance); this is not a spot-price change.
- **Stocks** — A watchlist (NASDAQ Composite, NVIDIA, Apple, Tesla, Amazon, plus a curated static
  snapshot of ~20 large US-listed companies by market cap) with a chart for whichever row you click.
  *Note: this list is a fixed snapshot, not a live market-cap ranking — see `server/instruments.js`.
  Anthropic and SpaceX are private companies with no public ticker, so they aren't included.*
- **Crypto** — Browse CoinGecko coins by market cap, with filters for the Top 20, Stablecoins,
  DeFi, Layer 1, and signed-in favorites. Category lists use CoinGecko's classifications and load
  additional pages on demand; text search within a category searches the pages loaded so far.
  The All coins search also finds coins beyond the loaded pages. Select a row to see its chart.
  CoinGecko's free API caps historical data at 365 days, so "5Y" shows the same 1-year window as
  "1Y" for crypto.
- **Prayer Times** — Daily prayer times default to Påarp, Helsingborg, Sweden. Search for
  another town and select it from the results; the selection lasts while the app is open.
  The next available prayer is highlighted for the selected location's current day; after the
  last available time, tomorrow's prayer is not shown until the date changes locally.
  The calendar switches between Gregorian and Hijri months and years, showing both dates and
  highlighting Ramadan and the first day of each Eid. Dates may differ locally depending on
  moon sightings; check with your mosque.
  **Read Quran** opens the Arabic Uthmani text, with surah selection and navigation across
  604 pages. The [Tanzil Project](https://tanzil.net/) text (© 2007–2021, [CC BY 3.0
  and text license](https://tanzil.net/docs/text_license)) is supplied by
  [Al Quran Cloud](https://alquran.cloud/).
  [AlAdhan](https://aladhan.com/prayer-times-api) supplies times using the Muslim World
  League method with high-latitude adjustment. Local mosque timetables may differ, and some
  times may be unavailable at extreme latitudes. [Open-Meteo](https://open-meteo.com/)
  supplies location search. Searches and selected coordinates are sent directly from the
  browser to these providers; no API key is required.

## Project layout

```
gold-project/
├── render.yaml                 # Render Blueprint (single Web Service: API + built frontend)
├── server/                    # Express API (port 4000)
│   ├── index.js               # routes + static-serves client/dist in production
│   ├── instruments.js         # metals + stocks catalog (Yahoo/gold-api symbols)
│   ├── crypto.js              # CoinGecko watchlist/live/history + caching
│   └── cache.js                # tiny TTL cache used to batch/throttle upstream calls
├── client/                    # React + Vite app (port 5173)
│   └── src/
│       ├── api.js                     # fetch helpers + supported range list
│       ├── utils/format.js            # currency/date formatting helpers
│       ├── components/
│       │   ├── Tabs.jsx               # Electricity / Metals / Stocks / Crypto switcher
│       │   ├── PriceTicker.jsx        # live price + 24h change display
│       │   ├── RangeSelector.jsx      # 1H/1D/1W/1M/6M/1Y/5Y buttons
│       │   ├── PriceChart.jsx         # Recharts area chart
│       │   ├── InstrumentPanel.jsx    # ticker + selector + chart, self-polling (metals/stocks)
│       │   ├── StockWatchlist.jsx     # stocks table, polls a live-quote batch endpoint
│       │   ├── CryptoWatchlist.jsx    # crypto table (quotes come from the parent page)
│       │   └── CryptoDetailPanel.jsx  # ticker + selector + chart for the selected coin
│       └── pages/
│           ├── ElectricityPage.jsx
│           ├── MetalsPage.jsx
│           ├── StocksPage.jsx
│           └── CryptoPage.jsx
└── package.json  # convenience scripts to run both apps together
```

## Getting started

Install dependencies for both apps:

```bash
npm run install:all
```

Run both the API and the frontend together (from the repo root):

```bash
npm run dev
```

This starts:
- the Express API at **http://localhost:4000**
- the Vite dev server at **http://localhost:5173** (proxies `/api/*` to the Express server)

Open http://localhost:5173 in your browser.

You can also run each side individually:

```bash
npm run dev:server   # just the API
npm run dev:client   # just the frontend
```

## Deploying to Render

In production, a single Express service serves **both** the API and the built React app (the
client calls relative `/api/...` paths, so no CORS/proxy config is needed). `render.yaml` at the
repo root defines this as a Render Blueprint:

1. Push this repo to GitHub (already done if you're reading this on GitHub).
2. In the [Render Dashboard](https://dashboard.render.com), choose **New → Blueprint** and point it
   at this repo. Render will read `render.yaml` and create a single **Web Service** with:
   - Build command: `npm run build` (installs client deps, builds `client/dist`, installs server
     production deps)
   - Start command: `npm start` (runs `server/index.js`, which serves `client/dist` plus the API)
   - Health check path: `/api/health`
3. Deploy. Render sets `PORT` automatically; the server already reads `process.env.PORT`.

No required environment variables or API keys — every upstream API used (gold-api.com, Yahoo
Finance, CoinGecko) is public and keyless. There is one **optional but recommended** one for
production, covered below.

If you'd rather configure it manually instead of via the Blueprint: create a **Web Service**, set
Build Command to `npm run build` and Start Command to `npm start`, with the repo root as the root
directory.

### Optional: CoinGecko API key (fixes crypto rate-limiting in production)

CoinGecko's free public API tracks its rate limit **per IP address**. Render's free tier shares a
pool of outbound IPs across many unrelated apps, so the Crypto tab can intermittently (or
persistently) fail with a `429 rate limit` error in production even though this app's own request
volume is low — the shared IP's quota can already be used up by *other* tenants' traffic.

The fix is a free CoinGecko "Demo" API key, which ties the rate limit to the key instead of the
IP:

1. Sign up and generate a key at the [CoinGecko Developer Dashboard](https://www.coingecko.com/en/developers/dashboard)
   (no payment required).
2. In your Render service's **Environment** tab, add:
   - Key: `COINGECKO_API_KEY`
   - Value: *(your key)*
3. Redeploy. [server/crypto.js](server/crypto.js) automatically sends it as the `x-cg-demo-api-key`
   header when the env var is set, and falls back to keyless requests (fine for local dev) when
   it isn't.

## API endpoints (server)

| Endpoint                              | Description                                                          |
|-----------------------------------------|------------------------------------------------------------------------|
| `GET /api/instruments`                  | Metals + stocks catalog (id, label, symbol, type).                    |
| `GET /api/price/live?id=gold`           | Live price for a metal/stock/index id.                                |
| `GET /api/price/metal-change?id=gold`   | Metal futures change versus the previous trading close.              |
| `GET /api/price/live-batch?ids=a,b,c`   | Live prices for several metal/stock/index ids in one call.            |
| `GET /api/price/history?id=gold&range=1d` | Historical price points. `range`: `1h,1d,1w,1m,6m,1y,5y`.            |
| `GET /api/crypto/list`                  | Top 20 coins by market cap + Cookie/Trump/WLFI, with live quotes.      |
| `GET /api/crypto/markets?page=1&category=stablecoins` | Market-cap-ordered page; category is optional (`stablecoins`, `decentralized-finance-defi`, or `layer-1`). |
| `GET /api/crypto/quotes?ids=bitcoin,ethereum` | Live quotes for up to 100 CoinGecko coin IDs.                   |
| `GET /api/crypto/live?id=bitcoin`       | Live quote for one CoinGecko coin id.                                  |
| `GET /api/crypto/history?id=bitcoin&range=1d` | Historical price points for one coin.                            |
| `GET /api/health`                       | Health check.                                                          |

## Notes / possible improvements

- These free APIs are unauthenticated and rate-limit friendly for personal/demo use, but aren't
  meant for production trading — for production you'd likely swap in a paid provider behind the
  same routes, and add more robust caching/retry handling.
- Yahoo Finance doesn't expose a native "last 1 hour" range, so the server requests one day of
  1-minute candles and trims it to the last 60 minutes. CoinGecko's crypto history endpoint is
  handled the same way for "1H".
- The stocks "top 20 by market cap" list is a static, manually curated snapshot (not a live
  ranking) to keep the demo simple and avoid relying on fragile/undocumented screener APIs. The
  crypto "top 20" *is* a live ranking, since CoinGecko's public API supports sorting by market cap
  directly.
