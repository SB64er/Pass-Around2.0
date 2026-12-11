/** Gemeinsame Typen der Spiellogik (rein, ohne DOM). */
export interface Card {
  id: string;
  text: string;
}

/** Standarddeck aus data/Pass_Around_Kartenliste.txt (generiert). */
export interface StdDeck {
  id: string;
  name: string;
  color: string;
  cards: readonly Card[];
}

/** Herkunft eines Decks in der Sammlung. */
export type DeckKind = 'std' | 'own' | 'sdeckOwn' | 'extra' | 'sdeck';

/** Deck, wie es in der Sammlung angezeigt wird (inkl. persönlicher Aktivierung). */
export interface Deck {
  id: string;
  kind: DeckKind;
  name: string;
  color: string;
  cards: readonly Card[];
  creator?: string;
  /** Zusatzdeck: Live-Synchronisation an (SDecks: immer live). */
  live?: boolean;
  /** Zusatzdeck: Original wurde gelöscht (nur noch feste Kopie). */
  orphaned?: boolean;
  /** Eigenes Deck: Deck-Code zum Teilen. */
  code?: string | null;
  /** Deck ist aktiviert. */
  on: boolean;
  /** Deaktivierte Einzelkarten (Karten-IDs). */
  off: ReadonlySet<string>;
  enabledCount: number;
  editable: boolean;
}

/** Karte in einem Spiel-Pool. */
export interface PoolCard extends Card {
  deck: string;
  color: string;
}

export type ModeKey = 'one' | 'wild' | 'best';

export interface LocalPlayer {
  id: string;
  name: string;
}
