# Changelog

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
