#!/usr/bin/env node
/**
 * Integrationstests für das Backend (supabase/migrations).
 *
 * Benötigt einen PostgreSQL-Server (≥ 15) mit pgcrypto und einen Superuser-Zugang, z. B. lokal
 * oder die Datenbank von `supabase start`. Das Skript legt eine frische Testdatenbank an, bildet
 * mit supabase/tests/supabase-shim.sql das Nötigste von Supabase nach (Rollen, auth.users,
 * auth.uid()), spielt alle Migrationen ein und ruft die RPC-Funktionen als Rolle `authenticated`
 * mit gesetzter Benutzer-ID auf – so wie PostgREST es für die App tut.
 *
 *   DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npm run test:db
 *
 * Testbenutzer existieren nur in dieser Wegwerf-Datenbank (keine simulierten Spieler im Produktivcode).
 */
import pg from 'pg';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { SCORING_CASES } from '../src/game/scoring.cases.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const adminUrl = process.env.DATABASE_URL;
if (!adminUrl) {
  console.error('DATABASE_URL fehlt (Superuser-Verbindung zu einem Test-PostgreSQL).');
  process.exit(2);
}
const dbName = `pa_test_${Date.now()}`;
const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
await admin.query(`create database ${dbName}`);
const testUrl = new URL(adminUrl);
testUrl.pathname = `/${dbName}`;

