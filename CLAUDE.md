# CLAUDE.md – Leitfaden für Pass Around

Dieses Dokument hilft zukünftigen Claude-Code-Sitzungen, das Projekt zu verstehen und bestehende
Funktionen nicht versehentlich zu beschädigen. **Immer den aktuellen Stand aus dem GitHub-Repository als
Grundlage verwenden.** Keine Neuentwicklung oder neues Projekt anlegen, wenn nur einzelne Funktionen
geändert werden sollen.

## Grundidee

Pass Around ist ein gesellschaftliches Kartenspiel für Erwachsene (18+) mit Ursprung in der Cannabis- und
Kifferkultur. Fragekarten sorgen für lustige, absurde, kreative und tiefgründige Gespräche. Das Spiel
funktioniert auch ohne Konsum. Die App ist eine PWA, **UI-Sprache Deutsch** (Schweizer Schreibweise,
kein «ß»), die Spielmodus-Namen bleiben **englisch**: *One Card*, *Wild Cards*, *Best Answer*.

## Navigationsstruktur (verbindlich – nicht eigenständig ändern)

```
Startseite (Home)                                   /
├── Spielen                                         /spielen
│   ├── Lokal                                       /spielen/lokal
│   │   ├── One Card → Spielansicht                 /spielen/lokal/one-card
│   │   ├── Wild Cards → Spielansicht               /spielen/lokal/wild-cards
│   │   └── Best Answer
│   │       ├── Spieler hinzufügen / Spiel starten  /spielen/lokal/best-answer
│   │       ├── Spielansicht                        /spielen/lokal/best-answer/spiel
│   │       ├── Gewinner auswählen                  /spielen/lokal/best-answer/gewinner
│   │       └── Rangliste (Neue Runde / Zurück zu Home)  /spielen/lokal/best-answer/rangliste
│   └── Online                                      /spielen/online
│       ├── Lobby erstellen
│       │   ├── Spielername                         /spielen/online/erstellen
│       │   ├── Spielmodus auswählen                /spielen/online/erstellen/modus
│       │   ├── Lobby-Code                          /spielen/online/erstellen/code
│       │   └── Wartelobby → Spiel starten          /spielen/online/lobby
│       └── Lobby beitreten
│           ├── Spielername                         /spielen/online/beitreten[?code=123456]
│           ├── Lobby-Code eingeben                 /spielen/online/beitreten/code
│           └── Wartelobby → Spielansicht           /spielen/online/lobby
├── Kartenverwaltung                                /karten
│   ├── Karte erstellen                             /karten/neu
│   └── Karte bearbeiten / löschen                  /karten/:id
└── Einstellungen                                   /einstellungen
    ├── Kartenthemen, Erscheinungsbild, Soundeffekte, Haptisches Feedback
    └── App-Informationen                           /einstellungen/{anleitung|ueber|verantwortung}
```

Routen sind zentral in `src/config/modes.ts` (`ROUTES`) definiert und in `src/App.tsx` registriert.
`/spielen/online/lobby` zeigt je nach Serverzustand Wartelobby, Spielansicht, Antwort-, Abstimmungs- oder
Ranglistenansicht (eine Route, gesteuert durch `state.lobby.status/phase`).

## Spielregeln

**One Card** – Alle beantworten dieselbe Frage. Lokal: Karte antippen → nächste Frage. Online: nur der Host
deckt die nächste Karte auf (Karte antippen oder «Nächste Karte»), alle sehen sie gleichzeitig.

**Wild Cards** – Jeder beantwortet eine eigene Frage. Lokal: Karte antippen, Handy weitergeben. Online:
Server teilt jedem Spieler eine eigene Karte zu; Spieler tippen «Bereit»; sind alle aktiven Spieler bereit,
startet der Server die nächste Runde synchron (Host kann vorzeitig weiterschalten).

**Best Answer** – Alle beantworten dieselbe Frage.
- Lokal: 2–8 Spieler (Namen eindeutig), Gewinner gemeinsam wählen → +1 Punkt → Rangliste →
  «Neue Runde» (Punkte bleiben) oder «Zurück zu Home» (Spiel endet). Pro Runde nur ein Punkt.
