import type { SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

/** true, wenn die Umgebungsvariablen für Supabase gesetzt sind. */
export const isOnlineConfigured = Boolean(url && key);

let client: Promise<SupabaseClient> | null = null;

/**
 * Supabase-Client – wird erst beim ersten Online-Aufruf geladen (eigener Chunk),
 * damit die lokalen Modi schnell starten.
 */
export function getSupabase(): Promise<SupabaseClient> {
  if (!isOnlineConfigured) return Promise.reject(new Error('NOT_CONFIGURED'));
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url!, key!, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 10 } },
    }),
  );
  return client;
}
