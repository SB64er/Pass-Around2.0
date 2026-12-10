import { LIMITS } from '../config/app';
import type { LocalPlayer } from './types';

/** Avatar-Farben aus dem Designentwurf. */
export const AVATAR_COLORS = ['#FFD60A', '#64D2FF', '#FF9F0A', '#BF5AF2', '#FF6482', '#30D158', '#5E9CFF', '#C9A57B'];

export const avatarColor = (i: number) => AVATAR_COLORS[((i % AVATAR_COLORS.length) + AVATAR_COLORS.length) % AVATAR_COLORS.length];

export function initialOf(name: string, fallbackIndex: number): string {
  return ((name || '').trim().charAt(0) || String(fallbackIndex + 1)).toUpperCase();
}

export function displayName(p: { name: string }, i: number): string {
  return (p.name || '').trim() || `Spieler ${i + 1}`;
}

/** Entfernt überflüssige Leerzeichen und kürzt auf die maximale Länge. */
export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, LIMITS.maxNameLength);
}

export function addPlayer(players: LocalPlayer[]): LocalPlayer[] {
  if (players.length >= LIMITS.maxLocalPlayers) return players;
  const id = players.reduce((m, p) => Math.max(m, p.id), 0) + 1;
  return [...players, { id, name: '', score: 0 }];
}

export function removePlayer(players: LocalPlayer[], id: number): LocalPlayer[] {
  if (players.length <= LIMITS.minLocalPlayers) return players;
  return players.filter((p) => p.id !== id);
}

export function awardPoint(players: LocalPlayer[], winnerId: number): LocalPlayer[] {
  return players.map((p) => (p.id === winnerId ? { ...p, score: p.score + 1 } : p));
}

/** Findet doppelte Namen (Gross-/Kleinschreibung egal). Leere Namen werden ignoriert. */
export function duplicateNames(players: { name: string }[]): Set<string> {
  const seen = new Map<string, number>();
  for (const p of players) {
    const k = cleanName(p.name).toLowerCase();
    if (k) seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  return new Set([...seen].filter(([, n]) => n > 1).map(([k]) => k));
}
