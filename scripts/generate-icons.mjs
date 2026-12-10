#!/usr/bin/env node
/**
 * Erzeugt die App-Icons (PNG) aus dem Logo des Designentwurfs.
 * Benötigt Playwright mit Chromium (`npx playwright install chromium`).
 *   npm run icons
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '../public/icons');
mkdirSync(out, { recursive: true });

// Logo: zwei Karten (dunkelgrau + grün) mit Weitergabe-Pfeil, auf schwarzem Grund.
const logo = (pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 112 112" width="100%" height="100%">
  <rect width="112" height="112" fill="#000"/>
  <g transform="translate(${56 - 56 * (1 - pad)} ${56 - 56 * (1 - pad)}) scale(${1 - pad})">
    <rect x="22" y="24" width="50" height="68" rx="13" transform="rotate(-13 47 58)" fill="#2C2C2E"/>
    <rect x="40" y="20" width="50" height="68" rx="13" transform="rotate(9 65 54)" fill="#30D158"/>
    <path d="M57 61a9.5 9.5 0 1 0 1.5-14" fill="none" stroke="#000" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M54.5 42l4 5-6 2.5" fill="none" stroke="#000" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

const icons = [
  { file: 'icon-192.png', size: 192, pad: 0.06 },
  { file: 'icon-512.png', size: 512, pad: 0.06 },
  { file: 'maskable-512.png', size: 512, pad: 0.24 },
  { file: 'apple-touch-icon.png', size: 180, pad: 0.1 },
];

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage();
for (const i of icons) {
  await page.setViewportSize({ width: i.size, height: i.size });
  await page.setContent(`<html><body style="margin:0;background:#000">${logo(i.pad)}</body></html>`);
  await page.screenshot({ path: resolve(out, i.file), omitBackground: false });
  console.log(`✓ ${i.file}`);
}
await browser.close();
