/**
 * Online-Lobby: Der Server ist die einzige Autorität (Spielphase, Karten, Antworten, Stimmen,
 * Punkte). Der Client zeigt nur die persönliche Sicht an, die der Server liefert.
 *
 * Synchronisation: Supabase Realtime (Tabelle lobby_signals, nur Versionszähler) löst ein
 * Neuladen des Zustands aus; zusätzlich sendet der Client alle 4 s ein Lebenszeichen
 * (lobby_heartbeat), das gleichzeitig den aktuellen Zustand liefert (Fallback ohne Realtime).
 */
import { rpc, sb, isOnline } from './client';
import { AppError, errorCode } from './errors';
import { TIMING, ONLINE_NAMES, type NotifCat } from '../config';
import { ls, me } from '../state/app';
import * as voice from './voice';

export type Mode = 'one' | 'wild' | 'best';
export type Phase = 'lobby' | 'question' | 'vote' | 'overview' | 'rank' | 'blocked' | 'final' | 'ended';
export interface LPlayer { id: string; name: string; avatar: number; seat: number; score: number; state: 'active' | 'pending'; isHost: boolean; conn: 'on' | 'dc'; dcLeft: number; answered: boolean; voted: boolean }
export interface LState {
  lobby: { id: string; code: string; name: string; mode: Mode; status: 'waiting' | 'playing' | 'closed'; phase: Phase; round: number; roundsDone: number; hostId: string; version: number; blocked: string | null; closedReason: string | null; minPlayers: number; maxPlayers: number; deckSize: number };
  me: { id: string; state: 'active' | 'pending' | 'requesting' | 'gone' | 'declined' | null; goneReason: 'left' | 'kicked' | 'timeout' | null; isHost: boolean; answer: string | null; vote: string | null; score: number };
  players: LPlayer[];
  scores: { id: string; name: string; avatar: number; pts: number; present: boolean }[];
  card: { deck: string; color: string; text: string } | null;
  answers: { id?: string; text: string; mine?: boolean; userId?: string; name?: string; avatar?: number; present?: boolean; question?: string }[];
  results: { userId: string; name: string; avatar: number; votes: number; place: number; points: number; present: boolean; answer: string | null }[] | null;
  voided: boolean;
  progress: { done: number; total: number } | null;
  requests: { userId: string; name: string; avatar: number; returning: boolean; score: number }[];
}

interface Session {
  lobbyId: string;
  st: LState | null;
  /** lokaler Entwurf der Antwort (nur auf diesem Gerät) */
  draft: string;
  flipped: boolean;
  flipRound: number;
  sel: string | null;
  lastOk: number;
  /** eigene Verbindung unterbrochen seit (ms) */
  dcSince: number;
  invited: Set<string>;
  seenReq: Set<string>;
}
export let G: Session | null = null;

const listeners = new Set<(ev: string) => void>();
export const onLobby = (fn: (ev: string) => void): void => void listeners.add(fn);
const emit = (ev: string): void => listeners.forEach((f) => f(ev));

const KEY = 'pa2.lobby';
let hbTimer: ReturnType<typeof setInterval> | undefined;
let channel: { unsubscribe: () => unknown } | null = null;
let realtimeOk = false;
let inflight = false;

export const lobbyBadge = (): string => (G?.st && G.st.lobby.status !== 'closed' ? `Zurück zu «${G.st.lobby.name}» · ${ONLINE_NAMES[G.st.lobby.mode]}` : '');

function apply(st: LState): void {
  if (!G) return;
  const prev = G.st;
  if (prev && st.lobby.id === prev.lobby.id && st.lobby.version < prev.lobby.version) return; // veraltete Antwort
  G.st = st;
  G.lastOk = Date.now();
  if (G.dcSince) {
    G.dcSince = 0;
    emit('reconnected');
  }
  if (prev && prev.lobby.round !== st.lobby.round) {
    G.draft = '';
    G.flipped = false;
    G.sel = null;
  }
  if (prev && prev.lobby.phase !== st.lobby.phase) G.sel = null;
  ls.set(KEY, { lobbyId: st.lobby.id, user: me?.id });
  voice.sync(st.lobby.id, st.players.map((p) => ({ id: p.id, name: p.name })), st.me.id, st.lobby.status !== 'closed' && (st.me.state === 'active' || st.me.state === 'pending'));
  emit('state');
}

async function fetchState(heartbeat = false): Promise<void> {
  if (!G || inflight) return;
  inflight = true;
  const id = G.lobbyId;
  try {
    const st = await rpc<LState>(heartbeat ? 'lobby_heartbeat' : 'get_lobby_state', { p_lobby: id });
    if (G && G.lobbyId === id) apply(st);
  } catch (e) {
    const c = errorCode(e);
    if (!G || G.lobbyId !== id) return;
    if (c === 'NOT_IN_LOBBY' || c === 'LOBBY_NOT_FOUND') {
      stop();
      G.st = G.st ? { ...G.st, lobby: { ...G.st.lobby, status: 'closed', closedReason: G.st.lobby.closedReason ?? 'gone' } } : null;
      ls.del(KEY);
      emit('closed');
    } else if (c === 'NETWORK' || c === 'OFFLINE' || c === 'UNKNOWN') {
      if (!G.dcSince) G.dcSince = G.lastOk || Date.now();
      emit('dc');
    }
  } finally {
    inflight = false;
  }
}

