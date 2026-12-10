/** Zentrale Konstanten. Limits müssen mit den SQL-Migrationen übereinstimmen. */
export const VERSION: string = __APP_VERSION__;

export const LIMITS = {
  playerName: 20, // _valid_player_name: 2–20 Zeichen
  lobbyName: 30,
  deckName: 40,
  card: 160,
  answer: 200,
  lobbyMax: 10,
  sdeckCodesPerBatch: 20,
} as const;

export const MIN_PLAYERS = { one: 2, wild: 2, best: 3 } as const;
/** Lokales Spiel: Mindestspieler pro Modus (One Card: beliebig viele, kein Setup). */
export const LOCAL_MIN = { wild: 2, best: 3 } as const;

export const MODE_NAMES = { one: 'One Card', wild: 'Wild Cards', best: 'Best Answer' } as const;
export const ONLINE_NAMES = { one: 'One Card Online', wild: 'Wild Cards Online', best: 'Best Answer Online' } as const;

/** Intervalle (ms) */
export const TIMING = {
  lobbyHeartbeat: 4000,
  lobbyHeartbeatNoRealtime: 2500,
  appPing: 30000,
  disconnectGrace: 60, // Sekunden bis zum Entfernen (Anzeige)
} as const;

/** Speicherschlüssel (localStorage/sessionStorage). */
export const KEYS = {
  accounts: 'pa2.accounts', // auf diesem Gerät bekannte Konten (für Konto-Wechsel)
  current: 'pa2.current',
  settings: (uid: string) => `pa2.settings.${uid}`,
  library: (uid: string) => `pa2.library.${uid}`,
  prefs: (uid: string) => `pa2.prefs.${uid}`,
  profile: (uid: string) => `pa2.profile.${uid}`,
  pendingRounds: (uid: string) => `pa2.rounds.${uid}`,
  localGame: 'pa2.localGame',
  setup: 'pa2.setup',
} as const;

export const NCAT = {
  freq: 'Neue Freundschaftsanfragen',
  facc: 'Angenommene Freundschaftsanfragen',
  inv: 'Einladungen zu Online-Spielen',
  sync: 'Aktualisierungen live synchronisierter Decks',
  upd: 'Informationen zu App-Updates',
} as const;
export type NotifCat = keyof typeof NCAT;
