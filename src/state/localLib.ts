/**
 * Eigene Decks ohne Server (reine GitHub-Pages-Version): dieselben Operationen wie die
 * Bibliotheks-RPCs in supabase/migrations/…_decks.sql, aber nur auf dem Gerät gespeichert.
 * Teilen per Code, Zusatzdecks und SDecks brauchen den Server und sind hier nicht verfügbar.
 */
import { AppError } from '../online/errors';
import { LIMITS } from '../config';
import type { Card } from '../game/types';

export interface LocalOwnDeck { id: string; name: string; sdeck: boolean; color: string; code: string | null; version: number; cards: Card[] }

const HUES = ['#9fe870', '#b7a6ff', '#ffb86b', '#ff8fa3', '#7fd8ff', '#ffd866', '#c3f5a0', '#f7a8ff', '#8ef0d0', '#ffcf9e', '#a8c8ff', '#e2f56b'];
const MAX_DECKS = 100;
const MAX_CARDS = 500;

const clean = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim();
const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

function deckName(raw: unknown): string {
  const n = clean(raw);
  if (/\.sdeck$/i.test(n)) throw new AppError('SDECK_NOT_ALLOWED');
  if (!n) throw new AppError('DECK_NAME_EMPTY');
  if (n.length > LIMITS.deckName) throw new AppError('INVALID_INPUT');
  return n;
}
function cardText(raw: unknown): string {
  const t = clean(raw);
  if (!t) throw new AppError('CARD_EMPTY');
  if (t.length > LIMITS.card) throw new AppError('INVALID_INPUT');
  return t;
}
function findDeck(own: LocalOwnDeck[], id: unknown): LocalOwnDeck {
  const d = own.find((x) => x.id === id);
  if (!d) throw new AppError('DECK_NOT_FOUND');
  return d;
}
function findCard(own: LocalOwnDeck[], id: unknown): { d: LocalOwnDeck; i: number } {
  for (const d of own) {
    const i = d.cards.findIndex((c) => c.id === id);
    if (i >= 0) return { d, i };
  }
  throw new AppError('CARD_NOT_FOUND');
}

/**
 * Führt eine Bibliotheks-Operation lokal aus. Gibt die neue Deckliste zurück (Original bleibt
 * unverändert) und bei create_deck die neue ID.
 */
export function localLibCall(own: readonly LocalOwnDeck[], fn: string, a: Record<string, unknown>): { own: LocalOwnDeck[]; id?: string } {
  const next: LocalOwnDeck[] = own.map((d) => ({ ...d, cards: d.cards.map((c) => ({ ...c })) }));
  const touch = (d: LocalOwnDeck) => (d.version += 1);
  switch (fn) {
    case 'create_deck': {
      const name = deckName(a.p_name);
      if (next.length >= MAX_DECKS) throw new AppError('LIMIT_REACHED');
      const id = newId();
      next.push({ id, name, sdeck: false, color: HUES[next.length % HUES.length], code: null, version: 1, cards: [] });
      return { own: next, id };
    }
    case 'rename_deck': {
      const d = findDeck(next, a.p_deck);
      d.name = deckName(String(a.p_name ?? '').replace(/\.sdeck\s*$/i, ''));
      touch(d);
      return { own: next };
    }
    case 'delete_deck':
      findDeck(next, a.p_deck);
      return { own: next.filter((d) => d.id !== a.p_deck) };
    case 'add_card': {
      const d = findDeck(next, a.p_deck);
      if (d.cards.length >= MAX_CARDS) throw new AppError('LIMIT_REACHED');
      d.cards.push({ id: newId(), text: cardText(a.p_text) });
      touch(d);
      return { own: next };
    }
    case 'update_card': {
      const { d, i } = findCard(next, a.p_card);
      d.cards[i].text = cardText(a.p_text);
      touch(d);
      return { own: next };
    }
    case 'delete_card': {
      const { d, i } = findCard(next, a.p_card);
      d.cards.splice(i, 1);
      touch(d);
      return { own: next };
    }
    case 'duplicate_card': {
      const { d, i } = findCard(next, a.p_card);
      if (d.cards.length >= MAX_CARDS) throw new AppError('LIMIT_REACHED');
      d.cards.splice(i + 1, 0, { id: newId(), text: d.cards[i].text });
      touch(d);
      return { own: next };
    }
    case 'move_card': {
      const { d, i } = findCard(next, a.p_card);
      const to = findDeck(next, a.p_to);
      if (to.id === d.id) return { own: next };
      if (to.cards.length >= MAX_CARDS) throw new AppError('LIMIT_REACHED');
      const [c] = d.cards.splice(i, 1);
      to.cards.push(c);
      touch(d);
      touch(to);
      return { own: next };
    }
    default:
      throw new AppError('NO_BACKEND');
  }
}
