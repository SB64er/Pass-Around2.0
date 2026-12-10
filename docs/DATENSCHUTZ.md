# Daten- und Datenschutzübersicht

Pass Around kommt ohne E-Mail, Telefonnummer, Passwort, Werbung, Tracking oder Analyse-Dienste aus.

## Auf dem Gerät (localStorage / sessionStorage)

| Daten | Zweck |
| --- | --- |
| Supabase-Sitzung (`pa2.auth`) und Sitzungsschlüssel weiterer Konten auf diesem Gerät | Anmeldung ohne Passwort, Kontowechsel |
| Profil, Einstellungen, Deck-Auswahl, Bibliothek (Kopie) | schneller Start, Offline-Spiel |
| Laufendes lokales Spiel, zuletzt verwendete Spielernamen | Spiel nach Neuladen fortsetzen |

«Daten zurücksetzen» in den Einstellungen löscht lokale Einstellungen und Spieldaten, nicht das Konto.

## Auf dem Server (Supabase, nur mit Online-Funktionen)

| Daten | Aufbewahrung |
| --- | --- |
| Spielername, Avatar, Einstellungen, Statistik, beste Antwort | bis zur Kontolöschung |
| Eigene Decks/Karten, Installationen, Deck-/SDeck-Codes | bis zur Löschung durch den Ersteller bzw. Kontolöschung |
| Freundschaften und Anfragen | bis zum Entfernen bzw. Kontolöschung |
| In-App-Benachrichtigungen | höchstens 60 pro Konto (ältere werden entfernt) |
| Lobbys inkl. Antworten und Stimmen | nur für die Dauer des Spiels; geschlossene/verwaiste Lobbys werden automatisch gelöscht |
| Rate-Limit-Ereignisse | kurzzeitig, zur Missbrauchsabwehr |

Abstimmungen sind für Mitspieler anonym; der Server speichert die Zuordnung nur während der Lobby,
um doppelte und eigene Stimmen zu verhindern.

**Konto löschen** (Profil → Konto löschen) entfernt Profil, eigene Decks, Freundschaften,
Benachrichtigungen und die Anmeldung endgültig. Andere, die ein Deck von dir *live* installiert
hatten, behalten eine feste Kopie.

## Sprachchat

Audio wird per WebRTC direkt zwischen den Geräten übertragen (bei Bedarf verschlüsselt über einen
TURN-Relay) und **nie aufgezeichnet oder gespeichert**. Der Server vermittelt nur den
Verbindungsaufbau. Das Mikrofon kann jederzeit stumm geschaltet werden; andere Spieler lassen sich
lokal stumm schalten.

## Keine Push-Benachrichtigungen

Benachrichtigungen erscheinen nur innerhalb der App und lassen sich pro Kategorie abschalten.
