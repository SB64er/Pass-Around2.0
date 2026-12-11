# CLAUDE.md – Leitfaden für Pass Around 2.0

**Immer den aktuellen Stand aus diesem Repository als Grundlage verwenden.** Keine Neuentwicklung,
kein neues Projekt und kein zusätzliches Repository, wenn nur Funktionen geändert werden sollen.
Die ältere, bereits veröffentlichte Pass-Around-App ist ein anderes Projekt und wird hier nicht berührt.

## Grundidee

Gesellschaftliches Fragen-/Kartenspiel für Erwachsene (18+) mit Ursprung in der Cannabis-Kultur,
spielbar auch ohne Konsum. PWA, mobil zuerst (iPhone). UI-Sprache Deutsch (Schweizer Schreibweise,
kein «ß»), optional Englisch. Modusnamen bleiben englisch: *One Card*, *Wild Cards*, *Best Answer*
(online mit Zusatz «Online»).

## Verbindliche Entscheide des Projektinhabers

- Design = bestätigter Prototyp (schwarz/grün, Syne + Inter, Fächer-Logo). Keine Neugestaltung.
- Konto = nur Spielername, an das Gerät gebunden (anonyme Supabase-Sitzung). Kein Passkey, keine E-Mail.
- Best Answer: Plätze 1/2/3 → 3/2/1 Punkte; zwei Spieler gleichauf auf Platz 1 → je 2, auf Platz 2 → je 1,
  auf Platz 3 → je 0. Gleichstand von drei oder mehr **auf Platz 1–3** → ganze Runde ohne Punkte
  (`VOID_TIE_SCOPE = 'podium'`). TS (`src/game/scoring.ts`) und SQL (`_score_round`) müssen identisch
  bleiben – gemeinsame Testfälle in `src/game/scoring.cases.ts`.
- Keine Push-Benachrichtigungen, kein Text-/Videochat, Sprachchat wird nie aufgezeichnet.
- Veröffentlichung über GitHub Pages + kostenloses Supabase (Entscheid 2026-12-11; öffentliche Werte in
  `.env.production`). Vorher kurz «nur GitHub, ohne Server» – der lokale Modus bleibt erhalten: Ohne Supabase-Werte
  läuft die App im lokalen Modus (`isLocalOnly()`): eigene Decks über `src/state/localLib.ts`, Online-Bereiche
  ausgeblendet. Online-Code bleibt erhalten und funktionsfähig.
- Keine kostenpflichtigen Dienste, keine Veröffentlichung und keine destruktiven Änderungen ohne Zustimmung.
- Originalfragen (`data/Pass_Around_Kartenliste.txt`) nie umformulieren, ersetzen oder umsortieren.
  `src/data/standardDecks.ts` und die Seed-Migration werden mit `npm run cards:import` erzeugt.

## Aufbau

Siehe [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md). Kurz:
- `src/core/` Templating (`html```, escapet alles), Navigation/Dialoge (`ui.ts`), Icons, Feedback.
- `src/screens/` Bildschirme `S.<name>` und Aktionen `A.<name>` (Ereignis-Delegation über `data-a`/`data-v`).
  Rückfrage bei System-Zurück über `GUARD`, Live-Neuzeichnen über `LIVE_SCREENS`/`LIVE`.
- `src/state/app.ts` Konto, Einstellungen, Bibliothek, Sync. `src/online/` Supabase, Lobby, Sprachchat.
- `src/game/` reine, getestete Logik. `src/config.ts` alle Konstanten und Limits.
- `supabase/migrations/` Backend. **Schema-Änderungen immer als neue Migration**; eingespielte
  Migrationen nie ändern.

## Regeln

1. Keine direkten Tabellenzugriffe vom Client – nur `SECURITY DEFINER`-RPCs mit `set search_path = ''`,
   Prüfung von Sitzung, Rolle, Phase und Limits. Neue öffentliche RPCs in `…_grants.sql` freigeben.
   Fehlversuche bei Codes über `_soft_err` (zählen fürs Rate-Limit).
2. Limits in `src/config.ts` **und** SQL konsistent halten (Name 2–20, Lobby-Name 30, Deck-Name 40,
   Karte 160, Antwort 200, Lobby 10 Spieler).
3. Nie `innerHTML` mit ungeprüften Daten; immer `html```. `raw()` nur für statische eigene Inhalte.
4. Keine funktionslosen Buttons. Jede Aktion: Ladezustand + verständliche deutsche Fehlermeldung
   (`src/online/errors.ts`). Bestätigungen mit `confirmD()`/`dialog()`, nie `window.confirm`.
5. Keine geheimen Schlüssel im Code/Repository. Frontend nur `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`.
6. Keine simulierten Spieler im Produktivcode. `e2e/support/rpc-bridge.mjs` ist reine Testinfrastruktur.
7. Keine unnötigen Abhängigkeiten.
8. Nach Änderungen: `npm run typecheck && npm test && npm run build`; Backend: `npm run test:db`;
   UI: `npm run test:e2e -- --trace off` (mit `E2E_DATABASE_URL` auch Online-Tests).
9. CHANGELOG pflegen, Version in `package.json` erhöhen (wird in der App angezeigt).
10. Nur Testergebnisse behaupten, die tatsächlich gelaufen sind.

## Befehle

```bash
npm install
npm run dev
npm run typecheck && npm test && npm run build
DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres npm run test:db
npm run test:e2e -- --trace off
E2E_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres npm run test:e2e -- --trace off
npm run cards:import
```
