const MINUTE = 60 * 1000;

// How old the provider's own quote timestamp may be before we flag it.
// Stocks get extra slack because some Yahoo feeds are ~15 min delayed.
export const STALE_AFTER_MS = {
  metal: 10 * MINUTE,
  crypto: 15 * MINUTE,
  stock: 20 * MINUTE,
  index: 20 * MINUTE,
  etf: 20 * MINUTE,
};
const DEFAULT_STALE_AFTER_MS = 20 * MINUTE;

export function getStaleness(updatedAt, type, now) {
  const time = updatedAt ? new Date(updatedAt).getTime() : NaN;
  if (!Number.isFinite(time)) return { stale: false, ageMs: null };
  const ageMs = Math.max(0, now - time);
  return { stale: ageMs > (STALE_AFTER_MS[type] ?? DEFAULT_STALE_AFTER_MS), ageMs };
}

export function formatAge(ms) {
  const minutes = Math.floor(ms / MINUTE);
  if (minutes < 60) return `${Math.max(1, minutes)}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}
