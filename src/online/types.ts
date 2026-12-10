import type { GameMode } from '../game/types';

export type LobbyStatus = 'waiting' | 'playing';
export type LobbyPhase = 'lobby' | 'card' | 'answering' | 'voting' | 'results';

export interface OnlinePlayer {
  id: string;
  name: string;
  seat: number;
  score: number;
  isHost: boolean;
  active: boolean;
  ready: boolean;
  answered: boolean;
  voted: boolean;
}

export interface OnlineCard {
  id: string;
  category: string;
  categoryName: string;
  color: string;
  text: string;
}

export interface OnlineAnswer {
  id: string;
  text: string;
  mine: boolean;
  /** erst nach der Auswertung vorhanden */
  author?: string;
  votes?: number;
}

export interface RoundWinner {
  answerId: string;
  playerId: string;
  name: string;
  text: string;
  votes: number;
}

/** Persönliche Sicht auf eine Lobby – so wie get_state() sie liefert. */
export interface LobbyState {
  lobby: {
    id: string;
    code: string;
    mode: GameMode;
    status: LobbyStatus;
    phase: LobbyPhase;
    round: number;
    hostId: string | null;
    version: number;
    deckSize: number;
  };
  me: { id: string; name: string; isHost: boolean; ready: boolean; answered: boolean };
  players: OnlinePlayer[];
  card: OnlineCard | null;
  answers: OnlineAnswer[];
  myVote: string | null;
  winners: RoundWinner[] | null;
  serverTime: string;
}

export interface OnlineSession {
  lobbyId: string;
  playerId: string;
  token: string;
  code: string;
}

export interface JoinResult extends OnlineSession {
  state: LobbyState;
}
