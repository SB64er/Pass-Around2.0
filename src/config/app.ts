/** Zentrale App-Konfiguration. Werte hier ändern statt verstreut im Code. */
export const APP_NAME = 'Pass Around';
export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';

export const LIMITS = {
  minLocalPlayers: 2,
  maxLocalPlayers: 8,
  /** Muss mit der Prüfung in der Datenbank übereinstimmen (supabase/migrations). */
  maxNameLength: 16,
  maxAnswerLength: 120,
  maxCardLength: 160,
  lobbyCodeLength: 6,
  maxLobbyPlayers: 12,
  minOnlinePlayers: 2,
} as const;

export const ONLINE = {
  /** Intervall, in dem jeder Client ein Lebenszeichen sendet (ms). */
  heartbeatMs: 5000,
  /** Fallback-Abfrage, falls Realtime nicht verbunden ist (ms). */
  pollMs: 4000,
} as const;

/** Lokale Speicherschlüssel (versioniert, damit Migrationen möglich bleiben). */
export const STORAGE_KEYS = {
  settings: 'pa.settings.v1',
  cards: 'pa.cards.v1',
  localPlayers: 'pa.localPlayers.v1',
  localGame: 'pa.localGame.v1',
  onlineSession: 'pa.onlineSession.v1',
  onlineName: 'pa.onlineName.v1',
} as const;
