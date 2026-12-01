// Derives a US equity session state from Yahoo's chart `meta.currentTradingPeriod`
// ({ pre, regular, post } with unix-second start/end). Using the exchange's own
// session window means weekends and holidays come out "closed" without a
// hand-maintained calendar.
const LABELS = {
  open: 'Market open',
  pre: 'Pre-market',
  post: 'After hours',
  closed: 'Market closed',
};

const within = (window, now) =>
  Number.isFinite(window?.start) && Number.isFinite(window?.end) && window.start <= now && now < window.end;

export function marketStatusFromPeriod(period, nowSec = Date.now() / 1000) {
  const regular = period?.regular;
  if (!Number.isFinite(regular?.start) || !Number.isFinite(regular?.end)) return null;

  const status = within(regular, nowSec)
    ? 'open'
    : within(period.pre, nowSec)
      ? 'pre'
      : within(period.post, nowSec)
        ? 'post'
        : 'closed';

  const toIso = (sec) => new Date(sec * 1000).toISOString();
  return {
    status,
    label: LABELS[status],
    opensAt: nowSec < regular.start ? toIso(regular.start) : null,
    closesAt: status === 'open' ? toIso(regular.end) : null,
  };
}
