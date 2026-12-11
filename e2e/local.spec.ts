import { expect, test, type Page } from '@playwright/test';

/**
 * Browser-Tests der lokalen Spielmodi. Ohne E2E_DATABASE_URL läuft die App ohne Server
 * (lokales Konto), sonst mit Konto über die Test-Bridge – lokale Spiele müssen in beiden Fällen gehen.
 */
const withServer = !!process.env.E2E_DATABASE_URL;
const scr = (p: Page) => p.locator('.scr:not(.old)');

async function login(p: Page, name = 'Simon' + Math.random().toString(36).slice(2, 7)) {
  await p.goto('/');
  await p.fill('#lgName', name);
  await p.click('[data-a=login]');
  await expect(scr(p).getByText('Spielen', { exact: true })).toBeVisible();
}

async function openMode(p: Page, mode: 'one' | 'wild' | 'best') {
  await scr(p).locator('[data-a=nav][data-v=modes]').click();
  await scr(p).locator(`[data-a=pickMode][data-v=${mode}]`).click();
}

async function addPlayers(p: Page, names: string[]) {
  for (const n of names) {
    await scr(p).locator('#newP').fill(n);
    await scr(p).locator('[data-a=addP]').click();
  }
}

test('Anmelden zeigt die Startseite', async ({ page }) => {
  await login(page);
  // ohne Server (GitHub-Pages-Version): kein Online-Bereich, keine Benachrichtigungen
  if (!withServer) {
    await expect(scr(page).locator('[data-a=nav][data-v=online]')).toHaveCount(0);
    await expect(scr(page).locator('[data-a=nav][data-v=notifs]')).toHaveCount(0);
  }
  else await expect(scr(page).getByText('Private Lobby')).toBeVisible();
});

test('Ungültiger Spielername wird abgelehnt', async ({ page }) => {
  await page.goto('/');
  await page.fill('#lgName', 'a');
  await page.click('[data-a=login]');
  await expect(page.locator('#lgErr')).toContainText('mindestens 2 Zeichen');
});

test('One Card: Karte antippen zieht neue Frage ohne Wiederholung', async ({ page }) => {
  await login(page);
  await openMode(page, 'one');
  const seen = new Set<string>();
  for (let i = 0; i < 8; i++) {
    const q = (await scr(page).locator('#pc .q').innerText()).trim();
    expect(seen.has(q)).toBe(false);
    seen.add(q);
    await scr(page).locator('#pc').click();
    await expect(scr(page).locator('#pc .q')).not.toHaveText(q);
  }
});

test('Wild Cards: mindestens 2 Spieler, feste Reihenfolge', async ({ page }) => {
  await login(page);
  await openMode(page, 'wild');
  await addPlayers(page, ['Anna']);
  await expect(scr(page).locator('[data-a=startSetup]')).toBeDisabled();
  await addPlayers(page, ['Ben']);
  await scr(page).locator('[data-a=startSetup]').click();
  await expect(scr(page).locator('.whose b')).toContainText('Anna ist dran');
  await scr(page).locator('#pc').click();
  await expect(scr(page).locator('.whose b')).toContainText('Ben ist dran');
  await scr(page).locator('#pc').click();
  await expect(scr(page).locator('.whose b')).toContainText('Anna ist dran');
  await expect(scr(page).locator('.whose small')).toContainText('Runde 2');
});

