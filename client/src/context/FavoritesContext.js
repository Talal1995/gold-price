import { createContext, useContext } from 'react';

export const FavoritesContext = createContext({
  enabled: false,
  items: [],
  error: null,
  isFavorite: () => false,
  toggle: () => {},
});

export function useFavoritesContext() {
  return useContext(FavoritesContext);
}
