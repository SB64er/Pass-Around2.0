#!/usr/bin/env node
/**
 * Importiert die Original-Kartenliste (data/Pass_Around_Kartenliste.txt) und erzeugt:
 *   - src/data/standardDecks.ts                         (Frontend, offline verfügbar)
 *   - supabase/migrations/20261210000300_standard_decks.sql (Backend, Standarddecks)
 *
 * Regeln:
 *  - Fragetexte und Themennamen werden 1:1 übernommen (keine Änderungen).
 *  - Jedes Thema wird ein Standarddeck mit stabiler ID std<N> (Reihenfolge der Datei),
 *    jede Karte erhält die stabile ID s<N>-<M> (wie im bestätigten Prototyp).
 *  - Abbruch, wenn die Anzahl Karten/Themen nicht mit den Angaben in der Datei übereinstimmt.
 *
 * Neue Karten: In der TXT-Datei unten im passenden Thema ergänzen (Zähler anpassen), Skript
 * ausführen und die erzeugte SQL-Datei als NEUE Migration einspielen (bestehende Migrationen
 * nach dem ersten Deployment nicht mehr verändern – Skript dann mit --migration <name> aufrufen).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'data/Pass_Around_Kartenliste.txt');
const outTs = resolve(root, 'src/data/standardDecks.ts');
const migArg = process.argv.indexOf('--migration');
const outSql = resolve(
  root,
  'supabase/migrations',
  migArg > 0 ? process.argv[migArg + 1] : '20261210000300_standard_decks.sql',
);

/** Deckfarben aus dem bestätigten Prototyp (HUES). */
export const HUES = ['#9fe870', '#b7a6ff', '#ffb86b', '#ff8fa3', '#7fd8ff', '#ffd866', '#c3f5a0', '#f7a8ff', '#8ef0d0', '#ffcf9e', '#a8c8ff', '#e2f56b'];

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
      current = { name: cat[2], expected: Number(cat[3]), questions: [] };
      categories.push(current);
      continue;
    }
    if (line.startsWith('- ')) {
      if (!current) throw new Error(`Frage ohne Kategorie: ${line}`);
      current.questions.push(line.slice(2));
    }
  }
  if (categories.length !== totalCats) throw new Error(`Erwartet ${totalCats} Kategorien, gefunden ${categories.length}`);
  for (const c of categories) {
    if (c.questions.length !== c.expected) throw new Error(`«${c.name}»: erwartet ${c.expected}, gefunden ${c.questions.length}`);
  }
  const count = categories.reduce((n, c) => n + c.questions.length, 0);
  if (count !== totalCards) throw new Error(`Erwartet ${totalCards} Karten, gefunden ${count}`);
  return categories;
}

export function buildDecks(categories) {
  return categories.map((c, i) => ({
    id: `std${i + 1}`,
    name: c.name,
    color: HUES[i % HUES.length],
    cards: c.questions.map((q, j) => ({ id: `s${i + 1}-${j + 1}`, text: q })),
  }));
}

const sq = (s) => `'${String(s).replace(/'/g, "''")}'`;

function main() {
  const decks = buildDecks(parseCardList(readFileSync(src, 'utf8')));
  const total = decks.reduce((n, d) => n + d.cards.length, 0);
  writeFileSync(
    outTs,
    `// AUTOMATISCH ERZEUGT von scripts/import-cards.mjs – nicht von Hand bearbeiten.
// Quelle: data/Pass_Around_Kartenliste.txt (${total} Karten, ${decks.length} Standarddecks)
import type { StdDeck } from '../game/types';

export const STANDARD_DECKS: readonly StdDeck[] = ${JSON.stringify(decks, null, 2)};
`,
  );
  const rows = [];
  decks.forEach((d, i) => {
    rows.push(
      `insert into public.decks (id, owner_id, kind, name, color, version) values (${sq(d.id)}, null, 'std', ${sq(d.name)}, ${sq(d.color)}, 1)\n  on conflict (id) do update set name = excluded.name, color = excluded.color, updated_at = now();`,
    );
    d.cards.forEach((c, j) =>
      rows.push(
        `insert into public.deck_cards (id, deck_id, text, pos) values (${sq(c.id)}, ${sq(d.id)}, ${sq(c.text)}, ${j + 1})\n  on conflict (id) do update set text = excluded.text, pos = excluded.pos, updated_at = now();`,
      ),
    );
    void i;
  });
  writeFileSync(
    outSql,
    `-- AUTOMATISCH ERZEUGT von scripts/import-cards.mjs – Standarddecks (${total} Karten, ${decks.length} Decks).
-- Quelle: data/Pass_Around_Kartenliste.txt. Fragetexte unverändert übernommen.
${rows.join('\n')}
`,
  );
  console.log(`✓ ${total} Karten in ${decks.length} Standarddecks → ${outTs} und ${outSql}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
