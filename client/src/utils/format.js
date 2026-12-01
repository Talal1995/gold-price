const currencyFormatters = new Map();
const SUBSCRIPT_DIGITS = '₀₁₂₃₄₅₆₇₈₉';
const TINY_PRICE = 0.0001;

// Micro-cap token prices like 0.000000062914 would round to $0.000000, so
// render them CoinGecko-style as "$0.0₇6291" (subscript = count of zeros).
function formatTinyCurrency(value, currency) {
  const abs = Math.abs(value);
  let zeros = -Math.floor(Math.log10(abs)) - 1;
  let scaled = Math.round(abs * 10 ** (zeros + 4));
  // Rounding can carry into a fifth digit (e.g. 0.0000099999 → 10000).
  if (scaled >= 10000) {
    zeros -= 1;
    scaled = Math.round(scaled / 10);
  }
  const digits = String(scaled).replace(/0+$/, '');
  const subscript = String(zeros).split('').map((d) => SUBSCRIPT_DIGITS[d]).join('');
  const symbol = currency === 'USD' ? '$' : `${currency} `;
  return `${value < 0 ? '-' : ''}${symbol}0.0${subscript}${digits}`;
}

export function formatCurrency(value, currency = 'USD') {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—';
  if (value !== 0 && Math.abs(value) < TINY_PRICE) return formatTinyCurrency(value, currency);
  // Sub-$1 prices (common for many cryptocurrencies, e.g. COOKIE ~$0.008)
  // need more than 2 decimal places or they'd all round to $0.00/$0.01.
  const fractionDigits = value !== 0 && Math.abs(value) < 1 ? 6 : 2;
  const key = `${currency}:${fractionDigits}`;
  if (!currencyFormatters.has(key)) {
    currencyFormatters.set(
      key,
      new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
      })
    );
  }
  return currencyFormatters.get(key).format(value);
}

// Chooses a sensible axis/tooltip date format depending on how zoomed-in the
// selected range is.
export function formatTimestamp(ms, range) {
  const date = new Date(ms);
  if (range === '1h' || range === '1d') {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  if (range === '1w') {
    return date.toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
}
