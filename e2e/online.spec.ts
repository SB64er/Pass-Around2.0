import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

/**
 * Multiplayer mit mehreren unabhängigen Browser-Sitzungen (je eigener Speicher,
 * wie verschiedene Smartphones). Läuft nur mit E2E_DATABASE_URL (siehe playwright.config.ts).
 */
test.skip(!process.env.E2E_DATABASE_URL, 'E2E_DATABASE_URL nicht gesetzt – Multiplayer-Tests übersprungen');
test.setTimeout(120_000);

const contexts: BrowserContext[] = [];
async function player(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  contexts.push(ctx);
  return ctx.newPage();
}
test.afterEach(async () => {
  while (contexts.length) await contexts.pop()!.close();
});

async function createLobby(page: Page, name: string, mode: 'One Card' | 'Wild Cards' | 'Best Answer'): Promise<string> {
  await page.goto('/spielen/online');
  await page.getByRole('button', { name: /Lobby erstellen/ }).click();
  await page.getByPlaceholder('Wie heisst du?').fill(name);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: new RegExp(mode) }).click();
  await page.getByRole('button', { name: 'Lobby erstellen' }).click();
  await expect(page.getByRole('heading', { name: 'Lobby-Code' })).toBeVisible();
  const label = await page.getByRole('img', { name: /Lobby-Code/ }).getAttribute('aria-label');
  const code = label!.replace(/\D/g, '');
  expect(code).toMatch(/^\d{6}$/);
  await page.getByRole('button', { name: 'Zur Wartelobby' }).click();
  await expect(page.getByRole('heading', { name: 'Wartelobby' })).toBeVisible();
  return code;
}

async function typeCode(page: Page, code: string) {
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Ziffer löschen' }).click();
  for (const d of code) await page.locator('.keypad').getByRole('button', { name: d, exact: true }).click();
}

async function joinLobby(page: Page, code: string, name: string) {
  await page.goto('/spielen/online');
  await page.getByRole('button', { name: /Lobby beitreten/ }).click();
  await page.getByPlaceholder('Wie heisst du?').fill(name);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await typeCode(page, code);
  await page.getByRole('button', { name: 'Beitreten' }).click();
  await expect(page.getByRole('heading', { name: 'Wartelobby' })).toBeVisible();
}

const cardText = (page: Page) => page.locator('.card-q').innerText();

test('Lobby: Code, ungültige Codes, doppelte Namen, Echtzeit-Beitritt, One Card synchron', async ({ browser }) => {
  const host = await player(browser);
  const guest = await player(browser);
  const code = await createLobby(host, 'Alex', 'One Card');
  await expect(host.getByText('Warte auf Spieler')).toBeVisible();
  await expect(host.getByRole('button', { name: 'Spiel starten' })).toBeDisabled();

  // Ungültiger Code
  await guest.goto('/spielen/online/beitreten');
  await guest.getByPlaceholder('Wie heisst du?').fill('alex');
  await guest.getByRole('button', { name: 'Weiter' }).click();
  const wrong = code === '999999' ? '999998' : '999999';
  await typeCode(guest, wrong);
  await guest.getByRole('button', { name: 'Beitreten' }).click();
  await expect(guest.getByText('Diese Lobby gibt es nicht oder nicht mehr. Prüfe den Code.')).toBeVisible();

  // Doppelter Name
  await typeCode(guest, code);
  await guest.getByRole('button', { name: 'Beitreten' }).click();
  await expect(guest.getByText('Dieser Name ist in der Lobby schon vergeben.', { exact: false })).toBeVisible();
  await guest.getByRole('button', { name: 'Zurück' }).click();
  await guest.getByPlaceholder('Wie heisst du?').fill('Lena');
  await guest.getByRole('button', { name: 'Weiter' }).click();
  await typeCode(guest, code);
  await guest.getByRole('button', { name: 'Beitreten' }).click();
  await expect(guest.getByRole('heading', { name: 'Wartelobby' })).toBeVisible();
  await expect(guest.getByText('Warte, bis Alex das Spiel startet')).toBeVisible();
  await expect(guest.getByRole('button', { name: 'Spiel starten' })).toHaveCount(0);

  // Host sieht den Beitritt ohne Neuladen
  await expect(host.locator('.row-name', { hasText: 'Lena' })).toBeVisible();
  await expect(host.getByText('2 Spieler bereit')).toBeVisible();

  await host.getByRole('button', { name: 'Spiel starten' }).click();
  await expect(host.locator('.play-card')).toBeVisible();
  await expect(guest.locator('.play-card')).toBeVisible();
  await expect.poll(() => cardText(guest)).toBe(await cardText(host));
  await expect(guest.getByText('Alex deckt die nächste Karte auf')).toBeVisible();

  const first = await cardText(host);
  await host.getByRole('button', { name: 'Nächste Karte' }).click();
  await expect.poll(() => cardText(host)).not.toBe(first);
  const second = await cardText(host);
  await expect.poll(() => cardText(guest)).toBe(second);
  await expect(guest.getByText(/Runde 2/)).toBeVisible();

  // Gast verlässt → Host sieht es
  await guest.getByRole('button', { name: 'Spiel verlassen' }).click();
  await guest.getByRole('alertdialog').getByRole('button', { name: 'Verlassen' }).click();
  await expect(guest).toHaveURL(/\/$/);
  await expect(host.getByText('Lena hat die Lobby verlassen')).toBeVisible();
});