- Online: Jeder tippt seine Antwort (1–120 Zeichen). Sobald alle aktiven Spieler geantwortet haben →
  anonyme Abstimmung; keine Stimme für die eigene Antwort; eine Stimme pro Spieler. Automatische Auswertung:
  alle Erstplatzierten (Gleichstand) erhalten je +1 Punkt. Gemeinsame Rangliste; Host startet die nächste
  Runde. Host kann bei hängenden Spielern vorziehen (ab 2 Antworten / 1 Stimme).

**Karten** – Zufällig, **keine Wiederholung bevor alle verfügbaren Karten gespielt sind**, keine direkte
Wiederholung beim neuen Durchgang. Nur aktivierte Kartenthemen (gilt für alle Modi). Sind alle Themen aus,
wird ein Hinweis statt eines Spiels gezeigt. Online bestimmt die Kartenauswahl des Hosts (inkl. seiner
eigenen Karten) den Bestand der Lobby.

## Designrichtlinien

- Visuelle Referenz ist der Designentwurf (Startseite-html.zip / `Main.dc.html`): iOS-artig, minimalistisch,
  **Dark Mode Standard**, Schwarz/Dunkelgrau, Akzent **#30D158**, Liquid-Glass (`.glass`), runde Elemente.
- Alle Farben/Radien als CSS-Variablen in `src/styles/tokens.css` (Dark + Light). Keine Hex-Farben verstreut
  im Code ergänzen – Tokens verwenden.
- Komponenten-Styles in `src/styles/global.css`. Werte (Schriftgrössen, Abstände, Radien) stammen aus dem
  Entwurf – nicht ohne Grund ändern.
- Bedienung unten in der **Dock-Leiste** (`components/Dock.tsx`): links runder Zurück-/Schliessen-Button,
  rechts Primäraktion. **Keine Tab-Bar, keine doppelten Zurück-Buttons.**
- Seitenübergang: Fade + 28 px Versatz (`components/Screen.tsx`), Richtung über `lib/nav.ts`.
- Bestätigungen über `confirmDialog()` (eigener Dialog, nie `window.confirm`), Meldungen über `toast()`.
- Safe Areas (`env(safe-area-inset-*)`), `100dvh`/visualViewport für die Bildschirmtastatur, keine
  horizontalen Scrollbalken, min. 320 px Breite, Desktop: zentrierte Spalte (max. 560 px).
- Feedback (`lib/feedback.ts`: `fx()`) respektiert die Einstellungen Sound/Haptik.

## Technische Architektur

```
src/game/      reine Logik, keine React-/DOM-Abhängigkeit (deck.ts, ranking.ts, players.ts, types.ts)
src/store/     Zustände mit createStore (useSyncExternalStore) + Persistenz
               cards.ts (Overlay über Originalkarten), settings.ts, localGame.ts, ui.ts
src/online/    client.ts (Supabase, lazy geladen), api.ts (RPC-Aufrufe), store.ts (Sitzung,
               Sync: Realtime + Heartbeat), OnlineSync.tsx, errors.ts (Fehlercodes → deutsche Texte)
src/screens/   ein Bildschirm pro Route; src/components/ wiederverwendbare Bausteine
src/config/    app.ts (Limits, Speicherschlüssel, Intervalle), modes.ts (Routen, Modusnamen), info.ts
supabase/migrations/  Backend: Tabellen, RLS, RPC-Funktionen
```

### Speicherorte

| Was | Wo |
| --- | --- |
| Original-Fragekarten (Quelle) | `data/Pass_Around_Kartenliste.txt` |
| Original-Fragekarten (Code, generiert) | `src/data/originalCards.ts` via `npm run cards:import` |
| Persönliche Kartenänderungen | `localStorage` `pa.cards.v1` (Overlay: custom/edited/deleted) |
| Einstellungen | `localStorage` `pa.settings.v1` |
| Laufendes lokales Spiel | `sessionStorage` `pa.localGame.v1`; Spielernamen `localStorage` `pa.localPlayers.v1` |
| Online-Sitzung (Wiederverbindung) | `localStorage` `pa.onlineSession.v1` (lobbyId, playerId, token, code) |

