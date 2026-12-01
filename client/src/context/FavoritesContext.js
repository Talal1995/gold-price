import { createContext, useContext } from 'react';

export const FavoritesContext = createContext({
  enabled: false,
  ready: false,
  loading: false,
  items: [],
  error: null,
  retry: () => {},
  isFavorite: () => false,
  toggle: () => {},
});

export function useFavoritesContext() {
  return useContext(FavoritesContext);
}
