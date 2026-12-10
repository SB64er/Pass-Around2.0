# Changelog

Alle relevanten Änderungen an Pass Around. Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/),
Versionierung nach [SemVer](https://semver.org/lang/de/).

## [1.0.0] – 2026-12-01

### Neu
- Erste vollständige Version der Pass Around Web-App (React, TypeScript, Vite) nach dem Designentwurf.
- Navigation gemäss vorgegebener Struktur mit Browser-Zurück, Deep-Links und einheitlichen Übergängen.
- Original-Kartenbestand: 85 Karten in 12 Kategorien, automatisierter Import mit Prüfung.
- Lokale Spielmodi One Card, Wild Cards und Best Answer (Spieler, Gewinner, Punkte, Rangliste).
- Kartenverwaltung: Suchen, Filtern, Erstellen, Bearbeiten, Löschen, Wiederherstellen des Originalbestands.
- Einstellungen: Kartenthemen, Dunkel/Hell, Soundeffekte, haptisches Feedback, Spielanleitung,
  Über Pass Around, Alters- und Verantwortungshinweise, Versionsnummer.
- Online-Multiplayer mit Supabase: Lobby erstellen/beitreten (6-stelliger Code, Einladungslink),
  Wartelobby in Echtzeit, alle drei Modi online, serverseitige Validierung und Punktevergabe,
  Wiederverbindung, Hostwechsel, automatische Bereinigung.
- PWA: Manifest, Icons, Service Worker, Offline-Betrieb der lokalen Modi, Karten und Einstellungen.
- Tests: Unit-Tests, Backend-Integrationstests, Playwright-Tests (lokal + Multiplayer), GitHub-Action.
