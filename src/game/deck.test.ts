import { describe, expect, it } from 'vitest';
import { drawNext, emptyDeck, ensureCurrent, shuffle, type DeckState } from './deck';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `c${i}`);

function drawMany(available: string[], n: number, start: DeckState = emptyDeck()) {
  let s = start;
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    s = drawNext(s, available);
    out.push(s.current!);
  }
  return { s, out };
}

describe('Kartenstapel', () => {
  it('wiederholt keine Karte, bevor alle gezogen wurden', () => {
    const avail = ids(85);
    for (let run = 0; run < 20; run++) {
      const { out } = drawMany(avail, 85);
      expect(new Set(out).size).toBe(85);
    }
  });

  it('beginnt danach einen neuen Durchgang ohne direkte Wiederholung', () => {
    const avail = ids(5);
    for (let run = 0; run < 50; run++) {
      const { out } = drawMany(avail, 15);
      for (let i = 1; i < out.length; i++) expect(out[i]).not.toBe(out[i - 1]);
      expect(new Set(out.slice(5, 10)).size).toBe(5);
      expect(new Set(out.slice(10, 15)).size).toBe(5);
    }
  });

  it('zählt gezogene Karten', () => {
    expect(drawMany(ids(3), 7).s.drawn).toBe(7);
  });

  it('berücksichtigt geänderte verfügbare Karten (Themen an/aus)', () => {
    let s = drawNext(emptyDeck(), ids(10));
    s = drawNext(s, ['c1', 'c2']);
    expect(['c1', 'c2']).toContain(s.current);
    const { out } = drawMany(['x', 'y', 'z'], 3, s);
    expect(new Set(out)).toEqual(new Set(['x', 'y', 'z']));
  });

  it('liefert null bei leerem Bestand', () => {
    expect(drawNext(emptyDeck(), []).current).toBeNull();
  });

  it('funktioniert mit einer einzigen Karte', () => {
    const { out } = drawMany(['solo'], 3);
    expect(out).toEqual(['solo', 'solo', 'solo']);
  });

  it('ensureCurrent zieht neu, wenn die aktuelle Karte deaktiviert wurde', () => {
    const s = drawNext(emptyDeck(), ['a']);
    expect(ensureCurrent(s, ['a', 'b'])).toBe(s);
    const t = ensureCurrent(s, ['b']);
    expect(t.current).toBe('b');
    expect(t.drawn).toBe(1);
  });

  it('shuffle verändert die Elemente nicht', () => {
    const a = ids(30);
    expect(shuffle(a).sort()).toEqual([...a].sort());
  });
});
