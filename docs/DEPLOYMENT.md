# Einrichtung und Veröffentlichung

**Stand 2.2.0:** GitHub Pages + kostenloses Supabase-Projekt. Die öffentlichen Werte (URL, publishable Key)
stehen in `.env.production`; Repository-Variablen `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` überschreiben
sie, falls gesetzt. Datenbank-Setup in einem Schritt: alle Dateien aus `supabase/migrations/` der Reihe nach
im Supabase SQL Editor ausführen.

## Aktuell: nur GitHub (ohne Server)

Entscheid 2026-12-11 (später geändert, siehe unten): zuerst nur GitHub. Dann gibt es lokale Spiele,
Standarddecks und eigene Decks auf dem Gerät; Online-Spiele, Freunde, Sprachchat, Deck-Codes und
SDecks brauchen Supabase und sind ausgeblendet.

1. *Settings → Pages → Source:* «GitHub Actions» wählen (einmalig).
2. Jeder Merge in `main` veröffentlicht automatisch (Workflow «Deploy»). Adresse:
   `https://<benutzer>.github.io/<repository>/`.
3. Notbremse: Repository-Variable `DEPLOY_ENABLED=false`. Rollback: *Actions → Deploy → Run workflow*
   mit `ref` = früherer Commit.

Supabase kann später ohne Neubau ergänzt werden (Abschnitt 1 unten, dann `VITE_SUPABASE_URL` und
`VITE_SUPABASE_ANON_KEY` als Repository-Variablen setzen). Eigene Decks, die nur auf dem Gerät
gespeichert sind, werden dabei nicht automatisch hochgeladen.

---

Die folgenden Abschnitte gelten nur für die volle Version mit Server.

## 1. Supabase-Projekt (kostenloser Plan reicht)

1. Konto auf <https://supabase.com> anlegen, neues Projekt erstellen (Region z. B. Zürich/Frankfurt).
2. **Authentication → Sign In / Providers:** «Allow anonymous sign-ins» aktivieren.
3. **Migrationen einspielen** – eine der beiden Varianten:
   - Supabase CLI: `supabase link --project-ref <ref>` und `supabase db push`
   - oder GitHub-Workflow «DB-Migration» (siehe unten)
4. **Realtime:** Die Migration fügt `user_signals` und `lobby_signals` zur Publikation
   `supabase_realtime` hinzu. Unter *Realtime → Settings* «Allow public access» **deaktivieren**
   (private Kanäle für den Sprachchat).
5. Optional **pg_cron** aktivieren (Database → Extensions) – dann räumt die Datenbank alte Lobbys
   alle 15 Minuten auf. Ohne pg_cron geschieht das beim Erstellen neuer Lobbys.
6. Ersteller-Recht für SDecks (nur für dein Konto), im SQL-Editor:
   ```sql
   update public.profiles set is_creator = true where name = 'DeinSpielername';
   ```
7. Öffentliche Werte notieren (*Project Settings → API*): Projekt-URL und `anon`/`publishable` Key.
   Den `service_role`/`secret` Key **nie** ins Frontend oder Repository.

## 2. Sprachchat über TURN (optional)

Ohne TURN nutzt der Sprachchat STUN; das funktioniert in den meisten WLAN-/Mobilnetzen, aber nicht
hinter allen Firewalls. Für mehr Zuverlässigkeit:
1. Cloudflare-Konto → *Realtime → TURN Server* → Schlüssel anlegen (kostenloses Kontingent).
2. `supabase secrets set CF_TURN_KEY_ID=… CF_TURN_API_TOKEN=…`
3. `supabase functions deploy turn-credentials`

## 3. Web-App veröffentlichen (GitHub Pages, kostenlos)

1. *Settings → Pages → Source:* «GitHub Actions».
2. *Settings → Secrets and variables → Actions → Variables:*
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (öffentliche Werte)
   - optional `BASE_PATH` (Standard `/<Repository-Name>/`; bei eigener Domain `/`)
3. Optional *Settings → Environments → github-pages:* «Required reviewers» = du selbst.
4. *Actions → Deploy → Run workflow*. Die App ist danach unter der festen Adresse
   `https://<benutzer>.github.io/<repository>/` erreichbar (oder eigener Domain).

Alternativ Vercel (kostenloser Hobby-Plan): Projekt importieren, die zwei `VITE_…`-Variablen
setzen, Deployments manuell auslösen (`vercel.json` deaktiviert automatische Git-Deployments).

### Updates und Rollback

- Neue Version: `version` in `package.json` erhöhen, CHANGELOG ergänzen, mergen, Deploy starten.
  Installierte Apps laden das Update im Hintergrund und aktivieren es, sobald kein Spiel läuft.
- **Rollback Frontend:** *Deploy → Run workflow* mit `ref` = früherer Tag/Commit.
- **Datenbank:** Migrationen sind vorwärtsgerichtet. Fehler werden mit einer neuen Migration
  korrigiert; bestehende Migrationen nach dem Einspielen nie ändern. Vor jeder Migration:
  CI grün und *DB-Migration* zuerst mit `dry_run`. Im kostenlosen Plan gibt es keine
  selbst wiederherstellbaren Backups – vor grösseren Änderungen `supabase db dump` lokal sichern.

### Workflow «DB-Migration»

Benötigt Secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, Variable `SUPABASE_PROJECT_REF`
und ein Environment `production` (empfohlen mit Freigabe-Pflicht).

## Kosten (kostenlose Pläne)

| Dienst | Kostenlos | Was zuerst an Grenzen stösst |
| --- | --- | --- |
| [Supabase Free](https://supabase.com/pricing) | ja | gleichzeitige Realtime-Verbindungen, DB-Grösse; Projekt pausiert nach längerer Inaktivität ([Realtime-Limits](https://supabase.com/docs/guides/realtime/limits)) |
| GitHub Pages | ja (öffentliches Repository) | monatliches Traffic-Kontingent |
| [Cloudflare TURN](https://developers.cloudflare.com/realtime/turn/faq/) | ja (Gratis-Kontingent) | übertragenes Datenvolumen |

Die genauen Grenzen ändern sich; vor dem Start auf den verlinkten Seiten prüfen.
Kostenpflichtige Pläne werden nur nach ausdrücklicher Zustimmung eingerichtet.
