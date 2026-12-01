import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { fetchFavorites, saveFavorites } from '../api';
import { favoritesStorageKey, readStoredFavorites, writeStoredFavorites } from '../utils/favoritesStorage';

const MAX_FAVORITES = 100;
const keyOf = (item) => `${item.type}:${item.id}`;

export default function useFavorites(token, email, onUnauthorized) {
  const identity = token && email ? JSON.stringify([email, token]) : null;
  const [snapshot, setSnapshot] = useState({ identity: null, items: [], ready: false, error: null });
  const [retryCount, setRetryCount] = useState(0);
  const snapshotRef = useRef(snapshot);
  const identityRef = useRef(identity);
  const unauthorizedRef = useRef(onUnauthorized);
  const saveChain = useRef(Promise.resolve());
  useLayoutEffect(() => {
    identityRef.current = identity;
    unauthorizedRef.current = onUnauthorized;
  }, [identity, onUnauthorized]);

  const apply = useCallback((next) => {
    snapshotRef.current = next;
    setSnapshot(next);
  }, []);

  useEffect(() => {
    if (!identity) return undefined;
    let cancelled = false;
    apply({ identity, items: [], ready: false, error: null });

    async function load() {
      try {
        let items = readStoredFavorites(email);
        if (items === null) {
          const serverItems = await fetchFavorites(token);
          if (cancelled) return;
          items = readStoredFavorites(email);
          if (items === null) {
            items = serverItems;
            writeStoredFavorites(email, items);
          }
        }
        if (!cancelled) apply({ identity, items, ready: true, error: null });
      } catch (err) {
        if (cancelled) return;
        if (err.status === 401) {
          unauthorizedRef.current?.();
        } else {
          const current = snapshotRef.current;
          if (current.identity === identity && current.ready) {
            apply({ ...current, error: `Unable to refresh the watchlist: ${err.message}. The browser copy is retained.` });
          } else {
            apply({ identity, items: [], ready: false, error: `Unable to load the watchlist: ${err.message}` });
          }
        }
      }
    }

    load();
    const onStorage = (event) => {
      if (event.key !== favoritesStorageKey(email) || event.newValue === null) return;
      try {
        const items = readStoredFavorites(email);
        if (items !== null) apply({ identity, items, ready: true, error: null });
      } catch (err) {
        const current = snapshotRef.current;
        if (current.identity === identity) {
          apply({ ...current, error: `Unable to read watchlist changes from another tab: ${err.message}` });
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => { cancelled = true; window.removeEventListener('storage', onStorage); };
  }, [identity, token, email, retryCount, apply]);

  const toggle = useCallback((item) => {
    const current = snapshotRef.current;
    if (!identity || current.identity !== identity || !current.ready) return;
    const entry = { id: item.id, type: item.type, label: item.label, symbolLabel: item.symbolLabel };
    const exists = current.items.some((i) => keyOf(i) === keyOf(entry));
    if (!exists && current.items.length >= MAX_FAVORITES) {
      apply({ ...current, error: `You can save up to ${MAX_FAVORITES} favorites` });
      return;
    }
    const items = exists
      ? current.items.filter((i) => keyOf(i) !== keyOf(entry))
      : [...current.items, entry];
    try {
      writeStoredFavorites(email, items);
    } catch (err) {
      apply({ ...current, error: `Watchlist change not saved in this browser: ${err.message}` });
      return;
    }
    apply({ identity, items, ready: true, error: null });
    saveChain.current = saveChain.current
      .then(() => saveFavorites(token, items))
      .then(() => {
        if (identityRef.current === identity && snapshotRef.current.identity === identity &&
            snapshotRef.current.error?.startsWith('Saved in this browser')) {
          apply({ ...snapshotRef.current, error: null });
        }
      })
      .catch((err) => {
        if (identityRef.current !== identity || snapshotRef.current.identity !== identity) return;
        if (err.status === 401) {
          unauthorizedRef.current?.();
        } else {
          apply({ ...snapshotRef.current, error: `Saved in this browser, but server synchronization failed: ${err.message}` });
        }
      });
  }, [identity, token, email, apply]);

  const current = snapshot.identity === identity ? snapshot : { items: [], ready: false, error: null };
  return {
    enabled: Boolean(identity),
    ready: current.ready,
    loading: Boolean(identity) && !current.ready && !current.error,
    items: current.items,
    error: current.error,
    retry: () => setRetryCount((count) => count + 1),
    isFavorite: (type, id) => current.items.some((item) => item.type === type && item.id === id),
    toggle,
  };
}
