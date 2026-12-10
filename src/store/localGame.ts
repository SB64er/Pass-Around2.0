import { LIMITS, STORAGE_KEYS } from '../config/app';
import { drawNext, emptyDeck, ensureCurrent, type DeckState } from '../game/deck';
import { addPlayer, awardPoint, cleanName, removePlayer } from '../game/players';
import type { GameMode, LocalPlayer } from '../game/types';
import { readJSON, removeKey, writeJSON } from '../lib/storage';
import { createStore, useStore } from './createStore';

/** Zustand eines lokalen Spiels (ein Smartphone für alle). */
export interface LocalGame {
  mode: GameMode;
  deck: DeckState;
  round: number;
  players: LocalPlayer[];
  winnerSel: number | null;
  /** Gewinner der zuletzt abgeschlossenen Runde (Best Answer). */
  lastWinner: number | null;
  /** true, sobald in der aktuellen Runde ein Punkt vergeben wurde. */
  awarded: boolean;
}

const DEFAULT_PLAYERS: LocalPlayer[] = [
  { id: 1, name: '', score: 0 },
  { id: 2, name: '', score: 0 },
];

// Aktives Spiel lebt in der sessionStorage: übersteht Reload, nicht aber das Schliessen.
export const localGameStore = createStore<LocalGame | null>(
  readJSON<LocalGame | null>(STORAGE_KEYS.localGame, null, 'session'),
  (g) => (g ? writeJSON(STORAGE_KEYS.localGame, g, 'session') : removeKey(STORAGE_KEYS.localGame, 'session')),
);
export const useLocalGame = () => useStore(localGameStore);

// Spielerliste für Best Answer wird für die nächste Runde gemerkt.
export const playerSetupStore = createStore<LocalPlayer[]>(
  (() => {
    const p = readJSON<LocalPlayer[]>(STORAGE_KEYS.localPlayers, DEFAULT_PLAYERS);
    return Array.isArray(p) && p.length >= LIMITS.minLocalPlayers
      ? p.slice(0, LIMITS.maxLocalPlayers).map((x, i) => ({ id: Number(x.id) || i + 1, name: String(x.name ?? ''), score: 0 }))
      : DEFAULT_PLAYERS;
  })(),
  (p) => writeJSON(STORAGE_KEYS.localPlayers, p),
);
export const usePlayerSetup = () => useStore(playerSetupStore);

export const setup = {
  add: () => playerSetupStore.set((p) => addPlayer(p)),
  remove: (id: number) => playerSetupStore.set((p) => removePlayer(p, id)),
  rename: (id: number, name: string) =>
    playerSetupStore.set((p) => p.map((x) => (x.id === id ? { ...x, name: name.slice(0, LIMITS.maxNameLength) } : x))),
};

export function startLocalGame(mode: GameMode, available: string[]): boolean {
  if (available.length === 0) return false;
  const players =
    mode === 'best'
      ? playerSetupStore.get().map((p, i) => ({ id: p.id, name: cleanName(p.name) || `Spieler ${i + 1}`, score: 0 }))
      : [];
  if (mode === 'best' && players.length < LIMITS.minLocalPlayers) return false;
  localGameStore.set({
    mode,
    deck: drawNext(emptyDeck(), available),
    round: 1,
    players,
    winnerSel: null,
    lastWinner: null,
    awarded: false,
  });
  return true;
}

export function nextLocalCard(available: string[]): void {
  localGameStore.set((g) => (g ? { ...g, deck: drawNext(g.deck, available) } : g));
}

/** Korrigiert die aktuelle Karte, falls sie inzwischen deaktiviert/gelöscht wurde. */
export function syncLocalDeck(available: string[]): void {
  const g = localGameStore.get();
  if (!g) return;
  const deck = ensureCurrent(g.deck, available);
  if (deck !== g.deck) localGameStore.set({ ...g, deck });
}

export function selectWinner(id: number): void {
  localGameStore.set((g) => (g ? { ...g, winnerSel: id } : g));
}

/** Vergibt den Punkt der aktuellen Runde (nur einmal pro Runde). */
export function awardLocalWinner(): LocalPlayer | null {
  const g = localGameStore.get();
  if (!g || g.winnerSel == null || g.awarded) return null;
  const winner = g.players.find((p) => p.id === g.winnerSel) ?? null;
  if (!winner) return null;
  localGameStore.set({ ...g, players: awardPoint(g.players, winner.id), lastWinner: winner.id, awarded: true });
  return winner;
}

export function newLocalRound(available: string[]): void {
  localGameStore.set((g) =>
    g ? { ...g, round: g.round + 1, winnerSel: null, awarded: false, deck: drawNext(g.deck, available) } : g,
  );
}

export function endLocalGame(): void {
  localGameStore.set(null);
}
