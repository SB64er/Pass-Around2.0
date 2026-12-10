import { expect, test, type Page } from '@playwright/test';

const cardId = (page: Page) => page.locator('.play-card').getAttribute('data-card-id');

async function tapCard(page: Page) {
  const before = await cardId(page);
  await page.locator('.play-card').click();
  await expect.poll(() => cardId(page)).not.toBe(before);
  await page.waitForTimeout(80);
  return cardId(page);
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('Navigation', () => {
  test('Startseite und alle Hauptbereiche sind erreichbar', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Pass Around' })).toBeVisible();
    await noHorizontalScroll(page);

    await page.getByRole('button', { name: 'Spielen' }).click();
    await expect(page).toHaveURL(/\/spielen$/);
    await page.getByRole('button', { name: /^Lokal/ }).click();
    await expect(page).toHaveURL(/\/spielen\/lokal$/);
    await expect(page.getByRole('button', { name: /One Card/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Wild Cards/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Best Answer/ })).toBeVisible();

    // Browser-Zurück
    await page.goBack();
    await expect(page).toHaveURL(/\/spielen$/);
    await page.getByRole('button', { name: /^Online/ }).click();
    await expect(page).toHaveURL(/\/spielen\/online$/);
    // Dock-Zurück führt zurück (kein doppelter Zurück-Button)
    await expect(page.getByRole('button', { name: 'Zurück' })).toHaveCount(1);
    await page.getByRole('button', { name: 'Zurück' }).click();
    await expect(page).toHaveURL(/\/spielen$/);
    await page.getByRole('button', { name: 'Zurück' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.getByRole('button', { name: 'Kartenverwaltung' }).click();
    await expect(page.getByRole('heading', { name: 'Karten' })).toBeVisible();
    await page.getByRole('button', { name: 'Zurück' }).click();
    await page.getByRole('button', { name: 'Einstellungen' }).click();
    await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
    for (const [link, title] of [
      ['Spielanleitung', 'Spielanleitung'],
      ['Über Pass Around', 'Über Pass Around'],
      ['Alters- & Verantwortungshinweise', 'Alters- & Verantwortungshinweise'],
    ]) {
      await page.getByRole('button', { name: link }).click();
      await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
      await page.getByRole('button', { name: 'Zurück' }).click();
      await expect(page).toHaveURL(/\/einstellungen$/);
    }
  });

  test('Reload auf Unterseiten funktioniert (SPA-Fallback)', async ({ page }) => {
    for (const path of ['/spielen/lokal', '/karten', '/einstellungen/anleitung', '/spielen/online']) {
      await page.goto(path);
      await expect(page.locator('h1')).toBeVisible();
      await page.reload();
      await expect(page.locator('h1')).toBeVisible();
    }
    await page.goto('/gibt-es-nicht');
    await expect(page).toHaveURL(/\/$/);
  });

  test('Keine horizontalen Scrollbalken auf kleinen Bildschirmen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const path of ['/', '/spielen', '/spielen/lokal', '/spielen/lokal/one-card', '/spielen/lokal/best-answer', '/karten', '/karten/neu', '/einstellungen', '/spielen/online']) {
      await page.goto(path);
      await page.waitForTimeout(150);
      await noHorizontalScroll(page);
    }
  });
});

