import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchFavorites, saveFavorites } from '../api';

const MAX_FAVORITES = 100;

const keyOf = (item) => `${item.type}:${item.id}`;

// Loads the signed-in user's favorites and exposes an optimistic toggle.
// Saves are chained so rapid toggles reach the server in order; if a save
// fails the list is reloaded from the server. A 401 (e.g. the server was
// restarted and forgot the session) signs the user out via onUnauthorized.
export default function useFavorites(token, onUnauthorized) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState(null);
  const itemsRef = useRef([]);
  const saveChain = useRef(Promise.resolve());
  const unauthorizedRef = useRef(onUnauthorized);

  useEffect(() => {
    unauthorizedRef.current = onUnauthorized;
  }, [onUnauthorized]);

  const apply = useCallback((next) => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  const handleFailure = useCallback(
    async (err) => {
      if (err.status === 401) {
        unauthorizedRef.current?.();
        return;
      }
      setError(err.message);
      try {
        apply(await fetchFavorites(token));
      } catch {
        // Keep the optimistic state if the server is unreachable.
      }
    },
    [apply, token]
  );

  useEffect(() => {
    apply([]);
    setError(null);
    if (!token) return undefined;
    let cancelled = false;
    fetchFavorites(token)
      .then((data) => {
        if (!cancelled) apply(data);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) unauthorizedRef.current?.();
        else setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [token, apply]);

  const isFavorite = useCallback(
    (type, id) => items.some((item) => item.type === type && item.id === id),
    [items]
  );

  const toggle = useCallback(
    (item) => {
      if (!token) return;
      const entry = { id: item.id, type: item.type, label: item.label, symbolLabel: item.symbolLabel };
      const current = itemsRef.current;
      const exists = current.some((i) => keyOf(i) === keyOf(entry));
      if (!exists && current.length >= MAX_FAVORITES) {
        setError(`You can save up to ${MAX_FAVORITES} favorites`);
        return;
      }
      setError(null);
      const next = exists ? current.filter((i) => keyOf(i) !== keyOf(entry)) : [...current, entry];
      apply(next);
      saveChain.current = saveChain.current
        .then(() => saveFavorites(token, next))
        .catch(handleFailure);
    },
    [token, apply, handleFailure]
  );

  return { enabled: Boolean(token), items, error, isFavorite, toggle };
}