const db = new pg.Client({ connectionString: testUrl.toString() });
await db.connect();
db.on('notice', () => {});
await db.query(readFileSync(resolve(root, 'supabase/tests/supabase-shim.sql'), 'utf8'));
for (const f of readdirSync(resolve(root, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort()) {
  try {
    await db.query(readFileSync(resolve(root, 'supabase/migrations', f), 'utf8'));
  } catch (e) {
    console.error(`Migration ${f} fehlgeschlagen: ${e.message}`);
    await cleanup();
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// Hilfen
// ---------------------------------------------------------------------------
const arg = (v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v);

/** Ruft eine RPC-Funktion als angemeldeter Benutzer auf (wie PostgREST). */
async function call(client, uid, fn, args = {}) {
  const keys = Object.keys(args);
  const sql = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`;
  await client.query('begin');
  try {
    await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
    await client.query('set local role authenticated');
    const res = await client.query(sql, keys.map((k) => arg(args[k])));
    await client.query('commit');
    const r = res.rows[0].r;
    if (r && typeof r === 'object' && !Array.isArray(r) && r.__error) {
      const e = new Error(r.__error);
      e.soft = true;
      throw e;
    }
    return r;
  } catch (e) {
    if (!e.soft) await client.query('rollback').catch(() => {});
    throw e;
  }
}
const rpc = (uid, fn, args) => call(db, uid, fn, args);
async function rpcErr(uid, fn, args) {
  try {
    await rpc(uid, fn, args);
  } catch (e) {
    return e.message;
  }
  throw new Error(`${fn} hätte fehlschlagen sollen`);
}
async function newUser(name) {
  const { rows } = await db.query('insert into auth.users default values returning id');
  const id = rows[0].id;
  if (name) await rpc(id, 'register', { p_name: name, p_avatar: 1 });
  return id;
}
const sql1 = async (q, p = []) => (await db.query(q, p)).rows[0];

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  ✗ ${name}\n    ${e.stack?.split('\n').slice(0, 4).join('\n    ')}`);
  }
}
async function cleanup() {
  await db.end().catch(() => {});
  await admin.query(`drop database if exists ${dbName} with (force)`).catch(() => {});
  await admin.end().catch(() => {});
}

// ---------------------------------------------------------------------------
console.log('\nSicherheit');
// ---------------------------------------------------------------------------
await test('Client-Rollen können keine Tabellen direkt lesen oder schreiben', async () => {
  for (const t of ['profiles', 'decks', 'deck_cards', 'deck_installs', 'sdeck_codes', 'lobbies', 'answers', 'votes', 'notifications', 'friendships']) {
    for (const role of ['anon', 'authenticated']) {
      const r = await sql1(`select has_table_privilege($1, 'public.${t}', 'select') s, has_table_privilege($1, 'public.${t}', 'insert') i`, [role]);
      assert.equal(r.s, false, `${role} select ${t}`);
      assert.equal(r.i, false, `${role} insert ${t}`);
    }
  }
});
await test('anon darf keine Funktion ausführen, interne Funktionen sind gesperrt', async () => {
  const r = await sql1(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`);
  assert.equal(r.n, 0);
  const r2 = await sql1(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like '\\_%' and has_function_privilege('authenticated', p.oid, 'execute')`);
  assert.equal(r2.n, 0);
});
await test('alle SECURITY-DEFINER-Funktionen haben einen festen search_path', async () => {
  const r = await sql1(`select count(*)::int n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')`);
  assert.equal(r.n, 0);
});
await test('ohne Sitzung: NOT_AUTHENTICATED', async () => {
  assert.equal(await rpcErr(null, 'get_library'), 'NOT_AUTHENTICATED');
});

// ---------------------------------------------------------------------------
console.log('\nKonto');
// ---------------------------------------------------------------------------
const simon = await newUser('Simon');
const anna = await newUser('Anna');
const ben = await newUser('Ben');
const cara = await newUser('Cara');
await test('Name ist eindeutig (gross/klein egal), ungültige Namen abgelehnt', async () => {
  const u = await newUser();
  assert.equal(await rpc(u, 'name_available', { p_name: 'simon' }), false);
  assert.equal(await rpcErr(u, 'register', { p_name: 'SIMON', p_avatar: 0 }), 'NAME_TAKEN');
  assert.equal(await rpcErr(u, 'register', { p_name: 'x', p_avatar: 0 }), 'INVALID_NAME');
  assert.equal(await rpcErr(u, 'register', { p_name: '<script>', p_avatar: 0 }), 'INVALID_NAME');
  const p = await rpc(u, 'register', { p_name: '  Jörg   Müller ', p_avatar: 3 });
  assert.equal(p.name, 'Jörg Müller');
});
await test('Profil ändern, Einstellungen speichern', async () => {
  const p = await rpc(anna, 'update_profile', { p_name: 'Anna B', p_avatar: 5 });
  assert.equal(p.name, 'Anna B');
  assert.equal(p.avatar, 5);
  await rpc(anna, 'update_profile', { p_name: 'Anna', p_avatar: null });
  const s = await rpc(anna, 'save_settings', { p_settings: { theme: 'light', notif: { sync: false } } });
  assert.equal(s.settings.theme, 'light');
});

await test('Update-Hinweis: einmal pro Version, ungültige Versionen ignoriert', async () => {
  await rpc(anna, 'note_app_version', { p_version: '2.0.1' });
  await rpc(anna, 'note_app_version', { p_version: '2.0.1' });
  await rpc(anna, 'note_app_version', { p_version: '<b>x</b>' });
  const n = (await rpc(anna, 'list_notifications')).filter((x) => x.cat === 'upd');
  assert.equal(n.length, 1);
  assert.match(n[0].text, /2\.0\.1/);
});

// ---------------------------------------------------------------------------
console.log('\nPunktevergabe (identisch mit src/game/scoring.ts)');
// ---------------------------------------------------------------------------
for (const c of SCORING_CASES) {
  await test(`SQL: ${c.name}`, async () => {
    const entries = c.votes.map((v, i) => ({ id: `p${i}`, votes: v, name: `P${i}` }));
    const r = (await sql1('select public._score_round($1::jsonb) r', [JSON.stringify(entries)])).r;
    const byId = Object.fromEntries(r.scores.map((s) => [s.id, s]));
    assert.deepEqual(c.votes.map((_, i) => byId[`p${i}`].points), c.points);
    assert.deepEqual(c.votes.map((_, i) => byId[`p${i}`].place), c.places);
    assert.equal(r.voided, c.voided);
  });
}

// ---------------------------------------------------------------------------
console.log('\nDecks');
// ---------------------------------------------------------------------------
await test('Standarddecks: 12 Decks, 85 Karten, nicht bearbeitbar', async () => {
  const r = await sql1(`select count(distinct d.id)::int d, count(c.id)::int c from public.decks d join public.deck_cards c on c.deck_id = d.id where d.kind = 'std'`);
  assert.deepEqual([r.d, r.c], [12, 85]);
  const card = await sql1(`select id from public.deck_cards where deck_id = 'std1' limit 1`);
  assert.equal(await rpcErr(anna, 'update_card', { p_card: card.id, p_text: 'x' }), 'CARD_NOT_FOUND');
  assert.equal(await rpcErr(anna, 'delete_deck', { p_deck: 'std1' }), 'DECK_NOT_FOUND');
});
let annaDeck;
await test('eigenes Deck: erstellen, Karten hinzufügen/bearbeiten/duplizieren/verschieben/löschen', async () => {
  const r = await rpc(anna, 'create_deck', { p_name: 'Annas Fragen' });
  annaDeck = r.id;
  let lib = await rpc(anna, 'add_card', { p_deck: annaDeck, p_text: 'Frage eins?' });
  lib = await rpc(anna, 'add_card', { p_deck: annaDeck, p_text: 'Frage zwei?' });
  let d = lib.own.find((x) => x.id === annaDeck);
  assert.equal(d.cards.length, 2);
  lib = await rpc(anna, 'update_card', { p_card: d.cards[0].id, p_text: 'Frage 1?' });
  lib = await rpc(anna, 'duplicate_card', { p_card: d.cards[0].id });
  d = lib.own.find((x) => x.id === annaDeck);
  assert.deepEqual(d.cards.map((c) => c.text), ['Frage 1?', 'Frage 1?', 'Frage zwei?']);
  const other = (await rpc(anna, 'create_deck', { p_name: 'Zweites' })).id;
  await rpc(anna, 'save_prefs', { p_prefs: { [annaDeck]: { on: true, off: [d.cards[1].id] } } });
  lib = await rpc(anna, 'move_card', { p_card: d.cards[1].id, p_to: other });
  assert.equal(lib.own.find((x) => x.id === other).cards.length, 1);
  assert.deepEqual(lib.prefs[other].off, [d.cards[1].id], 'Deaktivierung wandert mit');
  lib = await rpc(anna, 'delete_deck', { p_deck: other });
  assert.equal(lib.own.length, 1);
  assert.equal(await rpcErr(anna, 'add_card', { p_deck: annaDeck, p_text: '   ' }), 'CARD_EMPTY');
  assert.equal(await rpcErr(anna, 'add_card', { p_deck: annaDeck, p_text: 'x'.repeat(161) }), 'INVALID_INPUT');
  assert.equal(await rpcErr(ben, 'add_card', { p_deck: annaDeck, p_text: 'fremd' }), 'DECK_NOT_FOUND');
});
let shareCode;
await test('Deck-Code: mehrfach nutzbar, Vorschau, live/fest, keine Doppelinstallation', async () => {
  shareCode = (await rpc(anna, 'share_deck', { p_deck: annaDeck })).code;
  assert.match(shareCode, /^PA-[A-Z2-9]{6}$/);
  assert.equal((await rpc(anna, 'share_deck', { p_deck: annaDeck })).code, shareCode);
  const pv = await rpc(ben, 'preview_deck', { p_code: shareCode.toLowerCase() });
  assert.equal(pv.name, 'Annas Fragen');
  assert.equal(pv.count, 2);
  let lib = await rpc(ben, 'install_deck', { p_code: shareCode, p_live: true });
  assert.equal(lib.installs.length, 1);
  assert.equal(await rpcErr(ben, 'install_deck', { p_code: shareCode, p_live: false }), 'ALREADY_INSTALLED');
  assert.equal(await rpcErr(ben, 'preview_deck', { p_code: shareCode }), 'ALREADY_INSTALLED');
  lib = await rpc(cara, 'install_deck', { p_code: shareCode, p_live: false });
  assert.equal(lib.installs[0].live, false);
  assert.equal(await rpcErr(anna, 'install_deck', { p_code: shareCode, p_live: true }), 'OWN_DECK');
  assert.equal(await rpcErr(ben, 'preview_deck', { p_code: 'PA-ZZZZZZ' }), 'DECK_CODE_INVALID');
});
await test('Live-Sync: Änderung erreicht Live-Installation (+ Benachrichtigung), feste Kopie bleibt', async () => {
  await rpc(anna, 'add_card', { p_deck: annaDeck, p_text: 'Neue Frage?' });
  const lb = await rpc(ben, 'get_library');
  assert.equal(lb.installs[0].cards.length, 3);
  const lc = await rpc(cara, 'get_library');
  assert.equal(lc.installs[0].cards.length, 2);
  const n = await rpc(ben, 'list_notifications');
  assert.ok(n.some((x) => x.cat === 'sync'));
  // Aktivierungen bleiben bei Updates erhalten
  const inst = lb.installs[0];
  await rpc(ben, 'save_prefs', { p_prefs: { [inst.id]: { on: true, off: [inst.cards[0].id] } } });
  await rpc(anna, 'update_card', { p_card: inst.cards[0].id, p_text: 'Frage 1 (neu)?' });
  const lb2 = await rpc(ben, 'get_library');
  assert.deepEqual(lb2.prefs[inst.id].off, [inst.cards[0].id]);
  assert.equal(lb2.installs[0].cards[0].text, 'Frage 1 (neu)?');
});
await test('Prefs: last-write-wins nach Zeitstempel', async () => {
  const old = new Date(Date.now() - 60_000).toISOString();
  await rpc(ben, 'save_prefs', { p_prefs: { std2: { on: false, off: [], at: new Date().toISOString() } } });
  const r = await rpc(ben, 'save_prefs', { p_prefs: { std2: { on: true, off: [], at: old } } });
  assert.equal(r.std2.on, false);
});
await test('Original gelöscht → Live-Installation wird feste Kopie', async () => {
  const d = (await rpc(anna, 'create_deck', { p_name: 'Temp' })).id;
  await rpc(anna, 'add_card', { p_deck: d, p_text: 'Temp?' });
  const code = (await rpc(anna, 'share_deck', { p_deck: d })).code;
  await rpc(cara, 'install_deck', { p_code: code, p_live: true });
  await rpc(anna, 'delete_deck', { p_deck: d });
  const lib = await rpc(cara, 'get_library');
  const i = lib.installs.find((x) => x.name === 'Temp');
  assert.equal(i.live, false);
  assert.equal(i.cards[0].text, 'Temp?');
  assert.equal(await rpcErr(cara, 'set_install_live', { p_install: i.id, p_live: true }), 'DECK_ORIGINAL_DELETED');
});

// ---------------------------------------------------------------------------
console.log('\nSDecks');
// ---------------------------------------------------------------------------
let sdeck, codes;
await test('nur der Ersteller (serverseitig) kann .sdeck anlegen', async () => {
  assert.equal(await rpcErr(simon, 'create_deck', { p_name: 'Geheim.sdeck' }), 'SDECK_NOT_ALLOWED');
  await db.query('update public.profiles set is_creator = true where id = $1', [simon]);
  const r = await rpc(simon, 'create_deck', { p_name: 'Geheim.sdeck' });
  sdeck = r.id;
  const d = r.library.own.find((x) => x.id === sdeck);
  assert.equal(d.sdeck, true);
  assert.equal(d.name, 'Geheim');
  await rpc(simon, 'add_card', { p_deck: sdeck, p_text: 'Geheime Frage?' });
  assert.equal(await rpcErr(simon, 'share_deck', { p_deck: sdeck }), 'SHARE_NOT_ALLOWED');
  assert.equal(await rpcErr(anna, 'sdeck_generate_codes', { p_deck: sdeck, p_count: 1 }), 'DECK_NOT_FOUND');
});
await test('SDeck-Codes sind einmalig', async () => {
  codes = (await rpc(simon, 'sdeck_generate_codes', { p_deck: sdeck, p_count: 3 })).codes.map((c) => c.code);
  assert.equal(codes.length, 3);
  assert.match(codes[0], /^SD-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const lib = await rpc(anna, 'redeem_sdeck', { p_code: codes[0] });
  assert.equal(lib.installs.find((i) => i.kind === 'sdeck').cards[0].text, 'Geheime Frage?');
  assert.equal(await rpcErr(ben, 'redeem_sdeck', { p_code: codes[0] }), 'SDECK_CODE_USED');
  assert.equal(await rpcErr(anna, 'redeem_sdeck', { p_code: codes[1] }), 'SDECK_ALREADY_INSTALLED');
  assert.equal(await rpcErr(ben, 'install_deck', { p_code: codes[1], p_live: true }), 'IS_SDECK_CODE');
  const inst = lib.installs.find((i) => i.kind === 'sdeck');
  assert.equal(await rpcErr(anna, 'set_install_live', { p_install: inst.id, p_live: false }), 'SDECK_ALWAYS_LIVE');
});
await test('gleichzeitiges Einlösen: genau ein Gewinner', async () => {
  const code = codes[1];
  const users = [];
  for (let i = 0; i < 6; i++) users.push(await newUser(`Race${i}`));
  const clients = await Promise.all(users.map(async () => {
    const c = new pg.Client({ connectionString: testUrl.toString() });
    await c.connect();
    return c;
  }));
  const results = await Promise.allSettled(users.map((u, i) => call(clients[i], u, 'redeem_sdeck', { p_code: code })));
  await Promise.all(clients.map((c) => c.end()));
  const ok = results.filter((r) => r.status === 'fulfilled').length;
  const used = results.filter((r) => r.status === 'rejected' && r.reason.message === 'SDECK_CODE_USED').length;
  assert.equal(ok, 1, JSON.stringify(results.map((r) => r.reason?.message ?? 'ok')));
  assert.equal(used, 5);
});
await test('fehlgeschlagene Code-Versuche zählen für das Rate-Limit', async () => {
  const u = await newUser('Brute');
  for (let i = 0; i < 10; i++) assert.equal(await rpcErr(u, 'redeem_sdeck', { p_code: `SD-AAAA-AAA${i}` }), 'SDECK_CODE_INVALID');
  assert.equal(await rpcErr(u, 'redeem_sdeck', { p_code: codes[2] }), 'RATE_LIMITED');
});
await test('Unbefugte sehen keine SDeck-Inhalte (auch nicht über Lobbys)', async () => {
  assert.equal((await rpc(ben, 'get_library')).installs.some((i) => i.kind === 'sdeck'), false);
  // Ben versucht, Annas SDeck-Installation als Kartenquelle einer Lobby zu verwenden
  const inst = (await rpc(anna, 'get_library')).installs.find((i) => i.kind === 'sdeck');
  assert.equal(await rpcErr(ben, 'create_lobby', { p_name: 'x', p_host_name: 'Ben', p_mode: 'one', p_decks: [inst.id, sdeck] }), 'NO_CARDS');
});
await test('Zugriff entziehen: alle Installationen weg, offene Codes ungültig', async () => {
  const r = await rpc(simon, 'sdeck_revoke', { p_deck: sdeck });
  assert.equal(r.revoked, true);
  assert.equal((await rpc(anna, 'get_library')).installs.some((i) => i.kind === 'sdeck'), false);
  assert.equal(await rpcErr(cara, 'redeem_sdeck', { p_code: codes[2] }), 'SDECK_CODE_REVOKED');
  const fresh = (await rpc(simon, 'sdeck_generate_codes', { p_deck: sdeck, p_count: 1 })).codes[0].code;
  await rpc(anna, 'redeem_sdeck', { p_code: fresh });
  assert.equal((await rpc(anna, 'get_library')).installs.some((i) => i.kind === 'sdeck'), true);
});

// ---------------------------------------------------------------------------
console.log('\nFreunde & Benachrichtigungen');
// ---------------------------------------------------------------------------
await test('Suche, Anfrage, Annahme, Online-Status', async () => {
  const s = await rpc(ben, 'search_players', { p_query: 'ann' });
  assert.equal(s[0].name, 'Anna');
  await rpc(ben, 'send_friend_request', { p_user: anna });
  const n = await rpc(anna, 'list_notifications');
  assert.ok(n.some((x) => x.cat === 'freq'));
  await rpc(anna, 'respond_friend_request', { p_user: ben, p_accept: true });
  const soc = await rpc(ben, 'get_social');
  assert.equal(soc.friends[0].name, 'Anna');
  assert.ok((await rpc(ben, 'list_notifications')).some((x) => x.cat === 'facc'));
});
await test('gegenseitige Anfrage → automatisch befreundet', async () => {
  await rpc(cara, 'send_friend_request', { p_user: ben });
  await rpc(ben, 'send_friend_request', { p_user: cara });
  assert.equal((await rpc(cara, 'get_social')).friends.length, 1);
});
await test('Benachrichtigungskategorie deaktiviert → keine Benachrichtigung', async () => {
  // Anna hat sync deaktiviert (oben gespeichert)
  const before = (await rpc(anna, 'list_notifications')).filter((x) => x.cat === 'sync').length;
  const code = (await rpc(ben, 'create_deck', { p_name: 'Bens Deck' })).id;
  const sc = (await rpc(ben, 'share_deck', { p_deck: code })).code;
  await rpc(anna, 'install_deck', { p_code: sc, p_live: true });
  await rpc(ben, 'add_card', { p_deck: code, p_text: 'Hallo?' });
  assert.equal((await rpc(anna, 'list_notifications')).filter((x) => x.cat === 'sync').length, before);
});

// ---------------------------------------------------------------------------
console.log('\nOnline-Lobbys');
// ---------------------------------------------------------------------------
const state = (u, lobby) => rpc(u, 'get_lobby_state', { p_lobby: lobby });
async function lobbyWith(mode, users, decks = ['std1', 'std2']) {
  const [host, ...rest] = users;
  const names = { [simon]: 'Simon', [anna]: 'Anna', [ben]: 'Ben', [cara]: 'Cara' };
  const s = await rpc(host, 'create_lobby', { p_name: 'Testabend', p_host_name: names[host] ?? 'Host', p_mode: mode, p_decks: decks });
  for (const u of rest) await rpc(u, 'join_lobby', { p_code: s.lobby.code.toLowerCase(), p_name: names[u] ?? 'Gast' });
  return s.lobby.id;
}
await test('Lobby: Mindestspielerzahl, Raumcode, Start nur durch Host', async () => {
  const s = await rpc(simon, 'create_lobby', { p_name: 'Runde', p_host_name: 'Simon', p_mode: 'best', p_decks: ['std1'] });
  assert.match(s.lobby.code, /^[A-HJ-NP-Z2-9]{6}$/);
  const id = s.lobby.id;
  await rpc(anna, 'join_lobby', { p_code: s.lobby.code, p_name: 'Anna' });
  assert.equal(await rpcErr(simon, 'start_game', { p_lobby: id }), 'NOT_ENOUGH_PLAYERS');
  await rpc(ben, 'join_lobby', { p_code: s.lobby.code, p_name: 'Ben' });
  assert.equal(await rpcErr(anna, 'start_game', { p_lobby: id }), 'NOT_HOST');
  const st = await rpc(simon, 'start_game', { p_lobby: id });
  assert.equal(st.lobby.phase, 'question');
  assert.ok(st.card.text.length > 0);
  await rpc(simon, 'dissolve_lobby', { p_lobby: id });
  assert.equal(await rpcErr(cara, 'join_lobby', { p_code: s.lobby.code, p_name: 'Cara' }), 'LOBBY_NOT_FOUND');
});
await test('Lobby: maximal 10 Spieler, Name in der Lobby eindeutig', async () => {
  const s = await rpc(simon, 'create_lobby', { p_name: 'Voll', p_host_name: 'Simon', p_mode: 'one', p_decks: ['std1'] });
  assert.equal(await rpcErr(anna, 'join_lobby', { p_code: s.lobby.code, p_name: 'simon' }), 'NAME_TAKEN');
  for (let i = 0; i < 9; i++) await rpc(await newUser(`Voll${i}`), 'join_lobby', { p_code: s.lobby.code, p_name: `Gast ${i}` });
  assert.equal(await rpcErr(anna, 'join_lobby', { p_code: s.lobby.code, p_name: 'Anna' }), 'LOBBY_FULL');
  await rpc(simon, 'dissolve_lobby', { p_lobby: s.lobby.id });
});
await test('Best Answer: Antworten verdeckt, anonyme Abstimmung, keine eigene Stimme, Auswertung', async () => {
  const id = await lobbyWith('best', [simon, anna, ben, cara]);
  await rpc(simon, 'start_game', { p_lobby: id });
  await rpc(simon, 'submit_answer', { p_lobby: id, p_text: 'Antwort Simon' });
  assert.equal(await rpcErr(simon, 'submit_answer', { p_lobby: id, p_text: 'nochmal' }), 'ALREADY_ANSWERED');
  let st = await state(anna, id);
  assert.equal(st.lobby.phase, 'question');
  assert.equal(st.answers.length, 0, 'Antworten vor Abschluss unsichtbar');
  assert.deepEqual(st.progress, { done: 1, total: 4 });
  await rpc(anna, 'submit_answer', { p_lobby: id, p_text: 'Antwort Anna' });
  await rpc(ben, 'submit_answer', { p_lobby: id, p_text: 'Antwort Ben' });
  st = await rpc(cara, 'submit_answer', { p_lobby: id, p_text: 'Antwort Cara' });
  assert.equal(st.lobby.phase, 'vote');
  assert.equal(st.answers.length, 4);
  for (const a of st.answers) assert.deepEqual(Object.keys(a).sort(), ['id', 'mine', 'text'], 'keine Autoren');
  const byText = Object.fromEntries(st.answers.map((a) => [a.text, a.id]));
  assert.equal(await rpcErr(cara, 'submit_vote', { p_lobby: id, p_answer: byText['Antwort Cara'] }), 'OWN_ANSWER');
  await rpc(cara, 'submit_vote', { p_lobby: id, p_answer: byText['Antwort Anna'] });
  assert.equal(await rpcErr(cara, 'submit_vote', { p_lobby: id, p_answer: byText['Antwort Ben'] }), 'ALREADY_VOTED');
  await rpc(simon, 'submit_vote', { p_lobby: id, p_answer: byText['Antwort Anna'] });
  await rpc(anna, 'submit_vote', { p_lobby: id, p_answer: byText['Antwort Ben'] });
  st = await rpc(ben, 'submit_vote', { p_lobby: id, p_answer: byText['Antwort Anna'] });
  assert.equal(st.lobby.phase, 'rank');
  const res = Object.fromEntries(st.results.map((r) => [r.name, r]));
  assert.deepEqual([res.Anna.points, res.Ben.points, res.Simon.points, res.Cara.points], [3, 2, 0, 0]);
  assert.equal(res.Anna.answer, 'Antwort Anna');
  assert.equal(st.voided, false);
  // nächste Runde: Punkte bleiben, Antworten der Vorrunde sind gelöscht (kein Spielverlauf)
  st = await rpc(simon, 'next_round', { p_lobby: id, p_round: st.lobby.round });
  assert.equal(st.lobby.phase, 'question');
  assert.equal((await sql1('select count(*)::int n from public.answers where lobby_id = $1', [id])).n, 0);
  assert.equal(st.scores.find((s) => s.name === 'Anna').pts, 3);
  // Spiel beenden → Endrangliste, Statistik
  st = await rpc(simon, 'end_game', { p_lobby: id });
  assert.equal(st.lobby.phase, 'final');
  const pa = await rpc(anna, 'get_me');
  assert.equal(pa.stats.online, 1);
  assert.equal(pa.stats.baWins, 1);
  assert.equal(pa.stats.points, 3);
  assert.equal(pa.best.a, 'Antwort Anna');
  await rpc(simon, 'dissolve_lobby', { p_lobby: id });
});
await test('Best Answer: Dreier-Gleichstand auf Platz 1 → Runde punktlos', async () => {
  const id = await lobbyWith('best', [simon, anna, ben]);
  await rpc(simon, 'start_game', { p_lobby: id });
  for (const [u, t] of [[simon, 'S'], [anna, 'A'], [ben, 'B']]) await rpc(u, 'submit_answer', { p_lobby: id, p_text: t });
  const ans = Object.fromEntries((await state(simon, id)).answers.map((a) => [a.text, a.id]));
  await rpc(simon, 'submit_vote', { p_lobby: id, p_answer: ans.A });
  await rpc(anna, 'submit_vote', { p_lobby: id, p_answer: ans.B });
  const st = await rpc(ben, 'submit_vote', { p_lobby: id, p_answer: ans.S });
  assert.equal(st.voided, true);
  assert.ok(st.results.every((r) => r.points === 0));
  await rpc(simon, 'dissolve_lobby', { p_lobby: id });
});
await test('One Card: nur Host deckt auf; Karten wiederholen sich nicht vor Ende des Pools', async () => {
  const id = await lobbyWith('one', [simon, anna], ['std1']);
  const pool = (await sql1(`select count(*)::int n from public.deck_cards where deck_id = 'std1'`)).n;
  let st = await rpc(simon, 'start_game', { p_lobby: id });
  const seen = [st.card.text];
  for (let i = 1; i < pool; i++) {
    await rpc(simon, 'submit_answer', { p_lobby: id, p_text: 'ok' });
    await rpc(anna, 'submit_answer', { p_lobby: id, p_text: 'ok' });
    assert.equal(await rpcErr(anna, 'next_round', { p_lobby: id, p_round: i }), 'NOT_HOST');
    st = await rpc(simon, 'next_round', { p_lobby: id, p_round: i });
    seen.push(st.card.text);
  }
  assert.equal(new Set(seen).size, pool);
  await rpc(simon, 'dissolve_lobby', { p_lobby: id });
});
await test('Wild Cards: jeder eine andere Karte', async () => {
  const id = await lobbyWith('wild', [simon, anna, ben]);
  await rpc(simon, 'start_game', { p_lobby: id });
  const cards = [];
  for (const u of [simon, anna, ben]) cards.push((await state(u, id)).card.text);
  assert.equal(new Set(cards).size, 3);
  await rpc(simon, 'dissolve_lobby', { p_lobby: id });
});
await test('Verbindungsabbruch: 60 s Kulanz, danach entfernt; Rückkehr behält Punkte (Host-Anfrage)', async () => {
  const id = await lobbyWith('best', [simon, anna, ben, cara]);
  await rpc(simon, 'start_game', { p_lobby: id });
  for (const u of [simon, anna, ben, cara]) await rpc(u, 'submit_answer', { p_lobby: id, p_text: `A${u.slice(0, 4)}` });
  const ans = (await state(simon, id)).answers;
  const other = (u) => ans.find((a) => !a.mine && true);
  for (const u of [simon, anna, ben, cara]) {
    const st = await state(u, id);
    const target = st.answers.find((a) => !a.mine);
    await rpc(u, 'submit_vote', { p_lobby: id, p_answer: target.id });
  }
  void other;
  const score = (await state(cara, id)).me.score;
  // Cara verliert die Verbindung
  await db.query(`update public.lobby_members set last_seen = now() - interval '30 seconds' where lobby_id = $1 and user_id = $2`, [id, cara]);
  let st = await state(simon, id);
  assert.equal(st.players.find((p) => p.name === 'Cara').conn, 'dc');
  await db.query(`update public.lobby_members set last_seen = now() - interval '71 seconds' where lobby_id = $1 and user_id = $2`, [id, cara]);
  st = await state(simon, id);
  assert.equal(st.players.some((p) => p.name === 'Cara'), false);
  // Rückkehr → Anfrage an Host, Punkte bleiben
  const code = st.lobby.code;
  st = await rpc(cara, 'join_lobby', { p_code: code, p_name: 'Cara' });
  assert.equal(st.me.state, 'requesting');
  const hs = await state(simon, id);
  assert.equal(hs.requests[0].returning, true);
  await rpc(simon, 'respond_join', { p_lobby: id, p_user: cara, p_accept: true });
  st = await state(cara, id);
  assert.equal(st.me.state, 'pending', 'wartet auf die nächste Runde');
  assert.equal(st.me.score, score);
  st = await rpc(simon, 'next_round', { p_lobby: id, p_round: st.lobby.round });
  assert.equal((await state(cara, id)).me.state, 'active');
  await rpc(simon, 'dissolve_lobby', { p_lobby: id });
});
await test('Host-Rechte: kicken, übertragen; Host verlässt → neuer Host', async () => {
  const id = await lobbyWith('one', [simon, anna, ben]);
  assert.equal(await rpcErr(anna, 'kick_player', { p_lobby: id, p_user: ben }), 'NOT_HOST');
  await rpc(simon, 'kick_player', { p_lobby: id, p_user: ben });
  assert.equal((await state(ben, id)).me.goneReason, 'kicked');
  await rpc(simon, 'transfer_host', { p_lobby: id, p_user: anna });
  assert.equal((await state(anna, id)).me.isHost, true);
  await rpc(anna, 'leave_lobby', { p_lobby: id });
  assert.equal((await state(simon, id)).me.isHost, true);
  await rpc(simon, 'leave_lobby', { p_lobby: id });
  assert.equal((await sql1('select status from public.lobbies where id = $1', [id])).status, 'closed');
});
await test('Einladung: nur an Freunde, Annahme liefert den Code', async () => {
  const id = await lobbyWith('one', [anna]);
  assert.equal(await rpcErr(anna, 'invite_friend', { p_lobby: id, p_user: cara }), 'NOT_FRIENDS');
  await rpc(anna, 'invite_friend', { p_lobby: id, p_user: ben });
  const inv = (await rpc(ben, 'list_notifications')).find((n) => n.cat === 'inv');
  const r = await rpc(ben, 'respond_invite', { p_notification: inv.id, p_accept: true });
  assert.match(r.code, /^[A-Z2-9]{6}$/);
  await rpc(anna, 'dissolve_lobby', { p_lobby: id });
});
await test('Nicht-Mitglieder sehen keinen Lobbyzustand', async () => {
  const id = await lobbyWith('one', [anna]);
  assert.equal(await rpcErr(cara, 'get_lobby_state', { p_lobby: id }), 'NOT_IN_LOBBY');
  await rpc(anna, 'dissolve_lobby', { p_lobby: id });
});

await test('Sprachkanal: nur Lobby-Mitglieder (Prüfung als angemeldeter Benutzer)', async () => {
  const id = await lobbyWith('one', [anna]);
  assert.equal(await rpc(anna, 'voice_allowed', { p_topic: 'voice:' + id }), true);
  assert.equal(await rpc(cara, 'voice_allowed', { p_topic: 'voice:' + id }), false);
  assert.equal(await rpc(anna, 'voice_allowed', { p_topic: 'other:' + id }), false);
  await rpc(anna, 'dissolve_lobby', { p_lobby: id });
});

// ---------------------------------------------------------------------------
console.log('\nKonto löschen');
// ---------------------------------------------------------------------------
await test('Konto löschen: Profil weg, Live-Installationen anderer werden feste Kopien', async () => {
  await rpc(anna, 'delete_account');
  assert.equal((await sql1('select count(*)::int n from public.profiles where id = $1', [anna])).n, 0);
  const lib = await rpc(ben, 'get_library');
  const i = lib.installs.find((x) => x.name === 'Annas Fragen');
  assert.equal(i.live, false);
  assert.equal(i.cards.length, 3);
});

await cleanup();
console.log(`\n${passed} bestanden, ${failures.length} fehlgeschlagen`);
if (failures.length) process.exit(1);