test('Wild Cards: individuelle Karten und synchroner Rundenstart', async ({ browser }) => {
  const [a, b, c] = [await player(browser), await player(browser), await player(browser)];
  const code = await createLobby(a, 'Anna', 'Wild Cards');
  await joinLobby(b, code, 'Ben');
  await joinLobby(c, code, 'Cleo');
  await expect(a.getByText('3 Spieler bereit')).toBeVisible();
  await a.getByRole('button', { name: 'Spiel starten' }).click();
  for (const p of [a, b, c]) await expect(p.getByText('Deine persönliche Frage')).toBeVisible();
  const texts = await Promise.all([a, b, c].map(cardText));
  expect(new Set(texts).size).toBe(3);

  await a.getByRole('button', { name: 'Bereit für die nächste Runde' }).click();
  await b.getByRole('button', { name: 'Bereit für die nächste Runde' }).click();
  await expect(c.getByText(/2\/3 bereit/)).toBeVisible();
  await expect(a.getByText('Runde 1', { exact: false })).toBeVisible();
  await c.getByRole('button', { name: 'Bereit für die nächste Runde' }).click();
  for (const p of [a, b, c]) await expect(p.locator('.card-foot')).toContainText('Runde 2');
  const next = await Promise.all([a, b, c].map(cardText));
  expect(new Set(next).size).toBe(3);
});

test('Best Answer: Antworten, anonyme Abstimmung, Punkte, Rangliste, nächste Runde', async ({ browser }) => {
  const [h, g1, g2] = [await player(browser), await player(browser), await player(browser)];
  const code = await createLobby(h, 'Host', 'Best Answer');
  await joinLobby(g1, code, 'Gina');
  await joinLobby(g2, code, 'Gabe');
  await expect(h.getByText('3 Spieler bereit')).toBeVisible();
  await h.getByRole('button', { name: 'Spiel starten' }).click();

  const answers: [Page, string][] = [
    [h, 'Antwort vom Host'],
    [g1, 'Antwort von Gina'],
    [g2, 'Antwort von Gabe'],
  ];
  for (const [p, t] of answers) {
    await expect(p.getByPlaceholder(/Schreib etwas/)).toBeVisible();
    await p.getByPlaceholder(/Schreib etwas/).fill(t);
    await p.getByRole('button', { name: 'Antwort senden' }).click();
  }
  for (const [p] of answers) await expect(p.getByRole('heading', { name: 'Beste Antwort wählen' })).toBeVisible();

  // Anonym: keine Namen bei den Antworten; eigene Antwort nicht wählbar
  await expect(h.getByRole('radio', { name: /Antwort vom Host/ })).toBeDisabled();
  await expect(h.locator('.vote').filter({ hasText: 'Gina' }).filter({ hasNotText: 'Antwort von Gina' })).toHaveCount(0);

  await h.getByRole('radio', { name: /Antwort von Gina/ }).click();
  await h.getByRole('button', { name: 'Stimme abgeben' }).click();
  await g1.getByRole('radio', { name: /Antwort vom Host/ }).click();
  await g1.getByRole('button', { name: 'Stimme abgeben' }).click();
  await g2.getByRole('radio', { name: /Antwort von Gina/ }).click();
  await g2.getByRole('button', { name: 'Stimme abgeben' }).click();

  for (const [p] of answers) {
    await expect(p.getByRole('heading', { name: 'Gemeinsame Rangliste' })).toBeVisible();
    await expect(p.locator('.win-banner')).toContainText('Antwort von Gina');
    await expect(p.locator('.win-banner')).toContainText('2 Stimmen');
    const first = p.getByRole('list', { name: 'Rangliste' }).getByRole('listitem').first();
    await expect(first).toContainText('Gina');
    await expect(first).toContainText('1 Pkt.');
  }
  await expect(g1.getByRole('button', { name: 'Nächste Runde' })).toHaveCount(0);
  await h.getByRole('button', { name: 'Nächste Runde' }).click();
  for (const [p] of answers) await expect(p.getByPlaceholder(/Schreib etwas/)).toBeVisible();
  await expect(h.getByText('Runde 2')).toBeVisible();
});

test('Hostwechsel, Wiederverbindung nach Reload und Einladungslink', async ({ browser }) => {
  const [h, g] = [await player(browser), await player(browser)];
  const code = await createLobby(h, 'Erster', 'One Card');

  // Einladungslink
  await g.goto(`/spielen/online/beitreten?code=${code}`);
  await g.getByPlaceholder('Wie heisst du?').fill('Zweiter');
  await g.getByRole('button', { name: 'Weiter' }).click();
  await expect(g.getByRole('textbox', { name: new RegExp(code) })).toBeVisible();
  await g.getByRole('button', { name: 'Beitreten' }).click();
  await expect(g.getByRole('heading', { name: 'Wartelobby' })).toBeVisible();

  // Wiederverbindung: Reload behält die Lobby (Token im Speicher)
  await g.reload();
  await expect(g.getByRole('heading', { name: 'Wartelobby' })).toBeVisible();
  await expect(g.getByTestId('lobby-code')).toHaveText(`${code.slice(0, 3)} ${code.slice(3)}`);

  // Host verlässt → Gast wird Host
  await h.getByRole('button', { name: 'Lobby verlassen' }).click();
  await h.getByRole('alertdialog').getByRole('button', { name: 'Verlassen' }).click();
  await expect(g.getByText('Du bist jetzt Host')).toBeVisible();
  await expect(g.getByRole('button', { name: 'Spiel starten' })).toBeVisible();
  await expect(g.locator('.row').filter({ hasText: 'Zweiter' }).getByText('Host')).toBeVisible();
});