**Originalfragen nie ohne Zustimmung des Projektinhabers ändern, löschen oder ergänzen.** `originalCards.ts`
nicht von Hand bearbeiten. Karten-IDs (`<kategorie>-NN`) sind stabil und werden in gespeicherten Änderungen
referenziert – Reihenfolge in der TXT-Datei nicht umsortieren.

### Multiplayer-Architektur

- **Keine** direkten Tabellenzugriffe vom Client. Alle Zustandsänderungen über `SECURITY DEFINER`-RPCs
  in `supabase/migrations/*.sql`, jeweils mit Token-Prüfung (`_auth`), Rollen- und Phasenprüfung.
  Interne Funktionen (Präfix `_`) sind für `anon` gesperrt.
- Token wird nur als SHA-256-Hash gespeichert. Punkte ändert nur `_tally`.
- `get_state`/`heartbeat` liefern eine **persönliche** Sicht (`_state`): Antworten während der Abstimmung
  ohne Autor, nur `mine`-Flag.
- Echtzeit: Tabelle `lobby_signals` (nur lobby_id + version) ist die einzige für `anon` lesbare Tabelle und
  in der Publikation `supabase_realtime`. Client abonniert `postgres_changes` und lädt danach `get_state`.
  Fallback/Lebenszeichen: `heartbeat` alle 5 s (bei fehlendem Realtime schneller).
- Aktiv = Lebenszeichen < 20 s. Host-Wechsel bei Verlassen sofort bzw. nach 30 s Inaktivität (`_maintain`).
  Phasenübergänge (alle geantwortet/abgestimmt/bereit) prüft `_maintain` nach jeder Aktion.
- Bereinigung: `cleanup_lobbies()` (bei `create_lobby` + pg_cron, falls verfügbar).
- Schema-Änderungen **immer als neue Migration** (`supabase/migrations/<zeitstempel>_<name>.sql`),
  bestehende Migrationen nicht nachträglich ändern, sobald sie in Produktion eingespielt sind.
- Keine simulierten Spieler oder Fake-Multiplayer im Produktivcode. `e2e/support/rpc-bridge.mjs` ist
  ausschliesslich Testinfrastruktur.

## Entwicklungsregeln

1. Bestehende Navigationsstruktur, Spielregeln und Design beibehalten; Erweiterungen im gleichen Stil.
2. Keine funktionslosen Buttons/Platzhalter. Jede Aktion braucht Ladezustand und verständliche
   Fehlermeldung (deutsch, siehe `online/errors.ts`).
3. Neue Konstanten in `src/config/`, neue Farben als Tokens in `tokens.css`.
4. Logik gehört nach `src/game/` (rein, testbar), Persistenz nach `src/store/`.
5. Keine geheimen Schlüssel im Code. Nur `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (öffentlich).
6. Keine unnötigen Abhängigkeiten. Vor neuen Paketen prüfen, ob es ohne geht.
7. Limits (Namen 16, Antworten 120, Karten 160 Zeichen, Lobby 12 Spieler) im Client **und** in SQL
   konsistent halten.
8. Nach Änderungen: `npm run typecheck && npm test && npm run build`; bei Backend-Änderungen
   `npm run test:db`; bei UI-Änderungen die Playwright-Tests.
9. CHANGELOG.md pflegen und Version in `package.json` anheben (wird in den Einstellungen angezeigt).
10. Nur Behauptungen über Tests machen, die tatsächlich gelaufen sind.

## Befehle

```bash
npm install                 # Abhängigkeiten
npm run dev                 # Entwicklungsserver (http://localhost:5173)
npm run typecheck           # TypeScript
npm test                    # Unit-Tests (Vitest)
npm run build               # Produktions-Build (dist/)
npm run preview             # Build ansehen
npm run cards:import        # Kartenliste → src/data/originalCards.ts
DATABASE_URL=postgres://… npm run test:db        # Backend-Tests (PostgreSQL ≥ 15, Superuser)
npx playwright install chromium                  # einmalig
npm run test:e2e                                 # Browser-Tests (lokal)
E2E_DATABASE_URL=postgres://… npm run test:e2e   # + Multiplayer-Tests mit mehreren Browser-Sitzungen
```
