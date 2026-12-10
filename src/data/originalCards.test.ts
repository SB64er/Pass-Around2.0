import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error – JS-Skript ohne Typdeklaration
import { parseCardList } from '../../scripts/import-cards.mjs';
import { ORIGINAL_CARDS, ORIGINAL_CATEGORIES } from './originalCards';

const source = readFileSync(resolve(__dirname, '../../data/Pass_Around_Kartenliste.txt'), 'utf8');
const parsed = parseCardList(source) as {
  totalCards: number;
  totalCats: number;
  categories: { name: string; expected: number; questions: string[] }[];
};

describe('Kartenimport', () => {
  it('enthält alle 85 Karten in 12 Kategorien', () => {
    expect(parsed.totalCards).toBe(85);
    expect(parsed.totalCats).toBe(12);
    expect(ORIGINAL_CARDS).toHaveLength(85);
    expect(ORIGINAL_CATEGORIES).toHaveLength(12);
  });

  it('übernimmt Kategorienamen exakt und in der Originalreihenfolge', () => {
    expect(ORIGINAL_CATEGORIES.map((c) => c.name)).toEqual(parsed.categories.map((c) => c.name));
  });

  it('übernimmt jede Frage wortgetreu und in der richtigen Kategorie', () => {
    for (const [i, cat] of parsed.categories.entries()) {
      const id = ORIGINAL_CATEGORIES[i].id;
      const texts = ORIGINAL_CARDS.filter((c) => c.category === id).map((c) => c.text);
      expect(texts).toEqual(cat.questions);
      expect(texts).toHaveLength(cat.expected);
    }
  });

  it('jede Frage aus der Datei kommt genau einmal vor', () => {
    const lines = source.split(/\r?\n/).filter((l: string) => l.startsWith('- ')).map((l: string) => l.slice(2).trimEnd());
    expect(lines).toHaveLength(85);
    expect(ORIGINAL_CARDS.map((c) => c.text).sort()).toEqual([...lines].sort());
  });

  it('hat eindeutige, stabile IDs und gültige Kategorien', () => {
    const ids = ORIGINAL_CARDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(85);
    const cats = new Set(ORIGINAL_CATEGORIES.map((c) => c.id));
    expect(new Set(ORIGINAL_CATEGORIES.map((c) => c.id)).size).toBe(12);
    for (const c of ORIGINAL_CARDS) expect(cats.has(c.category)).toBe(true);
    expect(ORIGINAL_CARDS[0]).toMatchObject({ id: 'weed-hash-01', text: 'Fav Strain' });
    expect(ORIGINAL_CARDS.at(-1)).toMatchObject({ id: 'lifestyle-aktivitaeten-06', text: 'Nenne öbis us em Grisig' });
  });

  it('erhält Sonderzeichen (Umlaute, typografische Apostrophe)', () => {
    expect(ORIGINAL_CARDS.some((c) => c.text === 'Was hesch stoned gsuecht, obwohl’s direkt vor dir gsi isch?')).toBe(true);
    expect(ORIGINAL_CARDS.some((c) => c.text === 'Lieber 10 % z’high oder 10 % zwenig high?')).toBe(true);
    expect(ORIGINAL_CARDS.some((c) => c.text === 'Welcher Film wird stoned 10× besser?')).toBe(true);
  });
});
