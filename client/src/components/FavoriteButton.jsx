import { useFavoritesContext } from '../context/FavoritesContext';

// Star toggle for an instrument ({ id, type, label, symbolLabel }). Renders
// nothing for signed-out users.
export default function FavoriteButton({ item, className = '' }) {
  const { enabled, ready, isFavorite, toggle } = useFavoritesContext();
  if (!enabled || !item) return null;

  const active = isFavorite(item.type, item.id);
  const label = `${active ? 'Remove' : 'Add'} ${item.label} ${active ? 'from' : 'to'} watchlist`;

  return (
    <button
      type="button"
      className={`favorite-btn${active ? ' is-active' : ''} ${className}`.trim()}
      aria-pressed={active}
      disabled={!ready}
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        toggle(item);
      }}
    >
      {active ? '★' : '☆'}
    </button>
  );
}
