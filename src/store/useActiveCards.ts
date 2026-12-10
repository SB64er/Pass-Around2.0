import { useMemo } from 'react';
import { activeCards, useAllCards, CATEGORIES } from './cards';
import { useSettings } from './settings';
import type { Card, Category } from '../game/types';

/** Karten der aktivierten Kartenthemen + Nachschlagetabellen. */
export function useActiveCards() {
  const all = useAllCards();
  const settings = useSettings();
  return useMemo(() => {
    const active = activeCards(all, settings);
    const byId = new Map<string, Card>(all.map((c) => [c.id, c]));
    const catById = new Map<string, Category>(CATEGORIES.map((c) => [c.id, c]));
    return { all, active, activeIds: active.map((c) => c.id), byId, catById };
  }, [all, settings]);
}