test('Best Answer: 3 Spieler, Abstimmung, Rundenrangliste und Endrangliste', async ({ page }) => {
  await login(page);
  await openMode(page, 'best');
  await addPlayers(page, ['Anna', 'Ben']);
  await expect(scr(page).locator('[data-a=startSetup]')).toBeDisabled();
  await addPlayers(page, ['Cleo']);
  await scr(page).locator('[data-a=startSetup]').click();
  await expect(scr(page).locator('.prog b')).toHaveText('3');
  // Anna 2 Stimmen, Ben 1 → Anna 3 Punkte, Ben 2 Punkte
  await scr(page).locator('.vbtn', { hasText: 'Anna' }).click();
  await scr(page).locator('.vbtn', { hasText: 'Anna' }).click();
  await scr(page).locator('.vbtn', { hasText: 'Ben' }).click();
  await expect(scr(page).getByText('Rundenrangliste')).toBeVisible();
  await scr(page).locator('[data-a=lEnd]').click();
  await expect(scr(page).getByText('Spielrangliste')).toBeVisible();
  await expect(scr(page).locator('h1.win')).toContainText('Anna');
  await scr(page).locator('[data-a=endLocal]').click();
  await expect(scr(page).getByText('Spielen', { exact: true })).toBeVisible();
});

test('Best Answer: Dreier-Gleichstand auf Platz 1 gibt keine Punkte', async ({ page }) => {
  await login(page);
  await openMode(page, 'best');
  await addPlayers(page, ['Anna', 'Ben', 'Cleo']);
  await scr(page).locator('[data-a=startSetup]').click();
  for (const n of ['Anna', 'Ben', 'Cleo']) await scr(page).locator('.vbtn', { hasText: n }).click();
  await expect(scr(page).getByText('keine Punkte')).toBeVisible();
});

test('Alle Decks deaktiviert: Hinweis statt Spiel', async ({ page }) => {
  await login(page);
  await scr(page).locator('[data-a=nav][data-v=settings]').click();
  await scr(page).locator('[data-a=nav][data-v=localDecks]').click();
  await scr(page).locator('[data-a=allDecks][data-v="0"]').click();
  await page.goBack();
  await page.goBack();
  await openMode(page, 'one');
  await expect(scr(page).locator('.empty')).toBeVisible();
});

test('Lokales Spiel überlebt ein Neuladen', async ({ page }) => {
  await login(page);
  await openMode(page, 'one');
  const q = await scr(page).locator('#pc .q').innerText();
  await page.reload();
  await expect(scr(page).locator('#pc .q')).toHaveText(q);
});

test('Offline: App startet aus dem Cache', async ({ page, context }) => {
  await login(page);
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 15_000 }).catch(() => {});
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 15_000 });
  await context.setOffline(true);
  await page.reload();
  await expect(scr(page).getByText('Spielen', { exact: true })).toBeVisible();
  await expect(scr(page).locator('.net')).toContainText('Offline');
  await openMode(page, 'one');
  await expect(scr(page).locator('#pc .q')).toBeVisible();
});

test('Eigenes Deck: erstellen, Karte hinzufügen, wird im Spiel verwendet', async ({ page }) => {
  await login(page);
  // nur das eigene Deck aktiv lassen
  await scr(page).locator('[data-a=nav][data-v=settings]').click();
  await scr(page).locator('[data-a=nav][data-v=localDecks]').click();
  await scr(page).locator('[data-a=allDecks][data-v="0"]').click();
  await page.goBack();
  await page.goBack();
  await scr(page).locator('[data-a=nav][data-v=cards]').click();
  await scr(page).locator('[data-a=cardSec][data-v=own]').click();
  await scr(page).locator('[data-a=newDeck]').first().click();
  await page.locator('#dkName').fill('Testdeck');
  await page.locator('#ov [data-a=createDeck]').click();
  await scr(page).locator('[data-a=newCard]').click();
  await page.locator('#cText').fill('Meine eigene Testfrage?');
  await page.locator('#ov [data-a=saveCard]').click();
  await expect(scr(page).locator('.cardrow')).toContainText('Meine eigene Testfrage?');
  // bleibt nach Neuladen erhalten
  await page.reload();
  await expect(scr(page).getByText('Spielen', { exact: true })).toBeVisible();
  await openMode(page, 'one');
  await expect(scr(page).locator('#pc .q')).toHaveText('Meine eigene Testfrage?');
});
