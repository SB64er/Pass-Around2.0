import type { RealtimeChannel } from '@supabase/supabase-js';
import { ONLINE, STORAGE_KEYS } from '../config/app';
import type { GameMode } from '../game/types';
import { readJSON, removeKey, writeJSON } from '../lib/storage';
import { createStore, useStore } from '../store/createStore';
import { api, serializeCards } from './api';
import { getSupabase } from './client';
import { OnlineError, toOnlineError } from './errors';
import type { JoinResult, LobbyState, OnlineSession } from './types';
import type { Card, Category } from '../game/types';

export type Connection = 'idle' | 'connecting' | 'live' | 'polling' | 'offline';

export interface OnlineData {
  session: OnlineSession | null;
  state: LobbyState | null;
  conn: Connection;
  /** Grund, warum die Sitzung beendet wurde (z. B. Lobby existiert nicht mehr). */
  ended: string | null;
}

export const onlineStore = createStore<OnlineData>({
  session: readJSON<OnlineSession | null>(STORAGE_KEYS.onlineSession, null),
  state: null,
  conn: 'idle',
  ended: null,
});
export const useOnline = () => useStore(onlineStore);

/** Zuletzt verwendeter Spielername (wird vorausgefüllt). */
export const onlineNameStore = createStore<string>(readJSON<string>(STORAGE_KEYS.onlineName, ''), (n) =>
  writeJSON(STORAGE_KEYS.onlineName, n),
);
export const useOnlineName = () => useStore(onlineNameStore);

/** Gewählter Modus beim Erstellen einer Lobby. */
export const draftModeStore = createStore<GameMode>('one');
export const useDraftMode = () => useStore(draftModeStore);

function setSession(session: OnlineSession | null) {
  if (session) writeJSON(STORAGE_KEYS.onlineSession, session);
  else removeKey(STORAGE_KEYS.onlineSession);
  onlineStore.set((d) => ({ ...d, session, state: session ? d.state : null }));
}

/** Übernimmt einen Serverzustand, sofern er nicht älter als der bekannte ist. */
export function applyState(state: LobbyState | null) {
  if (!state) return;
  onlineStore.set((d) => {
    if (!d.session || d.session.lobbyId !== state.lobby.id) return d;
    if (d.state && d.state.lobby.id === state.lobby.id && state.lobby.version < d.state.lobby.version) return d;
    return { ...d, state, ended: null };
  });
}

function endSession(reason: string) {
  stopSync();
  setSession(null);
  onlineStore.set((d) => ({ ...d, state: null, ended: reason, conn: 'idle' }));
}

function adopt(r: JoinResult) {
  setSession({ lobbyId: r.lobbyId, playerId: r.playerId, token: r.token, code: r.code });
  onlineStore.set((d) => ({ ...d, state: r.state, ended: null }));
}

// ---------------------------------------------------------------------------
// Synchronisierung: Realtime-Benachrichtigung + Heartbeat (Fallback/Reconnect)
// ---------------------------------------------------------------------------
let channel: RealtimeChannel | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;
let inflight = false;
let pending = false;
let failures = 0;
let channelLive = false;

async function refresh(kind: 'get' | 'heartbeat' = 'get'): Promise<void> {
  const s = onlineStore.get().session;
  if (!s) return;
  if (inflight) {
    pending = true;
    return;
  }
  inflight = true;
  try {
    const st = kind === 'heartbeat' ? await api.heartbeat(s) : await api.getState(s);
    failures = 0;
    applyState(st);
    if (onlineStore.get().conn === 'offline' || onlineStore.get().conn === 'connecting') {
      onlineStore.set((d) => ({ ...d, conn: channel && channelLive ? 'live' : 'polling' }));
    }
  } catch (e) {
    const err = toOnlineError(e);
    if (err.isFatal) {
      endSession(err.message);
    } else {
      failures++;
      if (failures >= 2) onlineStore.set((d) => ({ ...d, conn: 'offline' }));
    }
  } finally {
    inflight = false;
    if (pending) {
      pending = false;
      void refresh('get');
    }
  }
}

