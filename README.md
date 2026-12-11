# Pass Around 2.0

Das Fragen- und Kartenspiel für gute Runden – als installierbare Web-App (PWA) fürs iPhone und
jeden modernen Browser. Lokal mit einem Handy (auch offline) oder online in privaten Lobbys mit
Sprachchat. Für Erwachsene (18+); funktioniert auch ohne Konsum.

- **Lokal (offline):** One Card, Wild Cards (ab 2 Spielern, feste Reihenfolge), Best Answer
  (ab 3 Spielern, Handy weitergeben, Runden- und Endrangliste).
- **Online:** One Card, Wild Cards, Best Answer – private Lobbys bis 10 Spieler, Raumcode oder
  Einladung, Host-Funktionen, verdeckte Antworten, anonyme Abstimmung, Sprachchat (WebRTC, nie
  aufgezeichnet), 60 s Kulanz bei Verbindungsabbruch.
- **Decks:** 12 Standarddecks (85 Originalkarten), eigene Decks, Deck-Codes (live oder feste
  Kopie), Zusatzdecks, SDecks (Einmalcodes, nur vom Ersteller).
- **Konto:** nur Spielername, an das Gerät gebunden. Freunde, In-App-Benachrichtigungen, Profil
  mit Statistik.

**Veröffentlichung:** derzeit nur über GitHub Pages ohne Server (lokale Spiele und eigene Decks
auf dem Gerät). Die Online-Funktionen sind gebaut und werden mit einem Supabase-Projekt aktiv –
siehe [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Schnellstart

```bash
npm install
npm run dev          # http://localhost:5173 – ohne .env: rein lokaler Modus
```

Mit Server: `.env.example` nach `.env.local` kopieren und die **öffentlichen** Supabase-Werte
eintragen. Einrichtung des Backends: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Befehle

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver |
| `npm run typecheck` | TypeScript-Prüfung |
| `npm test` | Unit-Tests (Vitest) |
| `npm run build` / `npm run preview` | Produktions-Build / ansehen |
| `DATABASE_URL=postgres://… npm run test:db` | Backend-Tests gegen PostgreSQL ≥ 15 (Superuser) |
| `npm run test:e2e -- --trace off` | Browser-Tests lokale Modi |
| `E2E_DATABASE_URL=postgres://… npm run test:e2e -- --trace off` | + Online-Tests mit mehreren Geräten |
| `npm run cards:import` | `data/Pass_Around_Kartenliste.txt` → Standarddecks (Code + SQL) |

## Dokumentation

- [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md) – Aufbau, Datenfluss, Sicherheit
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) – Supabase einrichten, Veröffentlichung, Rollback, Kosten
- [docs/DATENSCHUTZ.md](docs/DATENSCHUTZ.md) – welche Daten wo gespeichert werden
- [docs/FEATURES.md](docs/FEATURES.md) – Funktionsstatus und bekannte Grenzen
- [CLAUDE.md](CLAUDE.md) – Leitfaden für Weiterentwicklung
- [CHANGELOG.md](CHANGELOG.md)
