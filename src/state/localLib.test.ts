import { describe, expect, it } from 'vitest';
import { localLibCall, type LocalOwnDeck } from './localLib';

const errCode = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return (e as { code: string }).code;
  }
  return 'NONE';
};

describe('eigene Decks ohne Server', () => {
  it('erstellen, Karten hinzufügen, bearbeiten, duplizieren, verschieben, löschen', () => {
    let own: LocalOwnDeck[] = [];
    const a = localLibCall(own, 'create_deck', { p_name: '  Meine   Fragen ' });
    own = a.own;
    expect(own[0].name).toBe('Meine Fragen');
    const b = localLibCall(own, 'create_deck', { p_name: 'Zweites' });
    own = b.own;
    own = localLibCall(own, 'add_card', { p_deck: a.id, p_text: 'Frage 1' }).own;
    own = localLibCall(own, 'add_card', { p_deck: a.id, p_text: 'Frage 2' }).own;
    const c1 = own[0].cards[0].id;
    own = localLibCall(own, 'update_card', { p_card: c1, p_text: 'Frage 1b' }).own;
    own = localLibCall(own, 'duplicate_card', { p_card: c1 }).own;
    expect(own[0].cards.map((c) => c.text)).toEqual(['Frage 1b', 'Frage 1b', 'Frage 2']);
    own = localLibCall(own, 'move_card', { p_card: own[0].cards[2].id, p_to: b.id }).own;
    expect(own[1].cards.map((c) => c.text)).toEqual(['Frage 2']);
    own = localLibCall(own, 'delete_card', { p_card: c1 }).own;
    expect(own[0].cards).toHaveLength(1);
    own = localLibCall(own, 'rename_deck', { p_deck: a.id, p_name: 'Neu' }).own;
    expect(own[0].name).toBe('Neu');
    own = localLibCall(own, 'delete_deck', { p_deck: a.id }).own;
    expect(own.map((d) => d.name)).toEqual(['Zweites']);
  });

  it('verändert die Eingabe nicht', () => {
    const own: LocalOwnDeck[] = [{ id: 'd', name: 'D', sdeck: false, color: '#fff', code: null, version: 1, cards: [] }];
    localLibCall(own, 'add_card', { p_deck: 'd', p_text: 'x' });
    expect(own[0].cards).toHaveLength(0);
  });

  it('prüft Eingaben wie der Server', () => {
    expect(errCode(() => localLibCall([], 'create_deck', { p_name: '   ' }))).toBe('DECK_NAME_EMPTY');
    expect(errCode(() => localLibCall([], 'create_deck', { p_name: 'x'.repeat(41) }))).toBe('INVALID_INPUT');
    expect(errCode(() => localLibCall([], 'create_deck', { p_name: 'Geheim.sdeck' }))).toBe('SDECK_NOT_ALLOWED');
    const own = localLibCall([], 'create_deck', { p_name: 'D' }).own;
    expect(errCode(() => localLibCall(own, 'add_card', { p_deck: own[0].id, p_text: '' }))).toBe('CARD_EMPTY');
    expect(errCode(() => localLibCall(own, 'add_card', { p_deck: own[0].id, p_text: 'x'.repeat(161) }))).toBe('INVALID_INPUT');
    expect(errCode(() => localLibCall(own, 'add_card', { p_deck: 'nope', p_text: 'x' }))).toBe('DECK_NOT_FOUND');
    expect(errCode(() => localLibCall(own, 'share_deck', {}))).toBe('NO_BACKEND');
  });
});
