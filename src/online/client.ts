/**
 * Verbindung zu Supabase (lazy geladen). Anmeldung: anonyme Supabase-Sitzung, an das Gerät
 * gebunden (Entscheid Simon, 10.12.2026). Alle Datenänderungen laufen über RPC-Funktionen;
 * der Client hat keinen direkten Tabellenzugriff (ausser Signal-Tabellen für Realtime).
 */
import type { SupabaseClient, Session } from '@supabase/supabase-js';
import { AppError } from './errors';

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const backendConfigured = (): boolean => !!(URL && KEY);

let client: SupabaseClient | null = null;
let loading: Promise<SupabaseClient> | null = null;

export function sb(): Promise<SupabaseClient> {
  if (!backendConfigured()) return Promise.reject(new AppError('NO_BACKEND'));
  if (client) return Promise.resolve(client);
  loading ??= import('@supabase/supabase-js').then(({ createClient }) => {
    client = createClient(URL as string, KEY as string, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'pa2.auth', detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 20 } },
    });
    return client;
  });
  return loading;
}

export const isOnline = (): boolean => navigator.onLine !== false;

/** Ruft eine RPC-Funktion auf. Wirft AppError mit Servercode. */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!isOnline()) throw new AppError('OFFLINE');
  const c = await sb();
  const { data, error } = await c.rpc(fn, args);
  if (error) {
    const code = /^[A-Z_]+$/.test(error.message) ? error.message : /fetch|network/i.test(error.message) ? 'NETWORK' : 'UNKNOWN';
    if (code === 'UNKNOWN') console.warn(fn, error);
    throw new AppError(code);
  }
  // "weiche" Fehler (Rate-Limit bleibt gezählt), siehe public._soft_err
  if (data && typeof data === 'object' && !Array.isArray(data) && '__error' in (data as object)) {
    throw new AppError(String((data as { __error: string }).__error));
  }
  return data as T;
}

export async function getSession(): Promise<Session | null> {
  const c = await sb();
  const { data } = await c.auth.getSession();
  return data.session;
}

export async function signInAnon(): Promise<Session> {
  if (!isOnline()) throw new AppError('OFFLINE');
  const c = await sb();
  const { data, error } = await c.auth.signInAnonymously();
  if (error || !data.session) throw new AppError(error?.message?.match(/rate/i) ? 'RATE_LIMITED' : 'NETWORK');
  return data.session;
}

/** Stellt eine gespeicherte Sitzung eines anderen Kontos auf diesem Gerät wieder her. */
export async function restoreSession(refreshToken: string): Promise<Session> {
  if (!isOnline()) throw new AppError('OFFLINE');
  const c = await sb();
  const { data, error } = await c.auth.refreshSession({ refresh_token: refreshToken });
  if (error || !data.session) throw new AppError('SESSION_EXPIRED');
  return data.session;
}

/** Meldet lokal ab, ohne die Sitzung serverseitig zu widerrufen (Konto bleibt wiederherstellbar). */
export async function signOutLocal(): Promise<void> {
  const c = await sb();
  await c.auth.signOut({ scope: 'local' });
}
