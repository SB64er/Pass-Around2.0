/**
 * Kartenstapel ohne Wiederholung: Jede Karte kommt genau einmal, bis der ganze Pool
 * durchgespielt ist. Danach wird neu gemischt – ohne die zuletzt gezogene Karte direkt
 * zu wiederholen.
 */
import type { PoolCard } from './types';

export interface Bag {
  pool: readonly PoolCard[];
  /** noch nicht gezogene Karten-IDs, in Ziehreihenfolge */
  left: string[];
  last: string | null;
}

export type Rng = () => number;

export function shuffle<T>(a: readonly T[], rnd: Rng = Math.random): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Schlüssel einer Karte im Pool (IDs sind nur pro Deck eindeutig, z. B. bei Kopien). */
export const poolKey = (c: PoolCard): string => `${c.deck}\u0000${c.id}`;

export function makeBag(pool: readonly PoolCard[], rnd: Rng = Math.random): Bag {
  const seen = new Set<string>();
  const uniq = pool.filter((c) => {
    const k = poolKey(c);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { pool: uniq, left: shuffle(uniq.map(poolKey), rnd), last: null };
}

/**
 * Zieht die nächste Karte. `exclude`: Karten, die gerade nicht gezogen werden dürfen
 * (z. B. Karten anderer Spieler in derselben Runde).
 */
export function draw(bag: Bag, exclude: readonly string[] = [], rnd: Rng = Math.random): PoolCard | null {
  if (!bag.pool.length) return null;
  const byKey = new Map(bag.pool.map((c) => [poolKey(c), c]));
  let cand = bag.left.filter((k) => !exclude.includes(k));
  if (!cand.length && bag.left.length) {
    // Rest des Durchgangs ist komplett ausgeschlossen → ausnahmsweise eine andere Karte
    const alt = bag.pool.filter((c) => !exclude.includes(poolKey(c)));
    if (!alt.length) return null;
    const c = alt[Math.floor(rnd() * alt.length)];
    return c;
  }
  if (!cand.length) {
    // neuer Durchgang: neu mischen, letzte Karte nicht direkt wiederholen
    const next = shuffle(bag.pool.map(poolKey), rnd);
    if (next.length > 1 && next[0] === bag.last) next.push(next.shift() as string);
    bag.left = next;
    cand = bag.left.filter((k) => !exclude.includes(k));
    if (!cand.length) return null;
  }
  const key = cand[0];
  bag.left = bag.left.filter((k) => k !== key);
  bag.last = key;
  return byKey.get(key) ?? null;
}
