import { defineConfig, devices } from '@playwright/test';

/**
 * Browser-Tests.
 *  - Lokale Tests laufen immer.
 *  - Multiplayer-Tests (e2e/online.spec.ts) laufen nur mit E2E_DATABASE_URL
 *    (Superuser-Verbindung zu einem Test-PostgreSQL). Dann startet zusätzlich die
 *    Test-Bridge e2e/support/rpc-bridge.mjs (nur Testinfrastruktur!) als Ersatz für
 *    Supabase-RPC und anonyme Anmeldung. Realtime/Sprachchat werden dabei nicht geprüft.
 */
const dbUrl = process.env.E2E_DATABASE_URL;
const port = 4173;
const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'off',
    launchOptions: {
      ...(chromiumPath ? { executablePath: chromiumPath } : {}),
      // Sprachchat: künstliches Mikrofon statt Geräteabfrage
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    },
  },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
  ],
  webServer: [
    {
      command: `npx vite build && npx vite preview --port ${port} --strictPort --host 127.0.0.1`,
      url: `http://127.0.0.1:${port}`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: dbUrl
        ? { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'e2e-local-key' }
        : { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
    },
    ...(dbUrl
      ? [
          {
            command: 'node e2e/support/rpc-bridge.mjs',
            url: 'http://127.0.0.1:54321/health',
            reuseExistingServer: false,
            env: { DATABASE_URL: dbUrl },
          },
        ]
      : []),
  ],
});
