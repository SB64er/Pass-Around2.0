# Pass Around

**Pass Around** ist ein gesellschaftliches Kartenspiel für Erwachsene – für entspannte Abende mit Freunden.
Die Fragen sorgen für lustige, absurde, kreative und tiefgründige Gespräche. Das Spiel hat seinen Ursprung
in der Cannabis- und Kifferkultur, funktioniert aber genauso gut ohne Konsum.

Die App ist eine installierbare **Progressive Web App (PWA)** mit drei Spielmodi – jeweils **lokal**
(ein Smartphone für alle) und **online** (jeder auf seinem eigenen Smartphone, ohne Benutzerkonto):

| Modus | Lokal | Online |
| --- | --- | --- |
| **One Card** | Alle beantworten dieselbe Frage, Karte antippen für die nächste | Alle sehen gleichzeitig dieselbe Karte, der Host deckt die nächste auf |
| **Wild Cards** | Jeder bekommt eine eigene Frage, Handy wird weitergegeben | Jeder bekommt serverseitig eine eigene Frage, neue Runde startet, sobald alle «Bereit» sind |
| **Best Answer** | Spieler eintragen, gemeinsam den Gewinner wählen, Rangliste | Antworten eintippen, anonym abstimmen, Punkte werden serverseitig verteilt |

## Inhalt

