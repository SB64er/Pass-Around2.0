/**
 * Kartenauswahl ohne vorzeitige Wiederholung.
 *
 * Ein Durchgang ("cycle") enthält jede verfügbare Karte genau einmal. Erst wenn alle
 * verfügbaren Karten gezogen wurden, beginnt ein neuer Durchgang. Ändert sich der
 * verfügbare Bestand (Themen an/aus, Karten bearbeitet), wird das berücksichtigt.
 * Die Logik ist rein (keine Seiteneffekte) und serialisierbar – sie wird auch als
 * Vorlage für die serverseitige Ziehung verwendet.
 */
export interface DeckState {
  /** In diesem Durchgang bereits gezeigte Karten-IDs (inkl. aktueller Karte). */
  played: string[];
  /** Aktuell angezeigte Karte. */
  current: string | null;
  /** Gesamtzahl gezogener Karten in diesem Spiel. */
  drawn: number;
}

export type Rng = () => number;

export const emptyDeck = (): DeckState => ({ played: [], current: null, drawn: 0 });

export function pickRandom<T>(items: readonly T[], rng: Rng = Math.random): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Zieht die nächste Karte. Gibt null als current zurück, wenn keine Karten verfügbar sind. */
export function drawNext(state: DeckState, available: readonly string[], rng: Rng = Math.random): DeckState {
  if (available.length === 0) return { ...state, current: null };
  const avail = new Set(available);
  let played = state.played.filter((id) => avail.has(id));
  let candidates = available.filter((id) => !played.includes(id));
  if (candidates.length === 0) {
    // Neuer Durchgang – die gerade gezeigte Karte nicht direkt wiederholen.
    played = [];
    candidates = available.length > 1 ? available.filter((id) => id !== state.current) : available.slice();
  }
  const next = pickRandom(candidates, rng);
  return { played: [...played, next], current: next, drawn: state.drawn + 1 };
}

/** Stellt sicher, dass die aktuelle Karte noch verfügbar ist – sonst wird neu gezogen. */
export function ensureCurrent(state: DeckState, available: readonly string[], rng: Rng = Math.random): DeckState {
  if (state.current && available.includes(state.current)) return state;
  if (available.length === 0) return { ...state, current: null };
  return drawNext({ ...state, drawn: Math.max(0, state.drawn - (state.current ? 1 : 0)) }, available, rng);
}
