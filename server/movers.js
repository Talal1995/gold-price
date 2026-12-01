// Splits quotes into the biggest gainers and losers by `changePercent`.
// Quotes without a numeric change (failed fetches, missing data) are skipped,
// and moves that round to 0.00% (e.g. stablecoins) count as neither.
const FLAT_THRESHOLD = 0.005;

export function rankMovers(quotes, count = 5) {
  const valid = quotes.filter((q) => q && Number.isFinite(q.changePercent) && Number.isFinite(q.price));
  const gainers = valid
    .filter((q) => q.changePercent >= FLAT_THRESHOLD)
    .sort((a, b) => b.changePercent - a.changePercent)
    .slice(0, count);
  const losers = valid
    .filter((q) => q.changePercent <= -FLAT_THRESHOLD)
    .sort((a, b) => a.changePercent - b.changePercent)
    .slice(0, count);
  return { gainers, losers };
}

export function toMover(quote, type) {
  return {
    id: quote.id,
    type,
    label: quote.label,
    symbolLabel: quote.symbolLabel,
    price: quote.price,
    currency: quote.currency || 'USD',
    changePercent: quote.changePercent,
  };
}
