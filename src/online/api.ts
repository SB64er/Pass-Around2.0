import type { Card, Category, GameMode } from '../game/types';
import { getSupabase } from './client';
import { OnlineError, toOnlineError } from './errors';
import type { JoinResult, LobbyState, OnlineSession } from './types';

/** Ruft eine RPC-Funktion auf und wandelt Fehler in OnlineError um. */
async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  let res;
  try {
    res = await (await getSupabase()).rpc(fn, args);
  } catch (e) {
    throw toOnlineError(e);
  }
  if (res.error) throw toOnlineError(res.error);
  return res.data as T;
}

const auth = (s: OnlineSession) => ({ p_player: s.playerId, p_token: s.token });

/** Bereitet die aktiven Karten des Hosts für die Lobby vor. */
export function serializeCards(cards: Card[], categories: readonly Category[]) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  return cards.map((c) => ({
    id: c.id,
    category: c.category,
    categoryName: byId.get(c.category)?.name ?? '',
    color: byId.get(c.category)?.color ?? '#30D158',
    text: c.text,
  }));
}

export const api = {
  createLobby: (name: string, mode: GameMode, cards: ReturnType<typeof serializeCards>) =>
    call<JoinResult>('create_lobby', { p_name: name, p_mode: mode, p_cards: cards }),
  checkLobby: (code: string) =>
    call<{ mode: GameMode; status: string; players: number }>('check_lobby', { p_code: code }),
  joinLobby: (code: string, name: string) => call<JoinResult>('join_lobby', { p_code: code, p_name: name }),
  getState: (s: OnlineSession) => call<LobbyState>('get_state', auth(s)),
  heartbeat: (s: OnlineSession) => call<LobbyState>('heartbeat', auth(s)),
  leave: (s: OnlineSession) => call<null>('leave_lobby', auth(s)),
  start: (s: OnlineSession) => call<LobbyState>('start_game', auth(s)),
  nextRound: (s: OnlineSession, round: number) => call<LobbyState>('next_round', { ...auth(s), p_round: round }),
  setReady: (s: OnlineSession, ready: boolean) => call<LobbyState>('set_ready', { ...auth(s), p_ready: ready }),
  answer: (s: OnlineSession, text: string) => call<LobbyState>('submit_answer', { ...auth(s), p_text: text }),
  vote: (s: OnlineSession, answerId: string) => call<LobbyState>('submit_vote', { ...auth(s), p_answer: answerId }),
  forceAdvance: (s: OnlineSession) => call<LobbyState>('force_advance', auth(s)),
};

export { OnlineError };
