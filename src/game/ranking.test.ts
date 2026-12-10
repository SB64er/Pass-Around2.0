import { describe, expect, it } from 'vitest';
import { addPlayer, awardPoint, cleanName, duplicateNames, removePlayer } from './players';
import { pointsLabel, rank } from './ranking';

describe('Rangliste', () => {
  it('sortiert nach Punkten mit gleichen Plätzen bei Gleichstand', () => {
    const r = rank([
      { id: 1, name: 'A', score: 1 },
      { id: 2, name: 'B', score: 3 },
      { id: 3, name: 'C', score: 3 },
      { id: 4, name: 'D', score: 0 },
    ]);
    expect(r.map((x) => [x.item.name, x.place])).toEqual([
      ['B', 1],
      ['C', 1],
      ['A', 3],
      ['D', 4],
    ]);
  });
  it('Punktebeschriftung', () => {
    expect(pointsLabel(1)).toBe('1 Punkt');
    expect(pointsLabel(2)).toBe('2 Punkte');
  });
});

describe('Spieler (lokal)', () => {
  const two = [
    { id: 1, name: 'Lena', score: 0 },
    { id: 2, name: 'Noah', score: 0 },
  ];
  it('min. 2 und max. 8 Spieler', () => {
    expect(removePlayer(two, 1)).toHaveLength(2);
    let p = two;
    for (let i = 0; i < 10; i++) p = addPlayer(p);
    expect(p).toHaveLength(8);
    expect(new Set(p.map((x) => x.id)).size).toBe(8);
    expect(removePlayer(p, 3)).toHaveLength(7);
  });
  it('Punkt geht nur an den Gewinner, bisherige Punkte bleiben', () => {
    const p = awardPoint(awardPoint(two, 2), 2);
    expect(p.map((x) => x.score)).toEqual([0, 2]);
  });
  it('erkennt doppelte Namen unabhängig von Gross-/Kleinschreibung', () => {
    expect(duplicateNames([{ name: 'Lena' }, { name: ' lena ' }, { name: '' }, { name: '' }])).toEqual(new Set(['lena']));
  });
  it('bereinigt Namen', () => {
    expect(cleanName('  Max   Muster  ')).toBe('Max Muster');
    expect(cleanName('x'.repeat(30))).toHaveLength(16);
  });
});
