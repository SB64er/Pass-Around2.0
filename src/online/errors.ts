/** Fehlercodes des Servers → verständliche deutsche Meldungen. */
const TEXT: Record<string, string> = {
  ALREADY_ANSWERED: 'Du hast bereits geantwortet. Antworten können nicht geändert werden.',
  ALREADY_FRIENDS: 'Ihr seid bereits befreundet.',
  ALREADY_INSTALLED: 'Dieses Deck ist bereits installiert.',
  ALREADY_STARTED: 'Das Spiel läuft bereits.',
  ALREADY_VOTED: 'Deine Stimme ist bereits abgegeben und kann nicht geändert werden.',
  ANSWER_EMPTY: 'Bitte zuerst eine Antwort schreiben.',
  ANSWER_NOT_FOUND: 'Diese Antwort gibt es nicht mehr.',
  ANSWER_TOO_LONG: 'Die Antwort ist zu lang (höchstens 200 Zeichen).',
  CARD_EMPTY: 'Eine Fragekarte darf nicht leer sein.',
  CARD_NOT_FOUND: 'Diese Karte gibt es nicht mehr oder sie kann nicht bearbeitet werden.',
  CODE_EMPTY: 'Bitte einen Deck-Code eingeben.',
  DECK_CODE_INVALID: 'Ungültiger Deck-Code. Kein Deck gefunden.',
  DECK_NAME_EMPTY: 'Der Deck-Name darf nicht leer sein.',
  DECK_NOT_FOUND: 'Dieses Deck ist nicht mehr verfügbar.',
  DECK_ORIGINAL_DELETED: 'Das Originaldeck wurde vom Ersteller gelöscht – nur die feste Kopie ist noch vorhanden.',
  GAME_OVER: 'Dieses Spiel ist bereits beendet.',
  INVALID_AVATAR: 'Ungültiger Avatar.',
  INVALID_CODE: 'Ein Raumcode besteht aus 6 Zeichen.',
  INVALID_INPUT: 'Ungültige Eingabe.',
  INVALID_MODE: 'Unbekannter Spielmodus.',
  INVALID_NAME: 'Spielernamen: 2–20 Zeichen, nur Buchstaben, Zahlen, Leerzeichen und _ . -',
  INVITE_NOT_FOUND: 'Diese Einladung ist nicht mehr gültig.',
  IS_SDECK_CODE: 'Das ist ein SDeck-Code – bitte unter Karten › SDecks eingeben.',
  LIMIT_REACHED: 'Limit erreicht – bitte zuerst etwas löschen.',
  LOBBY_CLOSED: 'Die Lobby wurde geschlossen.',
  LOBBY_FULL: 'Diese Lobby ist voll (10/10 Spieler).',
  LOBBY_NAME_EMPTY: 'Bitte einen Lobby-Namen eingeben.',
  LOBBY_NOT_FOUND: 'Keine Lobby mit diesem Raumcode gefunden.',
  MOVE_NOT_ALLOWED: 'Karten können nur zwischen gleichartigen Decks verschoben werden.',
  NAME_TAKEN: 'Dieser Spielername ist bereits vergeben.',
  NOT_ACTIVE: 'Du spielst ab der nächsten Runde mit.',
  NOT_AUTHENTICATED: 'Du bist nicht angemeldet. Bitte App neu starten.',
  NOT_ENOUGH_CARDS: 'Zu wenige Karten für alle Spieler.',
  NOT_ENOUGH_PLAYERS: 'Zu wenige Spieler für diesen Modus.',
  NOT_FRIENDS: 'Ihr seid nicht befreundet.',
  NOT_HOST: 'Nur der Host kann das tun.',
  NOT_IN_LOBBY: 'Du bist nicht (mehr) in dieser Lobby.',
  NOT_PLAYING: 'Das Spiel läuft nicht.',
  NO_CARDS: 'Die gewählten Decks enthalten keine aktivierten Karten.',
  NO_DECKS: 'Wähle mindestens ein Deck.',
  NO_PROFILE: 'Profil nicht gefunden. Bitte neu anmelden.',
  OWN_ANSWER: 'Für die eigene Antwort kannst du nicht stimmen.',
  OWN_DECK: 'Das ist dein eigenes Deck – es ist bereits in deiner Sammlung.',
  OWN_SDECK: 'Das ist dein eigenes SDeck.',
  PLAYER_NAME_EMPTY: 'Bitte einen Spielernamen eingeben.',
  PLAYER_NOT_FOUND: 'Dieser Spieler ist nicht mehr in der Lobby.',
  RATE_LIMITED: 'Zu viele Versuche. Bitte warte einen Moment.',
  REQUEST_NOT_FOUND: 'Diese Anfrage ist nicht mehr offen.',
  REQUEST_PENDING: 'Es gibt bereits eine offene Anfrage.',
  SDECK_ALREADY_INSTALLED: 'Dieses SDeck ist bereits installiert. Der Code bleibt gültig.',
  SDECK_ALWAYS_LIVE: 'SDecks sind immer live synchronisiert.',
  SDECK_CODE_INVALID: 'Ungültiger SDeck-Code.',
  SDECK_CODE_REVOKED: 'Dieser Code ist nicht mehr gültig.',
  SDECK_CODE_USED: 'Dieser Code wurde bereits verwendet und ist nicht mehr gültig.',
  SDECK_NAME_EMPTY: 'Bitte einen Namen vor .sdeck eingeben.',
  SDECK_NOT_ALLOWED: 'Nur autorisierte Ersteller können SDecks erstellen. Wähle einen anderen Namen.',
  SHARE_NOT_ALLOWED: 'SDecks können nicht geteilt werden.',
  USER_NOT_FOUND: 'Spieler nicht gefunden.',
  WRONG_PHASE: 'Das ist gerade nicht möglich – das Spiel ist schon weiter.',
  SESSION_EXPIRED: 'Die Anmeldung dieses Kontos ist auf diesem Gerät abgelaufen.',
  OFFLINE: 'Keine Internetverbindung. Bitte später erneut versuchen.',
  NO_BACKEND: 'Online-Funktionen sind nicht eingerichtet (Server nicht konfiguriert).',
  NETWORK: 'Der Server ist gerade nicht erreichbar. Bitte erneut versuchen.',
};

export class AppError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export function errorCode(e: unknown): string {
  if (e instanceof AppError) return e.code;
  const m = (e as { message?: string })?.message ?? '';
  if (TEXT[m]) return m;
  if (/fetch|network|Failed to fetch|Load failed/i.test(m)) return 'NETWORK';
  return 'UNKNOWN';
}

export function errorText(e: unknown): string {
  const c = errorCode(e);
  return TEXT[c] ?? 'Etwas ist schiefgelaufen. Bitte erneut versuchen.';
}
