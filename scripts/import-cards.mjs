#!/usr/bin/env node
/**
 * Importiert die Original-Kartenliste (data/Pass_Around_Kartenliste.txt)
 * und erzeugt daraus src/data/originalCards.ts.
 *
 * Regeln:
 *  - Fragetexte und Kategorienamen werden 1:1 übernommen (keine Änderungen).
 *  - Jede Karte erhält eine stabile, eindeutige ID: <kategorie-slug>-<laufnummer>.
 *  - Das Skript bricht ab, wenn die Anzahl Karten/Kategorien nicht mit den
 *    Angaben in der Datei übereinstimmt.
 *
 * Neue Original-Karten: In der TXT-Datei unten in der passenden Kategorie
 * ergänzen (Zähler in Klammern anpassen) und `npm run cards:import` ausführen.
 * Bestehende IDs bleiben dabei stabil, solange die Reihenfolge erhalten bleibt.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'data/Pass_Around_Kartenliste.txt');
const out = resolve(root, 'src/data/originalCards.ts');

/** Farbpalette (iOS-Systemfarben) – Reihenfolge entspricht den Kategorien. */
const COLORS = [
  '#30D158', '#64D2FF', '#0A84FF', '#FF9F0A', '#BF5AF2', '#FF375F',
  '#FFD60A', '#AC8E68', '#5E5CE6', '#FF453A', '#66D4CF', '#A3E635',
];

export function slugify(name) {
  return name
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function parseCardList(text) {
  const lines = text.split(/\r?\n/);
  const header = lines.find((l) => /\d+\s+Karten\s*\|\s*\d+\s+Kategorien/.test(l));
  if (!header) throw new Error('Kopfzeile «NN Karten | NN Kategorien» nicht gefunden');
  const [, totalCards, totalCats] = header.match(/(\d+)\s+Karten\s*\|\s*(\d+)\s+Kategorien/).map(Number);

  const categories = [];
  let current = null;
  for (const raw of lines) {
    const line = raw.trimEnd();
    const cat = line.match(/^(\d+)\.\s+(.+?)\s+\((\d+)\)$/);
    if (cat) {
      current = { order: Number(cat[1]), name: cat[2], expected: Number(cat[3]), questions: [] };
      categories.push(current);
      continue;
    }
    if (line.startsWith('- ')) {
      if (!current) throw new Error(`Frage ohne Kategorie: ${line}`);
      current.questions.push(line.slice(2));
    }
  }
  if (categories.length !== totalCats) {
    throw new Error(`Erwartet ${totalCats} Kategorien, gefunden ${categories.length}`);
  }
  for (const c of categories) {
    if (c.questions.length !== c.expected) {
      throw new Error(`Kategorie «${c.name}»: erwartet ${c.expected}, gefunden ${c.questions.length}`);
    }
  }
  const count = categories.reduce((n, c) => n + c.questions.length, 0);
  if (count !== totalCards) throw new Error(`Erwartet ${totalCards} Karten, gefunden ${count}`);
  return { totalCards, totalCats, categories };
}

function main() {
  const { categories } = parseCardList(readFileSync(src, 'utf8'));
  const cats = categories.map((c, i) => ({
    id: slugify(c.name),
    name: c.name,
    color: COLORS[i % COLORS.length],
  }));
  const cards = categories.flatMap((c, i) =>
    c.questions.map((q, k) => ({
      id: `${cats[i].id}-${String(k + 1).padStart(2, '0')}`,
      category: cats[i].id,
      text: q,
    })),
  );
  const ids = new Set(cards.map((c) => c.id));
  if (ids.size !== cards.length) throw new Error('Doppelte Karten-IDs');

  const body = `// AUTOMATISCH ERZEUGT von scripts/import-cards.mjs – nicht von Hand bearbeiten.
// Quelle: data/Pass_Around_Kartenliste.txt (${cards.length} Karten, ${cats.length} Kategorien)
import type { Card, Category } from '../game/types';

export const ORIGINAL_CATEGORIES: readonly Category[] = ${JSON.stringify(cats, null, 2)};

export const ORIGINAL_CARDS: readonly Card[] = ${JSON.stringify(cards, null, 2)};
`;
  writeFileSync(out, body);
  console.log(`✓ ${cards.length} Karten in ${cats.length} Kategorien nach ${out} geschrieben`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
