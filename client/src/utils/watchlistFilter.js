export function matchesWatchlistQuery(item, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [item.label, item.symbolLabel, item.symbol]
    .some((value) => typeof value === 'string' && value.toLowerCase().includes(q));
}

// Rows are clickable; let keyboard users select them too, without hijacking
// keys pressed on nested controls such as the favorite button.
export function handleRowKeyDown(event, select) {
  if (event.target !== event.currentTarget) return;
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    select();
  }
}
