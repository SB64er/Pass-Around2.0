#!/usr/bin/env node
/**
 * Integrationstests für das Multiplayer-Backend (supabase/migrations).
 *
 * Benötigt einen PostgreSQL-Server (≥ 15) mit pgcrypto, z. B. lokal oder die
 * Datenbank von `supabase start`. Das Skript legt eine frische Testdatenbank an,
 * spielt die Migration ein und ruft die RPC-Funktionen als Rolle `anon` auf –
 * genau wie die App über Supabase.
 *
 *   DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npm run test:db
 */
import pg from 'pg';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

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
await db.query(readFileSync(resolve(root, 'supabase/tests/supabase-shim.sql'), 'utf8'));
for (const f of readdirSync(resolve(root, 'supabase/migrations')).sort()) {
  await db.query(readFileSync(resolve(root, 'supabase/migrations', f), 'utf8'));
}

/** Ruft eine RPC-Funktion als Rolle anon auf (wie PostgREST). */
async function rpc(fn, args = {}) {
  const keys = Object.keys(args);
  const sql = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`;
  await db.query('set role anon');
  try {
    const res = await db.query(sql, keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k])));
    return res.rows[0].r;
  } finally {
    await db.query('reset role');
  }
}
async function rpcErr(fn, args) {
  try {
    await rpc(fn, args);
  } catch (e) {
    return e.message;
  }
  throw new Error(`${fn} hätte fehlschlagen sollen`);
}
const S = (s) => ({ p_player: s.playerId, p_token: s.token });
const state = (s) => rpc('get_state', S(s));

const CARDS = Array.from({ length: 10 }, (_, i) => ({
  id: `c-${i}`, category: 'cat', categoryName: 'Kategorie', color: '#30D158', text: `Frage ${i}`,
}));

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.error(`  ✗ ${name}\n    ${e.stack || e}`);
    process.exitCode = 1;
  }
}

console.log(`Multiplayer-Backend (${dbName})`);

await test('Lobby erstellen: sechsstelliger Code, Host gesetzt', async () => {
  const h = await rpc('create_lobby', { p_name: 'Alex', p_mode: 'one', p_cards: CARDS });
  assert.match(h.code, /^\d{6}$/);
  assert.equal(h.state.me.isHost, true);
  assert.equal(h.state.lobby.status, 'waiting');
  assert.equal(h.state.lobby.deckSize, 10);
});

await test('Zugriffsschutz: Clients können Tabellen nicht direkt lesen/ändern', async () => {
  await db.query('set role anon');
  try {
    await assert.rejects(db.query('select * from public.players'), /permission denied/);
    await assert.rejects(db.query('update public.players set score = 99'), /permission denied/);
    await assert.rejects(db.query('select public._tally(gen_random_uuid())'), /permission denied/);
    const r = await db.query('select * from public.lobby_signals');
    assert.ok(r.rows.length >= 1);
    assert.deepEqual(Object.keys(r.rows[0]).sort(), ['lobby_id', 'updated_at', 'version']);
  } finally {
    await db.query('reset role');
  }
});

await test('Ungültige Codes, doppelte Namen, falsches Token', async () => {
  const h = await rpc('create_lobby', { p_name: 'Host', p_mode: 'one', p_cards: CARDS });
  assert.match(await rpcErr('join_lobby', { p_code: '12ab56', p_name: 'X' }), /INVALID_CODE/);
  const missing = h.code === '000000' ? '000001' : '000000';
  assert.match(await rpcErr('check_lobby', { p_code: missing }), /LOBBY_NOT_FOUND/);
  assert.equal((await rpc('check_lobby', { p_code: h.code })).players, 1);
  assert.match(await rpcErr('join_lobby', { p_code: h.code, p_name: ' host ' }), /NAME_TAKEN/);
  assert.match(await rpcErr('join_lobby', { p_code: h.code, p_name: '   ' }), /INVALID_NAME/);
  assert.match(await rpcErr('join_lobby', { p_code: h.code, p_name: 'x'.repeat(17) }), /INVALID_NAME/);
  assert.match(await rpcErr('get_state', { p_player: h.playerId, p_token: 'falsch' }), /INVALID_SESSION/);
  assert.match(await rpcErr('create_lobby', { p_name: 'A', p_mode: 'poker', p_cards: CARDS }), /INVALID_MODE/);
  assert.match(await rpcErr('create_lobby', { p_name: 'A', p_mode: 'one', p_cards: [] }), /NO_CARDS/);
});

await test('One Card: nur Host startet, alle sehen dieselbe Karte, keine Wiederholung vor Ende des Stapels', async () => {
  const h = await rpc('create_lobby', { p_name: 'Host', p_mode: 'one', p_cards: CARDS });
  const g = await rpc('join_lobby', { p_code: h.code, p_name: 'Gast' });
  assert.match(await rpcErr('start_game', S(g)), /NOT_HOST/);
  let st = await rpc('start_game', S(h));
  assert.equal(st.lobby.status, 'playing');
  assert.equal(st.lobby.round, 1);
  const gs = await state(g);
  assert.equal(gs.card.id, st.card.id);
  assert.match(await rpcErr('next_round', { ...S(g), p_round: 1 }), /NOT_HOST/);
  const seen = [st.card.id];
  for (let i = 2; i <= 10; i++) {
    st = await rpc('next_round', { ...S(h), p_round: i - 1 });
    assert.equal(st.lobby.round, i);
    seen.push(st.card.id);
  }
  assert.equal(new Set(seen).size, 10, 'jede Karte genau einmal pro Durchgang');
  const before = st.card.id;
  st = await rpc('next_round', { ...S(h), p_round: 10 });
  assert.notEqual(st.card.id, before, 'keine direkte Wiederholung beim neuen Durchgang');
  // veralteter Doppelklick ändert nichts
  const again = await rpc('next_round', { ...S(h), p_round: 10 });
  assert.equal(again.lobby.round, 11);
});

await test('Start erst ab zwei aktiven Spielern', async () => {
  const h = await rpc('create_lobby', { p_name: 'Solo', p_mode: 'one', p_cards: CARDS });
  assert.match(await rpcErr('start_game', S(h)), /NOT_ENOUGH_PLAYERS/);
});

await test('Wild Cards: individuelle Karten, synchroner Rundenstart wenn alle bereit', async () => {
  const h = await rpc('create_lobby', { p_name: 'H', p_mode: 'wild', p_cards: CARDS });
  const a = await rpc('join_lobby', { p_code: h.code, p_name: 'A' });
  const b = await rpc('join_lobby', { p_code: h.code, p_name: 'B' });
  await rpc('start_game', S(h));
  const cards = [(await state(h)).card.id, (await state(a)).card.id, (await state(b)).card.id];
  assert.equal(new Set(cards).size, 3, 'jeder Spieler hat eine eigene Frage');
  let st = await rpc('set_ready', { ...S(h), p_ready: true });
  assert.equal(st.lobby.round, 1);
  await rpc('set_ready', { ...S(a), p_ready: true });
  st = await rpc('set_ready', { ...S(b), p_ready: true });
  assert.equal(st.lobby.round, 2, 'nächste Runde startet automatisch');
  assert.ok(st.players.every((p) => !p.ready));
  // später Beitritt erhält sofort eine Karte
  const c = await rpc('join_lobby', { p_code: h.code, p_name: 'C' });
  assert.ok(c.state.card, 'Nachzügler hat eine Karte');
});

await test('Best Answer: anonyme Antworten, keine Stimme für sich selbst, Auswertung, Gleichstand', async () => {
  const h = await rpc('create_lobby', { p_name: 'H', p_mode: 'best', p_cards: CARDS });
  const a = await rpc('join_lobby', { p_code: h.code, p_name: 'A' });
  const b = await rpc('join_lobby', { p_code: h.code, p_name: 'B' });
  let st = await rpc('start_game', S(h));
  assert.equal(st.lobby.phase, 'answering');
  assert.match(await rpcErr('submit_vote', { ...S(h), p_answer: h.playerId }), /INVALID_PHASE/);
  await rpc('submit_answer', { ...S(h), p_text: 'Antwort H' });
  assert.match(await rpcErr('submit_answer', { ...S(h), p_text: 'nochmal' }), /ALREADY_ANSWERED/);
  assert.match(await rpcErr('submit_answer', { ...S(a), p_text: '   ' }), /INVALID_ANSWER/);
  await rpc('submit_answer', { ...S(a), p_text: 'Antwort A' });
  st = await state(h);
  assert.equal(st.lobby.phase, 'answering');
  assert.equal(st.players.filter((p) => p.answered).length, 2);
  st = await rpc('submit_answer', { ...S(b), p_text: 'Antwort B' });
  assert.equal(st.lobby.phase, 'voting');
  assert.equal(st.answers.length, 3);
  assert.ok(st.answers.every((x) => !('author' in x)), 'Antworten sind anonym');
  const byText = (s, t) => s.answers.find((x) => x.text === t).id;
  const mine = st.answers.find((x) => x.mine);
  assert.equal(mine.text, 'Antwort B');
  assert.match(await rpcErr('submit_vote', { ...S(b), p_answer: mine.id }), /OWN_ANSWER/);
  // H → A, A → H, B → A  ⇒ A gewinnt mit 2 Stimmen
  await rpc('submit_vote', { ...S(h), p_answer: byText(st, 'Antwort A') });
  assert.match(await rpcErr('submit_vote', { ...S(h), p_answer: byText(st, 'Antwort B') }), /ALREADY_VOTED/);
  await rpc('submit_vote', { ...S(a), p_answer: byText(st, 'Antwort H') });
  st = await rpc('submit_vote', { ...S(b), p_answer: byText(st, 'Antwort A') });
  assert.equal(st.lobby.phase, 'results');
  assert.equal(st.winners.length, 1);
  assert.equal(st.winners[0].name, 'A');
  assert.equal(st.winners[0].votes, 2);
  assert.deepEqual(Object.fromEntries(st.players.map((p) => [p.name, p.score])), { H: 0, A: 1, B: 0 });
  assert.ok(st.answers.every((x) => 'author' in x), 'nach Auswertung werden Autoren gezeigt');

  // Runde 2: Gleichstand → beide erhalten einen Punkt
  assert.match(await rpcErr('next_round', { ...S(a), p_round: 1 }), /NOT_HOST/);
  st = await rpc('next_round', { ...S(h), p_round: 1 });
  assert.equal(st.lobby.phase, 'answering');
  assert.equal(st.lobby.round, 2);
  await rpc('submit_answer', { ...S(h), p_text: 'h2' });
  await rpc('submit_answer', { ...S(a), p_text: 'a2' });
  st = await rpc('submit_answer', { ...S(b), p_text: 'b2' });
  await rpc('submit_vote', { ...S(h), p_answer: byText(st, 'a2') });
  await rpc('submit_vote', { ...S(a), p_answer: byText(st, 'h2') });
  st = await rpc('submit_vote', { ...S(b), p_answer: byText(st, 'b2') === undefined ? null : byText(st, 'h2') });
  // H: 1 (A) + 1 (B) = 2 Stimmen → nur H gewinnt
  assert.deepEqual(Object.fromEntries(st.players.map((p) => [p.name, p.score])), { H: 1, A: 1, B: 0 });

  st = await rpc('next_round', { ...S(h), p_round: 2 });
  await rpc('submit_answer', { ...S(h), p_text: 'h3' });
  await rpc('submit_answer', { ...S(a), p_text: 'a3' });
  st = await rpc('submit_answer', { ...S(b), p_text: 'b3' });
  await rpc('submit_vote', { ...S(h), p_answer: byText(st, 'a3') });
  await rpc('submit_vote', { ...S(a), p_answer: byText(st, 'b3') });
  st = await rpc('submit_vote', { ...S(b), p_answer: byText(st, 'h3') });
  assert.equal(st.winners.length, 3, 'Gleichstand: alle Erstplatzierten');
  assert.deepEqual(Object.fromEntries(st.players.map((p) => [p.name, p.score])), { H: 2, A: 2, B: 1 });
});

await test('Inaktive Spieler blockieren die Runde nicht; Host kann Phase vorziehen', async () => {
  const h = await rpc('create_lobby', { p_name: 'H', p_mode: 'best', p_cards: CARDS });
  const a = await rpc('join_lobby', { p_code: h.code, p_name: 'A' });
  const b = await rpc('join_lobby', { p_code: h.code, p_name: 'B' });
  const c = await rpc('join_lobby', { p_code: h.code, p_name: 'C' });
  await rpc('start_game', S(h));
  await rpc('submit_answer', { ...S(h), p_text: 'x' });
  await rpc('submit_answer', { ...S(a), p_text: 'y' });
  // C antwortet nicht, ist aber verbunden → Host zieht vor
  assert.match(await rpcErr('force_advance', S(a)), /NOT_HOST/);
  // B verliert die Verbindung
  await db.query(`update public.players set last_seen = now() - interval '1 minute' where id = $1`, [b.playerId]);
  let st = await state(h);
  assert.equal(st.lobby.phase, 'answering');
  assert.equal(st.players.find((p) => p.name === 'B').active, false);
  st = await rpc('force_advance', S(h));
  assert.equal(st.lobby.phase, 'voting');
  assert.equal(st.answers.length, 2);
  // C kann nicht antworten, aber abstimmen; inaktiver B wird nicht abgewartet
  await rpc('submit_vote', { ...S(h), p_answer: st.answers.find((x) => !x.mine).id });
  await rpc('submit_vote', { ...S(a), p_answer: (await state(a)).answers.find((x) => !x.mine).id });
  st = await rpc('submit_vote', { ...S(c), p_answer: st.answers[0].id });
  assert.equal(st.lobby.phase, 'results');
  // B verbindet sich wieder (gleiches Token) und sieht den aktuellen Stand
  const back = await state(b);
  assert.equal(back.lobby.phase, 'results');
  assert.equal(back.players.find((p) => p.name === 'B').active, true);
});

await test('Hostwechsel beim Verlassen und bei Verbindungsabbruch', async () => {
  const h = await rpc('create_lobby', { p_name: 'H', p_mode: 'one', p_cards: CARDS });
  const a = await rpc('join_lobby', { p_code: h.code, p_name: 'A' });
  const b = await rpc('join_lobby', { p_code: h.code, p_name: 'B' });
  await rpc('leave_lobby', S(h));
  let st = await state(a);
  assert.equal(st.me.isHost, true, 'frühester verbleibender Spieler wird Host');
  assert.equal(st.players.length, 2);
  assert.match(await rpcErr('get_state', S(h)), /INVALID_SESSION/);
  // A bricht ab → nach 30 s übernimmt B
  await db.query(`update public.players set last_seen = now() - interval '45 seconds' where id = $1`, [a.playerId]);
  st = await rpc('heartbeat', S(b));
  assert.equal(st.me.isHost, true);
  // Name eines lange getrennten Spielers wird frei
  await db.query(`update public.players set last_seen = now() - interval '5 minutes' where id = $1`, [a.playerId]);
  const a2 = await rpc('join_lobby', { p_code: h.code, p_name: 'a' });
  assert.equal(a2.state.players.length, 2);
  assert.match(await rpcErr('get_state', S(a)), /INVALID_SESSION/);
});

await test('Leere und abgelaufene Lobbys werden entfernt', async () => {
  const h = await rpc('create_lobby', { p_name: 'H', p_mode: 'one', p_cards: CARDS });
  await rpc('leave_lobby', S(h));
  assert.match(await rpcErr('check_lobby', { p_code: h.code }), /LOBBY_NOT_FOUND/);
  const old = await rpc('create_lobby', { p_name: 'Alt', p_mode: 'one', p_cards: CARDS });
  await db.query(`update public.players set last_seen = now() - interval '2 hours' where lobby_id = $1`, [old.lobbyId]);
  await db.query(`update public.lobbies set created_at = now() - interval '3 hours' where id = $1`, [old.lobbyId]);
  await rpc('create_lobby', { p_name: 'Neu', p_mode: 'one', p_cards: CARDS });
  const r = await db.query('select count(*)::int as n from public.lobbies where id = $1', [old.lobbyId]);
  assert.equal(r.rows[0].n, 0);
});

await db.end();
await admin.query(`drop database ${dbName}`);
await admin.end();
console.log(`\n${passed} Backend-Tests bestanden${process.exitCode ? ' – es gab Fehler' : ''}.`);
