import { describe, expect, it } from 'vitest';
import { toOnlineError } from './errors';

describe('Online-Fehlermeldungen', () => {
  it('übersetzt Server-Codes', () => {
    expect(toOnlineError({ message: 'NAME_TAKEN' }).message).toMatch(/schon vergeben/);
    expect(toOnlineError({ message: 'LOBBY_NOT_FOUND' }).isFatal).toBe(true);
    expect(toOnlineError({ message: 'NOT_HOST' }).isFatal).toBe(false);
  });
  it('erkennt Netzwerkfehler', () => {
    expect(toOnlineError(new TypeError('Failed to fetch')).code).toBe('NETWORK');
  });
  it('liefert eine allgemeine Meldung für Unbekanntes', () => {
    expect(toOnlineError({ message: 'irgendwas' }).message).toMatch(/schiefgelaufen/);
  });
});
