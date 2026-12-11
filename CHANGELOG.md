# Changelog

## 2.2.3 – 2026-12-11

- Schwarzer Balken unten (iPhone-Web-App, iOS 26) global behoben: Ursache ist WebKit-Bug 301108 – der Viewport
  ist um die Statusleiste zu kurz, solange das Dokument kürzer als der Bildschirm ist. Das Dokument ist im
  Standalone-Modus jetzt mindestens bildschirmhoch (CSS in `app.css`), dann gibt iOS den vollen Viewport frei.
  Die Höhenkorrektur per JavaScript aus 2.2.2 ist entfernt (sie schnitt Inhalte ab).

## 2.2.2 – 2026-12-11

- Startseite füllt den ganzen Bildschirm: Als Web-App auf dem iPhone-Home-Bildschirm meldet iOS teils eine um die
  Statusleiste zu kleine Höhe (schwarzer Streifen unten). Wird jetzt erkannt und ausgeglichen (`src/core/viewport.ts`).
  Die «Spielen»-Kachel wächst dynamisch mit, unten bleibt nur der Safe-Area-Abstand + 10 px.

## 2.2.1 – 2026-12-11

- Sprachchat: Zugriffsregel für den privaten Kanal korrigiert (Migration `20261211000100_voice_policy.sql`) –
  die bisherige Regel durfte die Lobby-Mitglieder nicht lesen, der Kanal liess sich nicht abonnieren.
- iPhone (Web-App auf dem Home-Bildschirm): Mikrofon kann per Tippen auf den Mikrofon-Button erneut angefragt
  werden, Wiedergabe wird beim Tippen freigeschaltet, Audio-Elemente liegen im Dokument, Sprechanzeige der
  anderen ohne AudioContext (verhinderte auf iOS die Wiedergabe).

## 2.2.0 – 2026-12-11

- Online-Modus aktiviert: Der Produktions-Build verbindet sich mit dem Supabase-Projekt (öffentliche Werte in
  `.env.production`). Online-Lobbys, Freunde, Benachrichtigungen, Deck-Codes, SDecks und Sprachchat sind sichtbar.
- Konten aus der Version ohne Server werden beim ersten Anmelden übernommen (Name, Avatar, Einstellungen, eigene Decks).

## 2.1.0 – 2026-12-11

Reine GitHub-Version (ohne Server), Entscheid des Projektinhabers.

- Eigene Decks und Karten funktionieren auch ohne Server: Erstellen, Bearbeiten, Duplizieren, Verschieben,
  Löschen – gespeichert nur auf dem Gerät. Teilen per Code, Zusatzdecks und SDecks brauchen den Server.
- Ohne Server werden Online-Bereich, Freunde, Benachrichtigungen und Online-Statistiken ausgeblendet.
- Veröffentlichung über GitHub Pages automatisch nach jedem Merge in main (Notbremse: DEPLOY_ENABLED=false).

## 2.0.0 – 2026-12-10

Neuaufbau als produktive Web-App auf Basis des bestätigten Prototyps.

- Design 1:1 aus dem Prototyp (schwarz/grün, Syne/Inter, Fächer-Logo, Hell/Dunkel/System), neue App-Icons.
- Konto mit Spielernamen, an das Gerät gebunden; mehrere Konten pro Gerät; Profil mit Statistik und bester Antwort.
- Lokal: One Card, Wild Cards (ab 2, feste Reihenfolge), Best Answer (ab 3, Runden- und Endrangliste) – offline spielbar.
- Online: private Lobbys bis 10 Spieler für alle drei Modi, serverseitige Spiellogik, verdeckte Antworten,
  anonyme Abstimmung, Host-Funktionen, Beitrittsanfragen, 60 s Kulanz bei Verbindungsabbruch, Sprachchat.
- Wertung Best Answer: 3/2/1, Gleichstände nach Regelwerk, Dreier-Gleichstand auf Platz 1–3 → Runde ohne Punkte.
- Decks: Standarddecks, eigene Decks, Deck-Codes (live/fest), Zusatzdecks, SDecks mit Einmalcodes, «Meine Decks».
- Freunde, Einladungen, In-App-Benachrichtigungen.
- Sicherheit: RLS, RPC-only, Rate-Limits, XSS-Schutz. Tests: Unit, Datenbank, Browser (lokal + Online).
- CI, gesperrter Deploy-Workflow mit Rollback, Migrations-Workflow, Dokumentation.
