import { LIMITS, STORAGE_KEYS } from '../config/app';
import { ORIGINAL_CARDS, ORIGINAL_CATEGORIES } from '../data/originalCards';
import type { Card, Category } from '../game/types';
import { readJSON, writeJSON } from '../lib/storage';
import { createStore, useStore } from './createStore';
import { isCategoryEnabled, type Settings } from './settings';

/**
 * Persönliche Kartenänderungen werden als "Overlay" über dem Original-Kartenbestand
 * gespeichert. Der Original-Bestand (src/data/originalCards.ts) bleibt unverändert,
 * und Änderungen eines Nutzers betreffen nur sein Gerät.
 */
export interface CardOverrides {
  custom: Card[];
  edited: Record<string, { text: string; category: string }>;
  deleted: string[];
  nextCustomId: number;
}

export const EMPTY_OVERRIDES: CardOverrides = { custom: [], edited: {}, deleted: [], nextCustomId: 1 };

export const CATEGORIES: readonly Category[] = ORIGINAL_CATEGORIES;
const categoryIds = new Set(CATEGORIES.map((c) => c.id));

export function categoryById(id: string): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}

function sanitize(raw: Partial<CardOverrides>): CardOverrides {
  const custom = Array.isArray(raw.custom)
    ? raw.custom.filter((c) => c && typeof c.id === 'string' && typeof c.text === 'string' && categoryIds.has(c.category))
    : [];
  const edited: CardOverrides['edited'] = {};
  if (raw.edited && typeof raw.edited === 'object') {
    for (const [id, v] of Object.entries(raw.edited)) {
      if (v && typeof v.text === 'string' && categoryIds.has(v.category)) edited[id] = { text: v.text, category: v.category };
    }
  }
  return {
    custom: custom.map((c) => ({ id: c.id, text: c.text, category: c.category, custom: true })),
    edited,
    deleted: Array.isArray(raw.deleted) ? raw.deleted.filter((x) => typeof x === 'string') : [],
    nextCustomId: typeof raw.nextCustomId === 'number' && raw.nextCustomId > 0 ? raw.nextCustomId : custom.length + 1,
  };
}

export const cardStore = createStore<CardOverrides>(sanitize(readJSON(STORAGE_KEYS.cards, {})), (o) =>
  writeJSON(STORAGE_KEYS.cards, o),
);

export const useCardOverrides = () => useStore(cardStore);

/** Kombiniert Original-Karten und persönliche Änderungen. */
export function mergeCards(o: CardOverrides): Card[] {
  const deleted = new Set(o.deleted);
  const base = ORIGINAL_CARDS.filter((c) => !deleted.has(c.id)).map((c) => {
    const e = o.edited[c.id];
    return e ? { ...c, text: e.text, category: e.category } : { ...c };
  });
  return [...base, ...o.custom.filter((c) => !deleted.has(c.id))];
}

let cacheKey: CardOverrides | null = null;
let cacheVal: Card[] = [];
export function getAllCards(o: CardOverrides = cardStore.get()): Card[] {
  if (o !== cacheKey) {
    cacheKey = o;
    cacheVal = mergeCards(o);
  }
  return cacheVal;
}

export function useAllCards(): Card[] {
  return getAllCards(useCardOverrides());
}

/** Karten der aktivierten Themen (gilt für alle Spielmodi). */
export function activeCards(cards: Card[], settings: Settings): Card[] {
  return cards.filter((c) => isCategoryEnabled(settings, c.category));
}

export function isOriginalCard(id: string): boolean {
  return ORIGINAL_CARDS.some((c) => c.id === id);
}

export function isModifiedOriginal(id: string, o: CardOverrides = cardStore.get()): boolean {
  return !!o.edited[id];
}

export class CardValidationError extends Error {}

function validate(text: string, category: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) throw new CardValidationError('Bitte gib eine Frage ein.');
  if (t.length > LIMITS.maxCardLength) throw new CardValidationError(`Maximal ${LIMITS.maxCardLength} Zeichen.`);
  if (!categoryIds.has(category)) throw new CardValidationError('Bitte wähle ein Kartenthema.');
  return t;
}

export function createCard(text: string, category: string): Card {
  const t = validate(text, category);
  let created!: Card;
  cardStore.set((o) => {
    created = { id: `custom-${o.nextCustomId}`, text: t, category, custom: true };
    return { ...o, custom: [...o.custom, created], nextCustomId: o.nextCustomId + 1 };
  });
  return created;
}

export function updateCard(id: string, text: string, category: string): void {
  const t = validate(text, category);
  cardStore.set((o) => {
    const ci = o.custom.findIndex((c) => c.id === id);
    if (ci >= 0) {
      const custom = o.custom.slice();
      custom[ci] = { ...custom[ci], text: t, category };
      return { ...o, custom };
    }
    const orig = ORIGINAL_CARDS.find((c) => c.id === id);
    if (!orig) return o;
    const edited = { ...o.edited };
    if (orig.text === t && orig.category === category) delete edited[id];
    else edited[id] = { text: t, category };
    return { ...o, edited };
  });
}

export function deleteCard(id: string): void {
  cardStore.set((o) => {
    if (o.custom.some((c) => c.id === id)) return { ...o, custom: o.custom.filter((c) => c.id !== id) };
    const edited = { ...o.edited };
    delete edited[id];
    return { ...o, edited, deleted: [...new Set([...o.deleted, id])] };
  });
}

/** Stellt den ursprünglichen Kartenbestand wieder her (eigene Karten werden entfernt). */
export function resetCards(): void {
  cardStore.set({ ...EMPTY_OVERRIDES });
}