function schedule() {
  if (!running) return;
  const conn = onlineStore.get().conn;
  const ms = conn === 'live' ? ONLINE.heartbeatMs : conn === 'offline' ? ONLINE.pollMs : ONLINE.pollMs / 2;
  timer = setTimeout(async () => {
    await refresh('heartbeat');
    schedule();
  }, ms);
}

const onWake = () => {
  if (document.visibilityState === 'visible') void refresh('heartbeat');
};
const onOnline = () => void refresh('heartbeat');

/** Startet die Synchronisierung für die aktuelle Sitzung (idempotent). */
export function startSync(): void {
  const s = onlineStore.get().session;
  if (!s || running) return;
  running = true;
  failures = 0;
  onlineStore.set((d) => ({ ...d, conn: 'connecting' }));
  const lobbyId = s.lobbyId;
  getSupabase()
    .then((sb) => {
      if (!running || onlineStore.get().session?.lobbyId !== lobbyId) return;
      channel = sb
        .channel(`lobby-${lobbyId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'lobby_signals', filter: `lobby_id=eq.${lobbyId}` }, () => {
          void refresh('get');
        })
        .subscribe((status) => {
          channelLive = status === 'SUBSCRIBED';
          onlineStore.set((d) => ({ ...d, conn: channelLive ? 'live' : d.conn === 'offline' ? 'offline' : 'polling' }));
          if (channelLive) void refresh('get');
        });
    })
    .catch(() => {
      channel = null;
    });
  document.addEventListener('visibilitychange', onWake);
  window.addEventListener('online', onOnline);
  window.addEventListener('focus', onWake);
  void refresh('heartbeat');
  schedule();
}

export function stopSync(): void {
  running = false;
  channelLive = false;
  if (timer) clearTimeout(timer);
  timer = null;
  if (channel) {
    const ch = channel;
    void getSupabase()
      .then((sb) => sb.removeChannel(ch))
      .catch(() => {});
  }
  channel = null;
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', onWake);
    window.removeEventListener('online', onOnline);
    window.removeEventListener('focus', onWake);
  }
  onlineStore.set((d) => ({ ...d, conn: 'idle' }));
}

// ---------------------------------------------------------------------------
// Aktionen
// ---------------------------------------------------------------------------
function requireSession(): OnlineSession {
  const s = onlineStore.get().session;
  if (!s) throw new OnlineError('INVALID_SESSION');
  return s;
}

async function act(fn: (s: OnlineSession) => Promise<LobbyState>): Promise<void> {
  try {
    applyState(await fn(requireSession()));
  } catch (e) {
    const err = toOnlineError(e);
    if (err.isFatal) endSession(err.message);
    throw err;
  }
}

export const online = {
  async create(name: string, mode: GameMode, cards: Card[], categories: readonly Category[]) {
    if (cards.length === 0) throw new OnlineError('NO_CARDS');
    await leaveQuietly();
    adopt(await api.createLobby(name, mode, serializeCards(cards, categories)));
  },
  check: (code: string) => api.checkLobby(code),
  async join(code: string, name: string) {
    const current = onlineStore.get().session;
    if (current && current.code !== code) await leaveQuietly();
    else if (current && current.code === code) {
      // bereits in dieser Lobby – Sitzung weiterverwenden, wenn gültig
      try {
        applyState(await api.getState(current));
        return;
      } catch {
        setSession(null);
      }
    }
    adopt(await api.joinLobby(code, name));
  },
  async leave() {
    const s = onlineStore.get().session;
    stopSync();
    setSession(null);
    if (s) {
      try {
        await api.leave(s);
      } catch {
        /* Lobby bereits weg – egal */
      }
    }
  },
  start: () => act((s) => api.start(s)),
  next: (round: number) => act((s) => api.nextRound(s, round)),
  ready: (ready: boolean) => act((s) => api.setReady(s, ready)),
  answer: (text: string) => act((s) => api.answer(s, text)),
  vote: (answerId: string) => act((s) => api.vote(s, answerId)),
  force: () => act((s) => api.forceAdvance(s)),
  refresh: () => refresh('get'),
  clearEnded: () => onlineStore.set((d) => ({ ...d, ended: null })),
};

async function leaveQuietly() {
  if (onlineStore.get().session) await online.leave();
}
