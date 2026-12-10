/**
 * Gemeinsame Testfälle für die Punktevergabe. Werden von den Vitest-Tests (TypeScript)
 * UND von den Datenbank-Tests (scripts/db-test.mjs → public._score_round) verwendet,
 * damit lokal und online garantiert identisch gerechnet wird.
 *
 * votes: Stimmen je Spieler (Eingabereihenfolge), points: erwartete Punkte in derselben Reihenfolge.
 */
export interface ScoringCase {
  name: string;
  votes: number[];
  points: number[];
  places: number[];
  voided: boolean;
}

export const SCORING_CASES: ScoringCase[] = [
  { name: 'eindeutige Plätze 1–3', votes: [3, 2, 1], points: [3, 2, 1], places: [1, 2, 3], voided: false },
  { name: 'ab Platz 4 keine Punkte', votes: [4, 3, 2, 1, 0], points: [3, 2, 1, 0, 0], places: [1, 2, 3, 4, 5], voided: false },
  { name: 'Reihenfolge der Eingabe egal', votes: [1, 3, 0, 2], points: [1, 3, 0, 2], places: [3, 1, 4, 2], voided: false },
  { name: 'zwei teilen Platz 1 → je 2, Platz 3 → 1', votes: [2, 2, 1, 0], points: [2, 2, 1, 0], places: [1, 1, 3, 4], voided: false },
  { name: 'zwei teilen Platz 2 → je 1', votes: [3, 1, 1, 0], points: [3, 1, 1, 0], places: [1, 2, 2, 4], voided: false },
  { name: 'zwei teilen Platz 3 → je 0', votes: [3, 2, 1, 1], points: [3, 2, 0, 0], places: [1, 2, 3, 3], voided: false },
  { name: 'zwei teilen Platz 4 → je 0', votes: [4, 3, 2, 1, 1], points: [3, 2, 1, 0, 0], places: [1, 2, 3, 4, 4], voided: false },
  { name: 'drei auf Platz 1 (alle mit Stimmen)', votes: [2, 2, 2, 0], points: [0, 0, 0, 0], places: [1, 1, 1, 4], voided: true },
  { name: 'zwei Gleichstände (Platz 1 und 3)', votes: [2, 2, 1, 1], points: [2, 2, 0, 0], places: [1, 1, 3, 3], voided: false },
  { name: 'drei auf Platz 1 → Runde punktlos', votes: [1, 1, 1], points: [0, 0, 0], places: [1, 1, 1], voided: true },
  { name: 'drei auf Platz 2 → Runde punktlos', votes: [3, 1, 1, 1], points: [0, 0, 0, 0], places: [1, 2, 2, 2], voided: true },
  { name: 'drei mit 0 Stimmen zählen nicht als Gleichstand', votes: [3, 2, 0, 0, 0], points: [3, 2, 0, 0, 0], places: [1, 2, 3, 3, 3], voided: false },
  { name: 'drei auf Platz 3 mit Stimmen → Runde punktlos', votes: [4, 3, 1, 1, 1], points: [0, 0, 0, 0, 0], places: [1, 2, 3, 3, 3], voided: true },
  { name: 'drei auf Platz 4 → Punkte bleiben', votes: [3, 2, 1, 0, 0, 0], points: [3, 2, 1, 0, 0, 0], places: [1, 2, 3, 4, 4, 4], voided: false },
  { name: 'vier auf Platz 1 → Runde punktlos', votes: [1, 1, 1, 1], points: [0, 0, 0, 0], places: [1, 1, 1, 1], voided: true },
  { name: 'drei Spieler 2-1-0', votes: [0, 2, 1], points: [0, 3, 2], places: [3, 1, 2], voided: false },
  { name: '0 Stimmen = 0 Punkte, auch auf Platz 3', votes: [2, 1, 0], points: [3, 2, 0], places: [1, 2, 3], voided: false },
  { name: 'zwei auf Platz 1, Rest ohne Stimmen', votes: [2, 2, 0, 0], points: [2, 2, 0, 0], places: [1, 1, 3, 3], voided: false },
  { name: 'alle ohne Stimmen', votes: [0, 0, 0], points: [0, 0, 0], places: [1, 1, 1], voided: false },
  { name: 'drei auf Platz 4 mit Stimmen → Punkte bleiben', votes: [5, 4, 3, 1, 1, 1], points: [3, 2, 1, 0, 0, 0], places: [1, 2, 3, 4, 4, 4], voided: false },
];