- [Technologien](#technologien)
- [Schnellstart (lokal)](#schnellstart-lokal)
- [Backend einrichten (Supabase)](#backend-einrichten-supabase)
- [Umgebungsvariablen](#umgebungsvariablen)
- [Build](#build)
- [Deployment (Vercel)](#deployment-vercel)
- [Tests](#tests)
- [Projektstruktur](#projektstruktur)
- [Fragekarten](#fragekarten)

## Technologien

- **React 19 + TypeScript + Vite** – Frontend
- **React Router** – Navigation inkl. Browser-Zurück und Deep-Links
- **Supabase** (PostgreSQL + Realtime) – Online-Multiplayer; die gesamte Spiellogik für Online-Spiele läuft
  in geprüften Datenbankfunktionen (RPC), Clients haben keinen direkten Tabellenzugriff
- **vite-plugin-pwa (Workbox)** – Service Worker, Manifest, Offline-Betrieb
- **localStorage / sessionStorage** – Karten, Einstellungen und laufende lokale Spiele (bleiben auf dem Gerät)
- **Vitest** (Unit-Tests), **Playwright** (Browser-Tests), **node-postgres** (Backend-Tests)

Keine weiteren Laufzeit-Abhängigkeiten (kein State-Management-Framework, keine UI-Bibliothek).

## Schnellstart (lokal)

Voraussetzungen: **Node.js ≥ 20** und npm.

```bash
git clone https://github.com/<dein-konto>/pass-around.git
cd pass-around
npm install
npm run dev
```

Die App läuft dann unter <http://localhost:5173>. Die lokalen Spielmodi, die Kartenverwaltung und die
Einstellungen funktionieren sofort. Für den Online-Modus brauchst du zusätzlich ein Supabase-Projekt
(siehe unten) – ohne Backend zeigt die App im Online-Bereich einen entsprechenden Hinweis.

## Backend einrichten (Supabase)

Supabase ist für dieses Projekt im **kostenlosen Plan** ausreichend.

1. Konto auf <https://supabase.com> erstellen und ein **neues Projekt** anlegen (Region z. B. *Central EU (Frankfurt)*).
2. Datenbank-Schema einspielen – **eine** der beiden Varianten:
   - **SQL-Editor (am einfachsten):** Im Supabase-Dashboard → *SQL Editor* → *New query* → den kompletten
     Inhalt von [`supabase/migrations/20261201000000_multiplayer.sql`](supabase/migrations/20261201000000_multiplayer.sql)
     einfügen → *Run*.
   - **Supabase CLI:**
     ```bash
     npx supabase login
     npx supabase link --project-ref <projekt-ref>
     npx supabase db push
     ```
3. **Realtime prüfen:** Dashboard → *Database* → *Publications* → `supabase_realtime` muss die Tabelle
   `lobby_signals` enthalten (die Migration fügt sie automatisch hinzu).
4. **Schlüssel kopieren:** Dashboard → *Project Settings* → *API*:
   - *Project URL* → `VITE_SUPABASE_URL`
   - *anon / publishable key* → `VITE_SUPABASE_ANON_KEY`

   ⚠️ Den **service_role / secret key** niemals in die App oder ins Repository kopieren.
5. Optional: Automatische Bereinigung per **pg_cron**. Die Migration plant den Job `pass-around-cleanup`
   automatisch ein, wenn pg_cron verfügbar ist. Ohne pg_cron räumt jede neue Lobby-Erstellung abgelaufene
   Lobbys auf.

### Wie der Multiplayer funktioniert (Kurzfassung)

- Lobbys, Spieler, Karten der Lobby, Antworten und Stimmen liegen in Tabellen, auf die Clients **keinen**
  direkten Zugriff haben (Row Level Security ohne Policies).
- Alle Aktionen laufen über `SECURITY DEFINER`-Funktionen (`create_lobby`, `join_lobby`, `start_game`,
  `next_round`, `set_ready`, `submit_answer`, `submit_vote`, `force_advance`, `leave_lobby`, `heartbeat`,
  `get_state`). Jede prüft Spieler-ID + geheimes Token (nur als SHA-256-Hash gespeichert), Host-Rolle und Phase.
- Punkte werden ausschliesslich serverseitig bei der Auswertung vergeben.
- Jede Änderung erhöht einen Zähler in `lobby_signals`; Clients werden über **Supabase Realtime**
  benachrichtigt und laden ihren persönlichen Zustand nach. Zusätzlich sendet jeder Client alle 5 Sekunden
  einen **Heartbeat** (Lebenszeichen + Fallback-Synchronisierung, Wiederverbindung).
- Verbindungsabbruch: Spieler ohne Lebenszeichen > 20 s gelten als getrennt und blockieren keine Runde.
  Ein Host ohne Lebenszeichen > 30 s wird automatisch ersetzt; verlässt der Host die Lobby, übernimmt
  sofort der am längsten anwesende Spieler.
- Lobbys ohne aktive Spieler (30 Min.) oder älter als 12 Stunden ohne Aktivität werden gelöscht.

## Umgebungsvariablen

| Variable | Pflicht | Beschreibung |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | für Online | URL des Supabase-Projekts |
| `VITE_SUPABASE_ANON_KEY` | für Online | Öffentlicher *anon / publishable* Key |

Lokal: `.env.example` nach `.env.local` kopieren und ausfüllen (`.env.local` wird nicht committet).
Beide Werte sind **öffentlich** (sie landen im Browser-Bundle); die Sicherheit kommt aus den
Datenbankfunktionen und Zugriffsregeln.

## Build

```bash
npm run typecheck   # TypeScript-Prüfung
npm run build       # Produktions-Build nach dist/ (inkl. Service Worker + Manifest)
npm run preview     # Build lokal ansehen (http://localhost:4173)
```

## Deployment (Vercel)

Vercel ist im kostenlosen *Hobby*-Plan ausreichend. HTTPS ist automatisch aktiv.

1. Repository zu GitHub pushen.
2. Auf <https://vercel.com> mit GitHub anmelden → *Add New… → Project* → Repository `pass-around` importieren.
3. Framework wird als **Vite** erkannt (Build: `npm run build`, Output: `dist` – siehe `vercel.json`).
4. Unter *Environment Variables* `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` für *Production* und
   *Preview* eintragen.
5. *Deploy*. Ab jetzt baut Vercel bei jedem Push auf `main` automatisch neu; Pull Requests bekommen
   Vorschau-Deployments.

`vercel.json` leitet alle App-Routen auf `index.html` um, damit Deep-Links und Reloads (z. B.
`/spielen/online/beitreten?code=123456`) funktionieren.

Andere Hosts (Netlify, Cloudflare Pages, …) funktionieren ebenfalls: Build `npm run build`, Ausgabe `dist`,
und eine SPA-Weiterleitung aller Pfade auf `/index.html` einrichten.

### Auf dem Smartphone installieren

- **iPhone (Safari):** Teilen-Symbol → *Zum Home-Bildschirm*.
- **Android (Chrome):** Menü → *App installieren* bzw. *Zum Startbildschirm hinzufügen*.

## Tests

```bash
npm test                    # Unit-Tests (Kartenimport, Kartenstapel, Rangliste, Speicher, Einstellungen)
npm run test:db             # Backend-Tests gegen PostgreSQL (siehe unten)
npm run test:e2e            # Browser-Tests (Playwright)
```

- **Backend-Tests** brauchen einen PostgreSQL-Server (≥ 15) mit Superuser-Zugang, z. B. lokal oder die
  Datenbank von `npx supabase start`:
  `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54322/postgres npm run test:db`
- **Browser-Tests** starten automatisch einen Produktions-Build. Mit
  `E2E_DATABASE_URL=postgres://…` laufen zusätzlich die **Multiplayer-Tests** mit mehreren unabhängigen
  Browser-Sitzungen. Dabei ersetzt `e2e/support/rpc-bridge.mjs` die Supabase-REST-API (nur für Tests);
  Realtime wird dort nicht nachgebildet, die App synchronisiert dann über den Heartbeat.
- Playwright-Browser einmalig installieren: `npx playwright install chromium`.

Die GitHub-Action [`.github/workflows/ci.yml`](.github/workflows/ci.yml) führt alle Prüfungen bei jedem
Push und Pull Request aus.

## Projektstruktur

```
├── data/Pass_Around_Kartenliste.txt   Original-Kartenliste (Quelle)
├── scripts/
│   ├── import-cards.mjs               erzeugt src/data/originalCards.ts aus der Kartenliste
│   ├── db-test.mjs                    Backend-Integrationstests
│   └── generate-icons.mjs             erzeugt die App-Icons
├── supabase/
│   ├── migrations/                    Datenbankschema, Zugriffsregeln, RPC-Funktionen
│   └── tests/supabase-shim.sql        Supabase-Rollen für Tests mit reinem PostgreSQL
├── public/                            Favicon, App-Icons
├── src/
│   ├── config/                        zentrale Konfiguration (Limits, Routen, Modi, Info-Texte)
│   ├── data/originalCards.ts          Original-Kartenbestand (generiert, nicht von Hand ändern)
│   ├── game/                          reine Spiellogik (Kartenstapel, Rangliste, Spieler)
│   ├── store/                         Zustände + Speicherung (Karten, Einstellungen, lokales Spiel, UI)
│   ├── online/                        Supabase-Client, RPC-API, Synchronisierung, Fehlertexte
│   ├── components/                    wiederverwendbare UI-Bausteine (Dock, Karte, Rangliste, …)
│   ├── screens/                       Bildschirme gemäss Navigationsstruktur
│   ├── styles/                        Design-Tokens (tokens.css) und Komponenten-Styles
│   └── lib/                           Hilfen (Navigation, Feedback, Teilen, Speicher)
├── e2e/                               Playwright-Tests (+ Test-Bridge)
├── CLAUDE.md                          Leitfaden für zukünftige Claude-Code-Sitzungen
└── vercel.json                        Hosting-Konfiguration (SPA-Fallback, Header)
```

## Fragekarten

Der Original-Kartenbestand (85 Karten, 12 Kategorien) stammt aus
[`data/Pass_Around_Kartenliste.txt`](data/Pass_Around_Kartenliste.txt) und wird mit
`npm run cards:import` nach `src/data/originalCards.ts` übernommen. Ein Unit-Test prüft, dass jede Frage
wortgetreu und in der richtigen Kategorie importiert ist.

**Neue Original-Karten hinzufügen:** Frage in der TXT-Datei unter der passenden Kategorie ergänzen, die Zahl
in Klammern sowie die Gesamtzahl in der Kopfzeile anpassen, dann `npm run cards:import` ausführen und
`npm test` laufen lassen. Persönliche Änderungen der Nutzer (eigene, bearbeitete oder gelöschte Karten) werden
nur auf deren Gerät gespeichert und verändern den Original-Bestand nicht.

---

Pass Around ist ausschliesslich für Erwachsene (18+) gedacht. Bitte beachte die Gesetze an deinem Ort.
