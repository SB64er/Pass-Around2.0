/** Übersetzt Fehlercodes des Servers in verständliche deutsche Meldungen. */
const MESSAGES: Record<string, string> = {
  NOT_CONFIGURED: 'Der Online-Modus ist noch nicht eingerichtet.',
  NETWORK: 'Keine Verbindung zum Server. Prüfe deine Internetverbindung.',
  INVALID_SESSION: 'Du bist nicht mehr in dieser Lobby. Tritt mit dem Code erneut bei.',
  LOBBY_NOT_FOUND: 'Diese Lobby gibt es nicht oder nicht mehr. Prüfe den Code.',
  INVALID_CODE: 'Der Lobby-Code besteht aus sechs Ziffern.',
  NAME_TAKEN: 'Dieser Name ist in der Lobby schon vergeben. Wähle einen anderen.',
  INVALID_NAME: 'Bitte gib einen Namen mit 1 bis 16 Zeichen ein.',
  INVALID_MODE: 'Unbekannter Spielmodus.',
  LOBBY_FULL: 'Die Lobby ist voll (maximal 12 Spieler).',
  NOT_HOST: 'Nur der Host kann das tun.',
  NOT_ENOUGH_PLAYERS: 'Es braucht mindestens zwei verbundene Spieler.',
  ALREADY_STARTED: 'Das Spiel läuft bereits.',
  NOT_STARTED: 'Das Spiel wurde noch nicht gestartet.',
  NO_CARDS: 'Aktiviere in den Einstellungen mindestens ein Kartenthema.',
  TOO_MANY_CARDS: 'Zu viele Karten für eine Lobby (maximal 1000).',
  INVALID_PHASE: 'Diese Aktion ist gerade nicht möglich.',
  ROUND_NOT_FINISHED: 'Die Runde ist noch nicht ausgewertet.',
  INVALID_ANSWER: 'Bitte gib eine Antwort mit 1 bis 120 Zeichen ein.',
  ALREADY_ANSWERED: 'Du hast bereits geantwortet.',
  INVALID_VOTE: 'Diese Antwort steht nicht zur Wahl.',
  OWN_ANSWER: 'Für die eigene Antwort kannst du nicht stimmen.',
  ALREADY_VOTED: 'Du hast bereits abgestimmt.',
  NOT_ENOUGH_ANSWERS: 'Es braucht mindestens zwei Antworten.',
  NOT_ENOUGH_VOTES: 'Es wurde noch keine Stimme abgegeben.',
  NO_CODE_AVAILABLE: 'Gerade ist kein freier Code verfügbar. Versuche es gleich nochmal.',
};

export class OnlineError extends Error {
  constructor(public code: string, message?: string) {
    super(message ?? MESSAGES[code] ?? 'Etwas ist schiefgelaufen. Bitte versuche es erneut.');
  }
  /** Sitzung ist endgültig ungültig (Lobby weg oder Spieler entfernt). */
  get isFatal(): boolean {
    return this.code === 'INVALID_SESSION' || this.code === 'LOBBY_NOT_FOUND';
  }
}

export function toOnlineError(e: unknown): OnlineError {
  if (e instanceof OnlineError) return e;
  const msg = String((e as { message?: string })?.message ?? e ?? '');
  const code = Object.keys(MESSAGES).find((k) => msg.includes(k));
  if (code) return new OnlineError(code);
  if (/fetch|network|Failed|Load failed|NetworkError|timeout/i.test(msg)) return new OnlineError('NETWORK');
  return new OnlineError('UNKNOWN');
}
