import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Multiplayer im Browser mit mehreren getrennten Sitzungen (je ein Browser-Kontext = ein Gerät).
 * Läuft nur mit E2E_DATABASE_URL (lokales PostgreSQL + Test-Bridge, siehe playwright.config.ts).
 * Realtime und Sprachchat werden dabei nicht geprüft (Heartbeat-Synchronisierung).
 */
test.skip(!process.env.E2E_DATABASE_URL, 'Nur mit E2E_DATABASE_URL (Test-Datenbank)');
test.describe.configure({ mode: 'serial' });

const scr = (p: Page) => p.locator('.scr:not(.old)');
const uniq = () => Math.random().toString(36).slice(2, 6);

async function device(browser: Browser, name: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.fill('#lgName', name);
  await p.click('[data-a=login]');
  await expect(scr(p).getByText('Spielen', { exact: true })).toBeVisible();
  return p;
}

async function createLobby(host: Page, mode: 'one' | 'wild' | 'best'): Promise<string> {
  await scr(host).locator('[data-a=nav][data-v=online]').click();
  await scr(host).locator('[data-a=olNew]').click();
  await scr(host).locator(`[data-a=olMode][data-v=${mode}]`).click();
  await scr(host).locator('[data-a=olCreateGo]').click();
  const code = (await scr(host).locator('.lobbyhead .code').innerText()).trim();
  expect(code).toMatch(/^[A-Z0-9]{6}$/);
  return code;
}

async function join(p: Page, code: string) {
  await scr(p).locator('[data-a=nav][data-v=online]').click();
  await scr(p).locator('[data-a=olJoin]').click();
  await scr(p).locator('#jCode').fill(code);
  await scr(p).locator('[data-a=joinGo]').click();
  await expect(scr(p).getByText('Warte auf den Spielstart')).toBeVisible();
}

async function answer(p: Page, text: string, last = false) {
  await scr(p).locator('#pc .face').first().click();
  await scr(p).locator('#oAns').fill(text);
  await scr(p).locator('[data-a=oSubmit]').click();
  // nach der letzten Antwort wechselt die Lobby sofort in die nächste Phase
  if (!last) await expect(scr(p).getByText('Deine Antwort ist abgegeben')).toBeVisible();
  else await expect(scr(p).locator('#oAns')).toHaveCount(0);
}

test('Best Answer online: 3 Geräte, verdeckte Antworten, anonyme Abstimmung, Rangliste', async ({ browser }) => {
  const s = uniq();
  const host = await device(browser, 'Host' + s);
  const b = await device(browser, 'Ben' + s);
  const c = await device(browser, 'Cleo' + s);
  const code = await createLobby(host, 'best');
  await expect(scr(host).locator('[data-a=startG]')).toBeDisabled();
  await join(b, code);
  await join(c, code);
  await expect(scr(host).locator('[data-a=startG]')).toBeEnabled({ timeout: 15_000 });
  await scr(host).locator('[data-a=startG]').click();

  // alle sehen dieselbe Frage
  for (const p of [host, b, c]) await expect(scr(p).locator('#pc')).toBeVisible({ timeout: 15_000 });
  const q = await scr(host).locator('#pc .q').innerText();
  await expect(scr(b).locator('#pc .q')).toHaveText(q);

  await answer(host, 'Antwort vom Host');
  await answer(b, 'Antwort von Ben');
  // Antworten bleiben verborgen, solange nicht alle geantwortet haben
  await expect(scr(host).getByText('Antwort von Ben')).toHaveCount(0);
  await answer(c, 'Antwort von Cleo', true);

  // Abstimmung: eigene Antwort nicht wählbar
  for (const p of [host, b, c]) await expect(scr(p).locator('.ans.vote')).toHaveCount(3, { timeout: 15_000 });
  await expect(scr(host).locator('.ans.vote.mine')).toBeDisabled();
  await scr(host).locator('.ans.vote', { hasText: 'Antwort von Ben' }).click();
  await scr(host).locator('[data-a=oVote]').click();
  await scr(b).locator('.ans.vote', { hasText: 'Antwort von Cleo' }).click();
  await scr(b).locator('[data-a=oVote]').click();
  await scr(c).locator('.ans.vote', { hasText: 'Antwort von Ben' }).click();
  await scr(c).locator('[data-a=oVote]').click();

  // Rundenrangliste: Ben 2 Stimmen → Platz 1 (3 Punkte), Cleo 1 Stimme → Platz 2 (2 Punkte)
  for (const p of [host, b, c]) await expect(scr(p).getByText('Rundenrangliste')).toBeVisible({ timeout: 15_000 });
  await expect(scr(c).locator('.rk').first()).toContainText('Ben' + s);
  // Antwort eines Spielers per Tippen ansehen
  await scr(c).locator('button.rk', { hasText: 'Cleo' + s }).click();
  await expect(c.locator('#ov')).toContainText('Antwort von Cleo');
  await c.locator('#ov [data-a=closeSheet]').first().click();

  // Host beendet das Spiel → Endrangliste für alle
  await scr(host).locator('[data-a=endAll]').click();
  await host.locator('#ov .dlg button').last().click();
  for (const p of [host, b, c]) await expect(scr(p).getByText('Spielrangliste')).toBeVisible({ timeout: 15_000 });
  await expect(scr(b).locator('h1.win')).toContainText('Ben' + s);
});

test('One Card online: nur der Host deckt auf, alle sehen dieselbe Karte', async ({ browser }) => {
  const s = uniq();
  const host = await device(browser, 'Hanna' + s);
  const b = await device(browser, 'Bert' + s);
  const code = await createLobby(host, 'one');
  await join(b, code);
  await expect(scr(host).locator('[data-a=startG]')).toBeEnabled({ timeout: 15_000 });
  await scr(host).locator('[data-a=startG]').click();
  await expect(scr(b).locator('#pc')).toBeVisible({ timeout: 15_000 });
  await answer(host, 'Ja');
  await answer(b, 'Nein', true);
  for (const p of [host, b]) await expect(scr(p).getByText('Antworten', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(scr(b).locator('[data-a=nextRound]')).toHaveCount(0);
  const before = await scr(b).locator('.mini .qq').innerText();
  await scr(host).locator('[data-a=nextRound]').click();
  await expect(scr(b).locator('#pc .q')).not.toHaveText(before, { timeout: 15_000 });
  await expect(scr(b).locator('#pc .q')).toHaveText(await scr(host).locator('#pc .q').innerText());
});

test('Falscher Raumcode wird verständlich abgelehnt', async ({ browser }) => {
  const p = await device(browser, 'Gast' + uniq());
  await scr(p).locator('[data-a=nav][data-v=online]').click();
  await scr(p).locator('[data-a=olJoin]').click();
  await scr(p).locator('#jCode').fill('ZZZZZZ');
  await scr(p).locator('[data-a=joinGo]').click();
  await expect(scr(p).locator('#jErr')).not.toBeEmpty();
});