test.describe('Lokale Spielmodi', () => {
  test('One Card: Antippen zeigt neue Fragen ohne Wiederholung, bis alle 85 gespielt sind', async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto('/spielen/lokal');
    await page.getByRole('button', { name: /One Card/ }).click();
    await expect(page).toHaveURL(/one-card$/);
    await expect(page.getByText('Karte 1', { exact: true })).toBeVisible();
    const seen = new Set([await cardId(page)]);
    for (let i = 0; i < 84; i++) seen.add(await tapCard(page));
    expect(seen.size).toBe(85);
    await expect(page.getByText('Karte 85', { exact: true })).toBeVisible();
    // 86. Karte beginnt einen neuen Durchgang
    const last = await cardId(page);
    const next = await tapCard(page);
    expect(next).not.toBe(last);

    // Reload behält das laufende Spiel
    await page.reload();
    await expect(page.getByText('Karte 86', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Spiel verlassen' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Verlassen' }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('Wild Cards: neue Frage pro Antippen', async ({ page }) => {
    await page.goto('/spielen/lokal');
    await page.getByRole('button', { name: /Wild Cards/ }).click();
    await expect(page.getByText('Deine Frage – danach gibst du das Handy weiter.')).toBeVisible();
    const a = await cardId(page);
    const b = await tapCard(page);
    expect(b).not.toBe(a);
    await expect(page.getByText('Karte 2', { exact: true })).toBeVisible();
  });

  test('Best Answer: Spieler, Gewinner, Punkte, Rangliste, neue Runde', async ({ page }) => {
    await page.goto('/spielen/lokal');
    await page.getByRole('button', { name: /Best Answer/ }).click();
    await expect(page).toHaveURL(/best-answer$/);
    await page.getByLabel('Name von Spieler 1').fill('Lena');
    await page.getByLabel('Name von Spieler 2').fill('Noah');
    await page.getByRole('button', { name: 'Spieler hinzufügen' }).click();
    await page.getByLabel('Name von Spieler 3').fill('Mia');
    await page.getByRole('button', { name: 'Spieler hinzufügen' }).click();
    await page.getByLabel('Name von Spieler 4').fill('lena');
    await expect(page.getByText('Jeder Name darf nur einmal vorkommen.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Spiel starten' })).toBeDisabled();
    await page.getByRole('button', { name: 'lena entfernen', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Spiel starten' })).toBeEnabled();
    await page.getByRole('button', { name: 'Spiel starten' }).click();

    await expect(page.getByText('Runde 1', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Gewinner auswählen' }).click();
    await expect(page.getByRole('button', { name: 'Punkt vergeben' })).toBeDisabled();
    await page.getByRole('radio', { name: /Noah/ }).click();
    await page.getByRole('button', { name: 'Punkt vergeben' }).click();
    await expect(page.getByRole('heading', { name: 'Rangliste' })).toBeVisible();
    const rows = page.getByRole('list', { name: 'Rangliste' }).getByRole('listitem');
    await expect(rows.first()).toContainText('Noah');
    await expect(rows.first()).toContainText('1 Pkt.');

    await page.getByRole('button', { name: 'Neue Runde' }).click();
    await expect(page.getByText('Runde 2', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Gewinner auswählen' }).click();
    await page.getByRole('radio', { name: /Mia/ }).click();
    await page.getByRole('button', { name: 'Punkt vergeben' }).click();
    await page.getByRole('button', { name: 'Neue Runde' }).click();
    await page.getByRole('button', { name: 'Gewinner auswählen' }).click();
    await page.getByRole('radio', { name: /Noah/ }).click();
    await page.getByRole('button', { name: 'Punkt vergeben' }).click();
    await expect(rows.nth(0)).toContainText('Noah');
    await expect(rows.nth(0)).toContainText('2 Pkt.');
    await expect(rows.nth(1)).toContainText('Mia');
    await expect(rows.nth(1)).toContainText('1 Pkt.');
    await expect(rows.nth(2)).toContainText('Lena');
    await expect(rows.nth(2)).toContainText('0 Pkt.');

    // Browser-Zurück darf keinen zweiten Punkt vergeben
    await page.goBack();
    await page.goForward();
    await expect(rows.nth(0)).toContainText('2 Pkt.');

    await page.getByRole('button', { name: 'Zurück zu Home' }).click();
    await expect(page).toHaveURL(/\/$/);
    // Spielernamen bleiben für das nächste Spiel erhalten
    await page.goto('/spielen/lokal/best-answer');
    await expect(page.getByLabel('Name von Spieler 1')).toHaveValue('Lena');
  });
});

test.describe('Kartenverwaltung', () => {
  test('Erstellen, suchen, bearbeiten, löschen, dauerhaft speichern, wiederherstellen', async ({ page }) => {
    await page.goto('/karten');
    await expect(page.getByText('85 Karten', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Neue Karte' }).click();
    await expect(page.getByRole('heading', { name: 'Karte erstellen' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sichern' })).toBeDisabled();
    await page.getByPlaceholder('Was möchtest du die Runde fragen?').fill('Testfrage vom Playwright-Test?');
    await page.getByRole('radio', { name: 'Lamarundi' }).click();
    await page.getByRole('button', { name: 'Sichern' }).click();
    await expect(page.getByText('86 Karten', { exact: true })).toBeVisible();

    await page.getByPlaceholder('Karten durchsuchen').fill('playwright');
    await expect(page.getByRole('button', { name: /Testfrage vom Playwright-Test/ })).toBeVisible();
    await expect(page.getByText('Eigene Karte')).toBeVisible();

    // Filter
    await page.getByPlaceholder('Karten durchsuchen').fill('');
    await page.getByRole('toolbar').getByRole('button', { name: 'Lamarundi' }).click();
    await expect(page.locator('.card-row')).toHaveCount(5);

    // Original-Karte bearbeiten
    await page.getByRole('button', { name: /Lamarundi Stoner/ }).click();
    await expect(page.getByRole('heading', { name: 'Karte bearbeiten' })).toBeVisible();
    await page.locator('textarea').fill('Lamarundi Stoner (bearbeitet)');
    await page.getByRole('button', { name: 'Sichern' }).click();
    await expect(page.getByRole('button', { name: /Lamarundi Stoner \(bearbeitet\)/ })).toBeVisible();

    // Persistenz nach Reload
    await page.reload();
    await expect(page.getByText('86 Karten', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Lamarundi Stoner \(bearbeitet\)/ })).toBeVisible();

    // Löschen
    await page.getByRole('button', { name: /Lamarundi Songs/ }).click();
    await page.getByRole('button', { name: 'Karte löschen' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByText('85 Karten', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Lamarundi Songs/ })).toHaveCount(0);

    // Wiederherstellen
    await page.getByRole('button', { name: 'Ursprünglichen Kartenbestand wiederherstellen' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Zurücksetzen' }).click();
    await expect(page.getByText('85 Karten', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Lamarundi Stoner$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Lamarundi Songs/ })).toBeVisible();
    await expect(page.getByText('Eigene Karte')).toHaveCount(0);
  });
});

test.describe('Einstellungen', () => {
  test('Kartenthemen, Erscheinungsbild und Feedback werden gespeichert und gelten fürs Spiel', async ({ page }) => {
    await page.goto('/einstellungen');
    await page.getByRole('button', { name: 'Alle aus' }).click();
    await expect(page.getByText(/Alle Kartenthemen sind deaktiviert/)).toBeVisible();
    await page.getByRole('switch', { name: 'Lamarundi' }).click();
    await expect(page.getByRole('switch', { name: 'Lamarundi' })).toHaveAttribute('aria-checked', 'true');

    await page.getByRole('button', { name: 'Hell' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.getByRole('switch', { name: 'Soundeffekte' }).click();
    await expect(page.getByRole('switch', { name: 'Soundeffekte' })).toHaveAttribute('aria-checked', 'false');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.getByRole('switch', { name: 'Lamarundi' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('switch', { name: 'Weed & Hash' })).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByRole('switch', { name: 'Soundeffekte' })).toHaveAttribute('aria-checked', 'false');

    // Nur Lamarundi-Karten im Spiel (4 Karten, danach neuer Durchgang)
    await page.goto('/spielen/lokal');
    await page.getByRole('button', { name: /One Card/ }).click();
    const seen = new Set([await cardId(page)]);
    for (let i = 0; i < 3; i++) seen.add(await tapCard(page));
    expect([...seen].every((id) => id?.startsWith('lamarundi-'))).toBe(true);
    expect(seen.size).toBe(4);

    // Alle Themen aus → verständlicher Hinweis statt Spielstart
    await page.goto('/einstellungen');
    await page.getByRole('switch', { name: 'Lamarundi' }).click();
    await page.goto('/spielen/lokal');
    await expect(page.getByText('Keine Kartenthemen aktiv')).toBeVisible();
    await page.getByRole('button', { name: /One Card/ }).click();
    await expect(page).toHaveURL(/\/spielen\/lokal$/);
    await page.goto('/spielen/lokal/one-card');
    await expect(page.getByText('Aktiviere in den Einstellungen mindestens ein Kartenthema.')).toBeVisible();
  });
});

test.describe('PWA', () => {
  test('Manifest, Icons und Offline-Betrieb nach dem ersten Laden', async ({ page, context }) => {
    await page.goto('/');
    const manifest = await (await page.request.get('/manifest.webmanifest')).json();
    expect(manifest.name).toBe('Pass Around');
    expect(manifest.display).toBe('standalone');
    for (const icon of manifest.icons) expect((await page.request.get(icon.src)).ok()).toBe(true);
    expect((await page.request.get('/icons/apple-touch-icon.png')).ok()).toBe(true);

    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    await context.setOffline(true);
    await page.goto('/karten');
    await expect(page.getByText('85 Karten', { exact: true })).toBeVisible();
    await page.goto('/spielen/lokal/one-card');
    await expect(page.locator('.play-card')).toBeVisible();
    await tapCard(page);
    await page.goto('/einstellungen');
    await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
    await page.goto('/spielen/online');
    await expect(page.getByText(/Keine Internetverbindung|Online-Modus nicht eingerichtet/)).toBeVisible();
    await context.setOffline(false);
  });
});
