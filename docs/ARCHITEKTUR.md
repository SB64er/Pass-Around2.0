# Architektur

## Überblick

```
Browser (PWA, TypeScript, ohne UI-Framework)
 ├─ Service Worker (Workbox): App-Shell + Schriften offline, Updates ohne Spielabbruch
 ├─ localStorage: Profil-Cache, Einstellungen, Deck-Aktivierungen, Bibliothek (offline)
 ├─ sessionStorage: laufendes lokales Spiel
 └─ Supabase (optional – ohne Konfiguration: rein lokaler Modus)
     ├─ Auth: anonyme Sitzung pro Gerät (Spielername = Konto)
     ├─ Postgres: Tabellen mit RLS, Zugriff NUR über SECURITY-DEFINER-RPCs
     ├─ Realtime: postgres_changes auf user_signals/lobby_signals (nur Versionszähler)
     │            + privater Broadcast-Kanal voice:<lobby> für WebRTC-Signalisierung
     └─ Edge Function turn-credentials (optional, TURN über Cloudflare)
```

## Frontend (`src/`)

| Ordner | Inhalt |
| --- | --- |
| `core/` | `html.ts` (sicheres Templating, escapet alle Werte), `ui.ts` (Navigation mit Verlauf/Zurück-Geste, Sheets, Dialoge, Toasts, Ereignis-Delegation `data-a`), `icons.ts`, `fx.ts` (Haptik/Sound), `i18n.ts` |
| `screens/` | ein Modul pro Bereich: `main` (Login, Start), `local`, `cards`, `account` (Einstellungen, Profil, Freunde, Benachrichtigungen), `online` |
| `state/app.ts` | Konto(s), Einstellungen, Bibliothek, Deck-Auswahl (last-write-wins), Synchronisation, Statistik |
| `online/` | `client.ts` (Supabase, RPC-Fehler → Codes), `errors.ts` (Codes → deutsche Texte), `lobby.ts` (Lobby-Sitzung, Realtime + Heartbeat), `voice.ts` (WebRTC-Mesh) |
| `game/` | reine Logik: `bag.ts` (Kartenstapel ohne Wiederholung), `scoring.ts` (Punkte, identisch mit SQL) |
| `data/standardDecks.ts` | generiert aus `data/Pass_Around_Kartenliste.txt` – nicht von Hand ändern |
| `styles/app.css` | Design aus dem bestätigten Prototyp (Tokens als CSS-Variablen, hell/dunkel) |

Bildschirme sind Funktionen `S.<name>(params) → Html`; Aktionen `A.<name>(value, element)` werden
per `data-a`/`data-v` ausgelöst. Gibt eine Aktion ein Promise zurück, zeigt der Button einen
Ladezustand, Fehler erscheinen als verständlicher Toast. `html```-Vorlagen escapen jeden
eingesetzten Wert (Schutz vor XSS); `raw()` nur für statische, eigene Inhalte.

## Backend (`supabase/migrations/`)

| Migration | Inhalt |
| --- | --- |
| `…100_core` | Profile, Namensprüfung, Rate-Limits (`_rate`), Signale, `register`, `get_me`, Einstellungen |
| `…150_notifications` | In-App-Benachrichtigungen (Kategorien freq, facc, inv, sync, upd) |
| `…200_decks` | eigene Decks/Karten, Deck-Codes, Installationen (live/fest), SDecks + Einmalcodes |
| `…300_standard_decks` | 12 Standarddecks (generiert) |
| `…400_social` | Spielersuche, Freundschaften, Online-Status |
| `…500_lobbies` | Lobbys, Spielphasen, Wertung (`_score_round`), Verbindungs-Kulanz, Host-Wechsel, Bereinigung |
| `…800_account` | Konto löschen, Update-Hinweis |
| `…900_grants` | Rechte: alle Funktionen gesperrt, öffentliche RPCs nur für `authenticated`; Realtime-Policies |

Grundsätze:
- Keine Tabellenrechte für Clients. Jede RPC prüft Sitzung (`auth.uid()`), Rolle (Host/Ersteller),
  Phase und Limits. Funktionen mit Präfix `_` sind intern.
- Der Server ist die Autorität: Kartenauswahl, Phasenwechsel, Wertung, Ranglisten.
- `_state` liefert jedem Spieler eine **persönliche** Sicht: Antworten sind bis zum Ende der
  Antwortphase verborgen, in der Abstimmung ohne Autor.
- Fehlgeschlagene Code-Versuche (Deck-, SDeck-, Raumcodes) liefern «weiche» Fehler
  (`{"__error": …}`), damit das Rate-Limit nicht per Rollback umgangen werden kann.
- SDeck-Einlösung sperrt den Code-Datensatz (`FOR UPDATE`) – bei gleichzeitigen Versuchen gewinnt genau einer.

## Online-Synchronisation

1. Jede Änderung erhöht `lobby_signals.version` (bzw. `user_signals`).
2. Clients abonnieren diese Zeilen über Realtime und laden danach ihren Zustand per RPC.
3. Fallback: Heartbeat alle 4 s (2,5 s ohne Realtime). Der Heartbeat ist zugleich Lebenszeichen:
   nach 10 s gilt ein Spieler als getrennt, nach 70 s (60 s Kulanz) wird er entfernt.
   Rückkehrer stellen eine Beitrittsanfrage an den Host und behalten ihre Punkte.

## Sprachchat

WebRTC-Mesh (bis 10 Teilnehmer) mit «Perfect Negotiation». Signalisierung über einen privaten
Realtime-Broadcast-Kanal `voice:<lobbyId>`; eine Policy auf `realtime.messages` erlaubt nur aktiven
Lobby-Mitgliedern Lesen/Schreiben. Audio geht direkt zwischen den Geräten (bzw. über TURN),
wird nirgends gespeichert. Sprechanzeige über einen lokalen AnalyserNode.

## Tests

- `src/**/*.test.ts` – Logik (Stapel, Punkte, Templating)
- `scripts/db-test.mjs` – alle RPCs gegen echtes PostgreSQL inkl. Sicherheits-, Gleichzeitigkeits-
  und Rate-Limit-Tests; Punktevergabe mit denselben Fällen wie die TS-Logik
- `e2e/local.spec.ts` – lokale Modi, Offline-Start
- `e2e/online.spec.ts` – mehrere Browser-Sitzungen gegen PostgreSQL über die Test-Bridge
  `e2e/support/rpc-bridge.mjs` (**nur Testinfrastruktur**; Realtime/Sprachchat nicht abgedeckt)
