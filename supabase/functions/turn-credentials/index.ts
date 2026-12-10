// Supabase Edge Function (Deno): kurzlebige TURN-Zugangsdaten für den Sprachchat.
// OPTIONAL – ohne diese Funktion nutzt die App nur STUN (reicht in den meisten Netzen).
//
// Geheimnisse NUR serverseitig setzen (nie im Repository / Frontend):
//   supabase secrets set CF_TURN_KEY_ID=… CF_TURN_API_TOKEN=…
// Bereitstellen:  supabase functions deploy turn-credentials
//
// Gibt nur Mitgliedern einer Lobby Zugangsdaten (Prüfung über die RPC get_lobby_state
// mit dem Token des Aufrufers – gleiche Rechte wie in der App).
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const keyId = Deno.env.get('CF_TURN_KEY_ID');
  const token = Deno.env.get('CF_TURN_API_TOKEN');
  if (!keyId || !token) return json({ iceServers: STUN });

  let lobby = '';
  try {
    lobby = String((await req.json())?.lobby ?? '');
  } catch {
    return json({ error: 'BAD_REQUEST' }, 400);
  }
  const auth = req.headers.get('Authorization') ?? '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data, error } = await sb.rpc('get_lobby_state', { p_lobby: lobby });
  if (error || !data || (data as { __error?: string }).__error) return json({ error: 'NOT_IN_LOBBY' }, 403);

  const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${keyId}/credentials/generate-ice-servers`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ttl: 4 * 3600 }),
  });
  if (!r.ok) return json({ iceServers: STUN });
  const body = await r.json();
  const ice = Array.isArray(body.iceServers) ? body.iceServers : body.iceServers ? [body.iceServers] : [];
  return json({ iceServers: [...STUN, ...ice] });
});
