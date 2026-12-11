import { describe, expect, it } from 'vitest';
import { scoreRound, tallyVotes } from './scoring';
import { SCORING_CASES } from './scoring.cases';

describe('Punktevergabe Best Answer', () => {
  for (const c of SCORING_CASES) {
    it(c.name, () => {
      const r = scoreRound(c.votes.map((votes, i) => ({ id: i, votes })));
      const byId = new Map(r.scores.map((s) => [s.id, s]));
      expect(c.votes.map((_, i) => byId.get(i)!.points)).toEqual(c.points);
      expect(c.votes.map((_, i) => byId.get(i)!.place)).toEqual(c.places);
      expect(r.voided).toBe(c.voided);
    });
  }

  it('Geltungsbereich "all": drei auf Platz 4 machen die Runde punktlos', () => {
    const r = scoreRound([5, 4, 3, 1, 1, 1].map((votes, i) => ({ id: i, votes })), "all");
    expect(r.voided).toBe(true);
    expect(r.scores.every((s) => s.points === 0)).toBe(true);
  });

  it('Rangliste ist sortiert und stabil', () => {
    const r = scoreRound([
      { id: 'a', votes: 1 },
      { id: 'b', votes: 2 },
      { id: 'c', votes: 1 },
    ]);
    expect(r.scores.map((s) => s.id)).toEqual(['b', 'a', 'c']);
  });

  it('zählt Stimmen, ignoriert unbekannte Ziele', () => {
    expect(tallyVotes(['a', 'b', 'c'], ['a', 'a', 'c', 'x'])).toEqual([
      { id: 'a', votes: 2 },
      { id: 'b', votes: 0 },
      { id: 'c', votes: 1 },
    ]);
  });

  it('Gesamtsumme der Punkte nie grösser als 6', () => {
    for (let n = 3; n <= 10; n++) {
      for (let t = 0; t < 200; t++) {
        const votes = Array.from({ length: n }, () => 0);
        for (let v = 0; v < n; v++) votes[Math.floor(Math.random() * n)]++;
        const r = scoreRound(votes.map((x, i) => ({ id: i, votes: x })));
        expect(r.scores.reduce((s, x) => s + x.points, 0)).toBeLessThanOrEqual(6);
      }
    }
  });
});