function start(): void {
  stop();
  if (!G) return;
  const id = G.lobbyId;
  hbTimer = setInterval(() => void fetchState(true), realtimeOk ? TIMING.lobbyHeartbeat : TIMING.lobbyHeartbeatNoRealtime);
  void sb().then((c) => {
    if (!G || G.lobbyId !== id) return;
    const ch = c
      .channel('lobby-' + id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lobby_signals', filter: `lobby_id=eq.${id}` }, () => void fetchState())
      .subscribe((status) => {
        const ok = status === 'SUBSCRIBED';
        if (ok !== realtimeOk) {
          realtimeOk = ok;
          clearInterval(hbTimer);
          hbTimer = setInterval(() => void fetchState(true), realtimeOk ? TIMING.lobbyHeartbeat : TIMING.lobbyHeartbeatNoRealtime);
        }
      });
    channel = ch;
  }).catch(() => {});
}
function stop(): void {
  clearInterval(hbTimer);
  if (channel) {
    void channel.unsubscribe();
    channel = null;
  }
  realtimeOk = false;
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && G) void fetchState(true);
});
window.addEventListener('online', () => {
  if (G) void fetchState(true);
});

function enter(st: LState): void {
  G = { lobbyId: st.lobby.id, st: null, draft: '', flipped: false, flipRound: 0, sel: null, lastOk: Date.now(), dcSince: 0, invited: new Set(), seenReq: new Set() };
  apply(st);
  start();
}

/** Beim App-Start: laufende Lobby wiederaufnehmen. */
export async function resumeLobby(): Promise<boolean> {
  if (!me || !isOnline()) return false;
  try {
    const r = await rpc<{ lobbyId: string } | null>('my_lobby');
    if (!r) {
      ls.del(KEY);
      return false;
    }
    const st = await rpc<LState>('get_lobby_state', { p_lobby: r.lobbyId });
    enter(st);
    return true;
  } catch {
    return false;
  }
}

export async function createLobby(name: string, hostName: string, mode: Mode, decks: string[]): Promise<void> {
  const st = await rpc<LState>('create_lobby', { p_name: name, p_host_name: hostName, p_mode: mode, p_decks: decks });
  enter(st);
}
export async function joinLobby(code: string, name: string): Promise<void> {
  const st = await rpc<LState>('join_lobby', { p_code: code, p_name: name });
  enter(st);
}
export const checkLobby = (code: string) => rpc<{ name: string; mode: Mode; status: string; players: number }>('check_lobby', { p_code: code });

async function act(fn: string, args: Record<string, unknown> = {}): Promise<void> {
  if (!G) throw new AppError('NOT_IN_LOBBY');
  const st = await rpc<LState | null>(fn, { p_lobby: G.lobbyId, ...args });
  if (st && G) apply(st);
  else void fetchState();
}
export const startGame = () => act('start_game');
export const nextRound = () => act('next_round', { p_round: G?.st?.lobby.round ?? null });
export const submitAnswer = (text: string) => act('submit_answer', { p_text: text });
export const submitVote = (answer: string) => act('submit_vote', { p_answer: answer });
export const respondJoin = (user: string, accept: boolean) => act('respond_join', { p_user: user, p_accept: accept });
export const kick = (user: string) => act('kick_player', { p_user: user });
export const transferHost = (user: string) => act('transfer_host', { p_user: user });
export const endGame = () => act('end_game');
export async function inviteFriend(user: string): Promise<void> {
  if (!G) throw new AppError('NOT_IN_LOBBY');
  await rpc('invite_friend', { p_lobby: G.lobbyId, p_user: user });
  G.invited.add(user);
}
export async function dissolve(): Promise<void> {
  if (!G) return;
  await rpc('dissolve_lobby', { p_lobby: G.lobbyId });
  closeLocal();
}
/** Erneut beitreten (nach Zeitüberschreitung oder als zurückkehrender Spieler). */
export async function rejoin(): Promise<void> {
  if (!G?.st) return;
  const meP = G.st.players.find((p) => p.id === G!.st!.me.id);
  const st = await rpc<LState>('join_lobby', { p_code: G.st.lobby.code, p_name: meP?.name ?? me?.name ?? '' });
  apply(st);
  start();
}
export async function leaveCurrentLobby(): Promise<void> {
  if (!G) return;
  const id = G.lobbyId;
  closeLocal();
  if (isOnline()) await rpc('leave_lobby', { p_lobby: id });
}
/** Lokalen Zustand verwerfen (Lobby geschlossen/verlassen). */
export function closeLocal(): void {
  stop();
  voice.leave();
  G = null;
  ls.del(KEY);
  emit('left');
}
/** Sofort erneut versuchen (eigene Verbindung). */
export const retryNow = (): Promise<void> => fetchState(true);

/** Hilfen für die Ansicht */
export const meIsHost = (): boolean => !!G?.st && G.st.lobby.hostId === G.st.me.id && (G.st.me.state === 'active' || G.st.me.state === 'pending');
export const pname = (id: string): string =>
  G?.st?.players.find((p) => p.id === id)?.name ?? G?.st?.scores.find((s) => s.id === id)?.name ?? G?.st?.results?.find((r) => r.userId === id)?.name ?? '?';
export const avatarOf = (id: string): number =>
  G?.st?.players.find((p) => p.id === id)?.avatar ?? G?.st?.scores.find((s) => s.id === id)?.avatar ?? 0;
export type { NotifCat };
