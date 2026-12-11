/**
 * Punktevergabe für Best Answer (lokal UND online – die SQL-Funktion
 * `public._score_round` in supabase/migrations implementiert exakt dieselben Regeln,
 * beide werden mit denselben Testfällen geprüft).
 *
 * Regeln (Entwicklungsprompt Kapitel 16):
 *  - Rangfolge nach erhaltenen Stimmen, Wettkampf-Rangfolge (1, 1, 3, …).
 *  - Platz 1 = 3 Punkte, Platz 2 = 2 Punkte, Platz 3 = 1 Punkt, ab Platz 4 = 0 Punkte.
 *  - Teilen sich zwei Spieler einen Platz, erhalten beide die Punkte des tieferen der beiden
 *    belegten Plätze (zwei auf Platz 1 → je 2, zwei auf Platz 2 → je 1, zwei auf Platz 3 → je 0).
 *  - Belegen drei oder mehr Spieler denselben Platz, werden in der gesamten Runde keine Punkte
 *    vergeben (Stimmen und Platzierungen werden trotzdem angezeigt).
 *    Geltungsbereich siehe VOID_TIE_SCOPE (Entscheid Simon, 10.12.2026: nur Platz 1–3).
 *  - Aus dem bestätigten Prototyp ("übrige Sonderfälle"): Spieler mit 0 Stimmen erhalten nie
 *    Punkte, teilen sich den letzten Platz und zählen NICHT für die Dreier-Gleichstandsregel.
 *  - Anzeige-Reihenfolge bei gleicher Stimmenzahl: alphabetisch nach Name (wie im Prototyp).
 */

/** Punkte pro Platz (Index 0 = Platz 1). */
export const PLACE_POINTS = [3, 2, 1] as const;

/**
 * Für welche Plätze ein Gleichstand von drei oder mehr Spielern die Runde punktlos macht:
 *  - 'podium': nur wenn der Gleichstand auf Platz 1, 2 oder 3 beginnt (Standard).
 *  - 'all':    bei jedem Platz, auch bei Spielern ohne Stimmen.
 * Muss mit `public._void_tie_scope()` in der Datenbank übereinstimmen.
 */
export type VoidTieScope = 'podium' | 'all';
export const VOID_TIE_SCOPE: VoidTieScope = 'podium';

export interface VoteEntry<Id = string> {
  id: Id;
  votes: number;
  name?: string;
}

export interface RoundScore<Id = string> {
  id: Id;
  votes: number;
  place: number;
  points: number;
}

export interface RoundResult<Id = string> {
  /** In Ranglisten-Reihenfolge (stabil: bei Gleichstand Eingabereihenfolge). */
  scores: RoundScore<Id>[];
  /** true, wenn wegen eines Gleichstands von ≥ 3 Spielern keine Punkte vergeben wurden. */
  voided: boolean;
}

export const pointsForPosition = (pos: number): number => (pos >= 1 && pos <= PLACE_POINTS.length ? PLACE_POINTS[pos - 1] : 0);

export function scoreRound<Id>(entries: readonly VoteEntry<Id>[], scope: VoidTieScope = VOID_TIE_SCOPE): RoundResult<Id> {
  const sorted = entries
    .map((e, i) => ({ e, i, votes: Math.max(0, Math.floor(e.votes)) }))
    .sort((a, b) => b.votes - a.votes || (a.e.name ?? '').localeCompare(b.e.name ?? '', 'de') || a.i - b.i);

  // Wettkampf-Rangfolge
  const places: number[] = [];
  sorted.forEach((s, k) => {
    places.push(k > 0 && s.votes === sorted[k - 1].votes ? places[k - 1] : k + 1);
  });

  // Gruppengrössen je Platz – nur Spieler mit Stimmen
  const groupSize = new Map<number, number>();
  sorted.forEach((s, k) => {
    if (s.votes > 0) groupSize.set(places[k], (groupSize.get(places[k]) ?? 0) + 1);
  });

  let voided = false;
  for (const [place, n] of groupSize) {
    if (n >= 3 && (scope === 'all' || place <= PLACE_POINTS.length)) voided = true;
  }

  const scores = sorted.map((s, k) => {
    const place = places[k];
    const n = groupSize.get(place) ?? 0;
    const points = voided || s.votes === 0 ? 0 : pointsForPosition(place + n - 1);
    return { id: s.e.id, votes: s.votes, place, points };
  });
  return { scores, voided };
}

export interface Totals<Id = string> {
  id: Id;
  name: string;
  pts: number;
}

/** Spielrangliste: Gleichstand bei der Gesamtpunktzahl ergibt denselben Platz (1, 1, 3). */
export function finalRank<Id, T extends Totals<Id>>(items: readonly T[]): (T & { place: number })[] {
  const s = items.slice().sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name, 'de'));
  let place = 0;
  let prev: number | null = null;
  return s.map((e, i) => {
    if (e.pts !== prev) {
      place = i + 1;
      prev = e.pts;
    }
    return { ...e, place };
  });
}

/** Zählt Stimmen je Ziel. Ziele ohne Stimmen erscheinen mit 0. */
export function tallyVotes<Id>(targets: readonly Id[], votes: readonly Id[]): VoteEntry<Id>[] {
  const counts = new Map<Id, number>(targets.map((t) => [t, 0]));
  for (const v of votes) if (counts.has(v)) counts.set(v, counts.get(v)! + 1);
  return targets.map((id) => ({ id, votes: counts.get(id)! }));
}
