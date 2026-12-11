#!/usr/bin/env node
/**
 * NUR FÜR TESTS – niemals produktiv einsetzen.
 * Minimaler Ersatz für Supabase (PostgREST-RPC + anonyme Auth) auf Basis eines lokalen
 * PostgreSQL. Die Funktionen laufen wie bei Supabase als Rolle `authenticated` mit
 * request.jwt.claim.sub = Benutzer-ID, also mit denselben Rechten und Prüfungen.
 *
 * Realtime (WebSockets) und Sprachchat werden NICHT nachgebildet: Die App fällt auf die
 * Heartbeat-Synchronisierung zurück. Realtime/Voice müssen gegen ein echtes Supabase-Projekt
 * getestet werden.
 *
 *   DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres node e2e/support/rpc-bridge.mjs
 */
import http from 'node:http';
import { randomUUID, randomBytes } from 'node:crypto';
import pg from 'pg';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const adminUrl = process.env.DATABASE_URL;
const port = Number(process.env.BRIDGE_PORT || 54321);
if (!adminUrl) throw new Error('DATABASE_URL fehlt');

const dbName = `pa_e2e_${Date.now()}`;
const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
await admin.query(`create database ${dbName}`);
await admin.end();

const url = new URL(adminUrl);
url.pathname = `/${dbName}`;
const setup = new pg.Client({ connectionString: url.toString() });
await setup.connect();
await setup.query(readFileSync(resolve(root, 'supabase/tests/supabase-shim.sql'), 'utf8'));
for (const f of readdirSync(resolve(root, 'supabase/migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  await setup.query(readFileSync(resolve(root, 'supabase/migrations', f), 'utf8'));
}
// Parametertypen je Funktion (jsonb als JSON-Text, Arrays als Array – wie PostgREST)
const ARGT = new Map();
for (const r of (await setup.query(`
  select p.proname, n as arg, format_type(t, null) as type
  from pg_proc p, unnest(p.proargnames, p.proargtypes::oid[]) as u(n, t)
  where p.pronamespace = 'public'::regnamespace`)).rows) {
  if (!ARGT.has(r.proname)) ARGT.set(r.proname, {});
  ARGT.get(r.proname)[r.arg] = r.type;
}
await setup.end();

const pool = new pg.Pool({ connectionString: url.toString(), max: 10 });
const FN = /^[a-z_][a-z0-9_]*$/;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const refresh = new Map(); // refresh_token → Benutzer-ID

function session(uid) {
  const now = Math.floor(Date.now() / 1000);
  const rt = randomBytes(16).toString('hex');
  refresh.set(rt, uid);
  const user = { id: uid, aud: 'authenticated', role: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  return {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, role: 'authenticated', aud: 'authenticated', exp: now + 3600, iat: now, is_anonymous: true })}.test`,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: now + 3600,
    refresh_token: rt,
    user,
  };
}
function uidFrom(req) {
  const t = (req.headers.authorization || '').replace(/^Bearer /i, '');
  try {
    const p = JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString());
    return typeof p.sub === 'string' ? p.sub : null;
  } catch {
    return null;
  }
}
const send = (res, code, body) => res.writeHead(code, { ...cors, 'Content-Type': 'application/json' }).end(JSON.stringify(body));

http
  .createServer(async (req, res) => {
    if (req.method === 'OPTIONS') return void res.writeHead(204, cors).end();
    const path = (req.url || '').split('?')[0];
    if (path === '/health') return void res.writeHead(200, cors).end('ok');
    let body = '';
    for await (const chunk of req) body += chunk;
    let json = {};
    try {
      json = body ? JSON.parse(body) : {};
    } catch {
      return send(res, 400, { message: 'bad json' });
    }

    if (path === '/auth/v1/signup' && req.method === 'POST') {
      const uid = randomUUID();
      await pool.query('insert into auth.users (id, is_anonymous) values ($1, true)', [uid]);
      return send(res, 200, session(uid));
    }
    if (path === '/auth/v1/token' && req.method === 'POST') {
      const uid = refresh.get(json.refresh_token);
      if (!uid) return send(res, 400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
      refresh.delete(json.refresh_token);
      return send(res, 200, session(uid));
    }
    if (path === '/auth/v1/logout') return void res.writeHead(204, cors).end();
    if (path === '/auth/v1/user') {
      const uid = uidFrom(req);
      return uid ? send(res, 200, { id: uid, aud: 'authenticated', role: 'authenticated', is_anonymous: true }) : send(res, 401, { msg: 'no user' });
    }

    const m = path.match(/^\/rest\/v1\/rpc\/([^/]+)$/);
    if (req.method !== 'POST' || !m || !FN.test(m[1])) return send(res, 404, { message: 'not found' });
    const uid = uidFrom(req);
    const keys = Object.keys(json).filter((k) => FN.test(k));
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query(uid ? 'set local role authenticated' : 'set local role anon');
      await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
      const sql = `select public.${m[1]}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`;
      const r = await client.query(sql, keys.map((k) => {
        const ty = ARGT.get(m[1])?.[k] ?? '';
        return json[k] !== null && typeof json[k] === 'object' && (ty.startsWith('json') || !Array.isArray(json[k])) ? JSON.stringify(json[k]) : json[k];
      }));
      await client.query('commit');
      send(res, 200, r.rows[0]?.r ?? null);
    } catch (e) {
      await client.query('rollback').catch(() => {});
      send(res, 400, { code: e.code ?? 'P0001', message: e.message, details: null, hint: null });
    } finally {
      client.release();
    }
  })
  .listen(port, '127.0.0.1', () => console.log(`Test-Bridge auf http://127.0.0.1:${port} (DB ${dbName})`));
