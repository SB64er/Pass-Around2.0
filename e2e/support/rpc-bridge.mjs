#!/usr/bin/env node
/**
 * NUR FÜR TESTS: minimaler Ersatz für die Supabase-REST-API (PostgREST) auf Basis
 * eines lokalen PostgreSQL. Beantwortet POST /rest/v1/rpc/<funktion> genau wie
 * Supabase – die Funktionen laufen als Rolle `anon`, also mit denselben Rechten.
 *
 * Realtime (WebSockets) wird hier NICHT nachgebildet: Die App fällt dann automatisch
 * auf die Heartbeat-Synchronisierung zurück. Realtime selbst muss gegen ein echtes
 * Supabase-Projekt getestet werden.
 *
 *   DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres node e2e/support/rpc-bridge.mjs
 */
import http from 'node:http';
import pg from 'pg';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const adminUrl = process.env.DATABASE_URL;
const port = Number(process.env.BRIDGE_PORT || 54321);
if (!adminUrl) throw new Error('DATABASE_URL fehlt');

// Eigene, frische Testdatenbank pro Start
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
for (const f of readdirSync(resolve(root, 'supabase/migrations')).sort()) {
  await setup.query(readFileSync(resolve(root, 'supabase/migrations', f), 'utf8'));
}
await setup.end();

const pool = new pg.Pool({ connectionString: url.toString(), max: 8 });
const FN = /^[a-z_][a-z0-9_]*$/;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

http
  .createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors).end();
      return;
    }
    if (req.url === '/health') {
      res.writeHead(200, cors).end('ok');
      return;
    }
    const m = req.url?.match(/^\/rest\/v1\/rpc\/([^/?]+)/);
    if (req.method !== 'POST' || !m || !FN.test(m[1])) {
      res.writeHead(404, { ...cors, 'Content-Type': 'application/json' }).end('{"message":"not found"}');
      return;
    }
    let body = '';
    for await (const chunk of req) body += chunk;
    const args = body ? JSON.parse(body) : {};
    const keys = Object.keys(args).filter((k) => FN.test(k));
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('set local role anon');
      const sql = `select public.${m[1]}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`;
      const r = await client.query(
        sql,
        keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k])),
      );
      await client.query('commit');
      const value = r.rows[0]?.r ?? null;
      res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }).end(JSON.stringify(value));
    } catch (e) {
      await client.query('rollback').catch(() => {});
      res
        .writeHead(400, { ...cors, 'Content-Type': 'application/json' })
        .end(JSON.stringify({ code: e.code ?? 'P0001', message: e.message, details: null, hint: null }));
    } finally {
      client.release();
    }
  })
  .listen(port, '127.0.0.1', () => console.log(`RPC-Bridge auf http://127.0.0.1:${port} (DB ${dbName})`));
