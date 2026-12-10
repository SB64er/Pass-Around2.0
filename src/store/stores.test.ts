import { beforeEach, describe, expect, it, vi } from 'vitest';

// Stores lesen den Speicher beim Import → für jeden Test frisch importieren.
beforeEach(() => {
  vi.resetModules();
});

describe('Kartenverwaltung (Store)', () => {
  it('erstellt, bearbeitet und löscht Karten und speichert dauerhaft', async () => {
    const m = await import('./cards');
    expect(m.getAllCards()).toHaveLength(85);
    const c = m.createCard('  Neue   Frage? ', 'lamarundi');
    expect(c).toMatchObject({ text: 'Neue Frage?', category: 'lamarundi', custom: true });
    expect(m.getAllCards()).toHaveLength(86);

    m.updateCard('weed-hash-01', 'Fav Strain (neu)', 'smoke-culture');
    m.deleteCard('weed-hash-02');
    m.updateCard(c.id, 'Geändert', 'weed-hash');

    // Neu laden (wie App-Neustart)
    vi.resetModules();
    const m2 = await import('./cards');
    const all = m2.getAllCards();
    expect(all).toHaveLength(85);
    expect(all.find((x) => x.id === 'weed-hash-01')).toMatchObject({ text: 'Fav Strain (neu)', category: 'smoke-culture' });
    expect(all.find((x) => x.id === 'weed-hash-02')).toBeUndefined();
    expect(all.find((x) => x.id === c.id)).toMatchObject({ text: 'Geändert', category: 'weed-hash' });
  });

  it('verändert den Original-Kartenbestand nicht', async () => {
    const m = await import('./cards');
    const { ORIGINAL_CARDS } = await import('../data/originalCards');
    m.updateCard('weed-hash-01', 'X', 'weed-hash');
    m.deleteCard('weed-hash-03');
    expect(ORIGINAL_CARDS[0].text).toBe('Fav Strain');
    expect(ORIGINAL_CARDS).toHaveLength(85);
  });

  it('stellt den ursprünglichen Bestand wieder her', async () => {
    const m = await import('./cards');
    m.createCard('Eigene', 'lamarundi');
    m.deleteCard('lamarundi-01');
    m.resetCards();
    expect(m.getAllCards()).toHaveLength(85);
    expect(m.getAllCards().some((c) => c.custom)).toBe(false);
  });

  it('validiert Eingaben', async () => {
    const m = await import('./cards');
    expect(() => m.createCard('   ', 'lamarundi')).toThrow(m.CardValidationError);
    expect(() => m.createCard('x'.repeat(161), 'lamarundi')).toThrow(m.CardValidationError);
    expect(() => m.createCard('Frage', 'erfunden')).toThrow(m.CardValidationError);
  });

  it('ignoriert beschädigte Speicherdaten', async () => {
    localStorage.setItem('pa.cards.v1', '{kaputt');
    const m = await import('./cards');
    expect(m.getAllCards()).toHaveLength(85);
  });
});

describe('Einstellungen (Store)', () => {
  it('Standard: Dark Mode, alle Themen aktiv, Sound und Haptik an', async () => {
    const s = await import('./settings');
    expect(s.settingsStore.get()).toEqual(s.DEFAULT_SETTINGS);
  });

  it('speichert Themen, Erscheinungsbild und Feedback dauerhaft', async () => {
    const s = await import('./settings');
    s.setCategoryEnabled('lamarundi', false);
    s.updateSettings({ appearance: 'light', sound: false, haptic: false });
    expect(document.documentElement.dataset.theme).toBe('light');
    vi.resetModules();
    const s2 = await import('./settings');
    const v = s2.settingsStore.get();
    expect(v).toMatchObject({ appearance: 'light', sound: false, haptic: false });
    expect(s2.isCategoryEnabled(v, 'lamarundi')).toBe(false);
    expect(s2.isCategoryEnabled(v, 'weed-hash')).toBe(true);
  });

  it('aktive Karten berücksichtigen deaktivierte Themen', async () => {
    const s = await import('./settings');
    const c = await import('./cards');
    s.setAllCategories(false, c.CATEGORIES.map((x) => x.id));
    expect(c.activeCards(c.getAllCards(), s.settingsStore.get())).toHaveLength(0);
    s.setCategoryEnabled('lamarundi', true);
    const active = c.activeCards(c.getAllCards(), s.settingsStore.get());
    expect(active).toHaveLength(4);
    expect(active.every((x) => x.category === 'lamarundi')).toBe(true);
  });
});

describe('Lokales Spiel (Store)', () => {
  it('Best Answer: Punkte vergeben, nur einmal pro Runde, Punkte bleiben über Runden', async () => {
    const g = await import('./localGame');
    g.setup.rename(1, 'Lena');
    g.setup.rename(2, 'Noah');
    const ids = ['a', 'b', 'c'];
    expect(g.startLocalGame('best', ids)).toBe(true);
    g.selectWinner(2);
    expect(g.awardLocalWinner()?.name).toBe('Noah');
    expect(g.awardLocalWinner()).toBeNull(); // kein doppelter Punkt
    g.newLocalRound(ids);
    g.selectWinner(2);
    g.awardLocalWinner();
    const s = g.localGameStore.get()!;
    expect(s.round).toBe(2);
    expect(s.players.map((p) => p.score)).toEqual([0, 2]);
  });

  it('startet nicht ohne Karten', async () => {
    const g = await import('./localGame');
    expect(g.startLocalGame('one', [])).toBe(false);
    expect(g.localGameStore.get()).toBeNull();
  });

  it('übersteht einen Reload (sessionStorage)', async () => {
    const g = await import('./localGame');
    g.startLocalGame('wild', ['a', 'b']);
    g.nextLocalCard(['a', 'b']);
    vi.resetModules();
    const g2 = await import('./localGame');
    expect(g2.localGameStore.get()).toMatchObject({ mode: 'wild', deck: { drawn: 2 } });
  });
});
