/** Kartenthema / Kategorie. */
export interface Category {
  id: string;
  name: string;
  color: string;
}

/** Eine Fragekarte. */
export interface Card {
  id: string;
  category: string;
  text: string;
  /** true für vom Nutzer erstellte Karten. */
  custom?: boolean;
}

export type GameMode = 'one' | 'wild' | 'best';

export const GAME_MODES: readonly GameMode[] = ['one', 'wild', 'best'];

export interface LocalPlayer {
  id: number;
  name: string;
  score: number;
}
