'use client';

import { useCallback, useEffect, useState } from 'react';

const KEY = 'arc_fav_markets';

/** The user's starred markets, kept in this browser. */
export function useFavourites() {
  const [favs, setFavs] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const arr = JSON.parse(raw); if (Array.isArray(arr)) setFavs(arr.filter((x): x is string => typeof x === 'string')); }
    } catch { /* ignore */ }
  }, []);

  const toggle = useCallback((symbol: string) => {
    setFavs(prev => {
      const next = prev.includes(symbol) ? prev.filter(s => s !== symbol) : [symbol, ...prev];
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const isFav = useCallback((symbol: string) => favs.includes(symbol), [favs]);
  return { favs, toggle, isFav };
}
