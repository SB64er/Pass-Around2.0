# Funktionsstatus (Version 2.0.0)

Legende: ✅ umgesetzt und automatisch getestet · 🟡 umgesetzt, Test nur teilweise möglich ·
⏳ braucht Einrichtung durch den Projektinhaber

| Bereich | Funktion | Status | Geprüft durch |
| --- | --- | --- | --- |
| App | PWA installierbar, Icons, Safe Areas, Offline-Start, Updates ohne Spielabbruch | ✅ | Build, Browser-Test Offline-Start |
| App | Design des bestätigten Prototyps (schwarz/grün, Syne/Inter, Hell/Dunkel/System) | 🟡 | Sichtprüfung im Browser, kein echtes iPhone |
| Konto | Spielername als Konto, an Gerät gebunden, mehrere Konten pro Gerät | 🟡 | DB-Tests, Browser-Tests (Test-Bridge statt echter Supabase-Auth) |
| Konto | Profil, Avatar, Statistik, beste Antwort, Konto löschen | ✅ | DB-Tests |
| Lokal | One Card, Wild Cards (≥ 2, Reihenfolge), Best Answer (≥ 3, Ranglisten) | ✅ | Browser-Tests |
| Lokal | Keine Wiederholung bis Stapel leer, nur aktive Decks | ✅ | Unit- + Browser-Tests |
| Online | Private Lobbys ≤ 10, Raumcode, Mindestspieler 2/2/3 | ✅ | DB- + Browser-Tests |
| Online | Best Answer: verdeckte Antworten, anonyme Abstimmung, keine eigene Stimme, Wertung 3/2/1 inkl. Gleichstände | ✅ | DB-Tests, Browser-Test mit 3 Geräten |
| Online | One Card (nur Host deckt auf), Wild Cards (eigene Karte je Spieler) | ✅ | DB-Tests, Browser-Test One Card |
| Online | Host: starten, entfernen, übertragen, auflösen, beenden, Beitrittsanfragen | ✅ | DB-Tests |
| Online | 60 s Kulanz, Rückkehr mit Punkten, Beitritt während des Spiels per Host-Popup | ✅ | DB-Tests |
| Online | Echtzeit-Aktualisierung (Supabase Realtime) | 🟡 | Fallback per Heartbeat getestet; Realtime nur mit echtem Projekt prüfbar |
| Online | Sprachchat (Mikro an/aus, andere stumm, Sprechanzeige, keine Aufnahme) | 🟡 | Typprüfung/Build; Audio nur auf echten Geräten mit Supabase prüfbar |
| Online | TURN für schwierige Netze | ⏳ | optional, Cloudflare-Konto nötig |
| Decks | Standarddecks (85 Originalkarten, unverändert), an/aus, Einzelkarten | ✅ | DB-Tests, Import-Skript |
| Decks | Eigene Decks/Karten: erstellen, bearbeiten, löschen, duplizieren, verschieben | ✅ | DB-Tests |
| Decks | Deck-Codes (mehrfach), Vorschau, Installation live oder feste Kopie | ✅ | DB-Tests |
| Decks | SDecks: nur Ersteller, `.sdeck`, Einmalcodes (auch gleichzeitig), immer live, Zugriff entziehen | ✅ | DB-Tests inkl. 6 gleichzeitiger Einlösungen |
| Sozial | Freunde: Suche, Anfragen, Online-Status, Einladungen in Lobbys | ✅ | DB-Tests |
| Sozial | In-App-Benachrichtigungen (5 Kategorien, abschaltbar), keine Push | ✅ | DB-Tests |
| Einstellungen | Kartenauswahl, Sprache, Erscheinungsbild, Haptik, Sound, Benachrichtigungen, Updates, Über, Version, Daten zurücksetzen | 🟡 | Browser-Test Kartenauswahl; übrige Sichtprüfung |
| Sicherheit | RLS, nur RPCs, serverseitige Prüfungen, Rate-Limits, XSS-Schutz | ✅ | DB-Sicherheitstests, Unit-Tests Templating |
| Betrieb | CI, gesperrtes Deployment, Rollback, DB-Migrations-Workflow | ⏳ | Workflows geschrieben; laufen erst nach Freischaltung |

## Bekannte Grenzen

- Ein Konto ist an das Gerät (Browser-Speicher) gebunden. Wird der Website-Speicher gelöscht,
  ist das Konto auf diesem Gerät nicht mehr erreichbar (bewusste Entscheidung: keine E-Mail/Passkey).
- Englische Oberfläche: Bedienelemente übersetzt, längere Texte (Regeln, Hinweise) nur Deutsch.
  Karteninhalte bleiben in der Originalsprache.
- Sprachchat als Mesh: bei 10 Teilnehmern hoher Upload pro Gerät; für die Lobby-Grösse ausreichend.
- Supabase Free pausiert inaktive Projekte – nach längerer Pause muss das Projekt im Dashboard
  wieder gestartet werden.
