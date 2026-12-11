/**
 * Einstiegspunkt: Schriften/Styles laden, Bildschirme registrieren, Sitzung wiederherstellen,
 * Service Worker (Offline + Updates) anmelden.
 */
import '@fontsource/syne/600.css';
import '@fontsource/syne/700.css';
import '@fontsource/syne/800.css';
import '@fontsource-variable/inter';
import './styles/app.css';

import { html } from './core/html';
import { fitViewport } from './core/viewport';
import { I } from './core/icons';
import { LIVE_SCREENS, cur, refresh, render, reset, setNetBanner, toast } from './core/ui';
import * as state from './state/app';
import { isOnline } from './online/client';
import * as L from './online/lobby';

import './screens/main';
import { restoreLocalGame, localGameRoute } from './screens/local';
import './screens/cards';
import { setUpdateChecker } from './screens/account';
import './screens/online';

fitViewport();

// Bildschirme, die bei Daten-Änderungen (Server, andere Tabs) neu gezeichnet werden
for (const n of ['home', 'settings', 'localDecks', 'profile', 'friends', 'notifs', 'cards', 'deckList', 'deck', 'ownDecks', 'extra', 'sdecks', 'mine']) {
  LIVE_SCREENS.add(n);
}
state.onChange(() => refresh());

// Verbindungsstatus
setNetBanner(() => (isOnline() ? '' : html`<div class="net">${I('wifi')} Offline – lokale Spiele funktionieren weiter</div>`));
const onNet = (): void => {
  render('none');
  if (isOnline()) void state.syncAll();
};
window.addEventListener('online', onNet);
window.addEventListener('offline', onNet);

// Systemdarstellung folgen, falls «Automatisch» gewählt
window.matchMedia?.('(prefers-color-scheme: light)').addEventListener?.('change', () => {
  if (state.settings.theme === 'system') state.applySettings();
});

// Nach Rückkehr in die App: Daten auffrischen
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.me && !state.isLocalOnly()) void state.syncAll();
});

async function start(): Promise<void> {
  let ok = false;
  try {
    ok = await state.boot();
  } catch (e) {
    console.warn(e);
  }
  document.querySelector('.boot')?.remove();
  if (!ok) {
    reset([{ n: 'login' }], 'none');
    return;
  }
  if (restoreLocalGame()) {
    reset([{ n: 'home' }, { n: 'modes' }, { n: localGameRoute() }], 'none');
  } else {
    reset([{ n: 'home' }], 'none');
  }
  if (!state.isLocalOnly() && (await L.resumeLobby()) && cur().n === 'home') {
    toast(L.lobbyBadge() || 'Laufende Lobby wiederhergestellt');
    refresh();
  }
}
void start();

// Service Worker: Offline-Betrieb + automatische Updates
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  void import('virtual:pwa-register').then(({ registerSW }) => {
    let reg: ServiceWorkerRegistration | undefined;
    const updateSW = registerSW({
      immediate: true,
      onRegisteredSW(_url, r) {
        reg = r;
        // stündlich nach Updates suchen, solange die App offen ist
        if (r) setInterval(() => void r.update().catch(() => {}), 60 * 60 * 1000);
      },
      onNeedRefresh() {
        // Kein Spiel unterbrechen: Update erst übernehmen, wenn kein Spiel läuft
        const playing = ['lgame', 'lround', 'lobby'].includes(cur().n);
        if (!playing) void updateSW(true);
        else toast('Update bereit – wird beim nächsten Start aktiv');
      },
      onOfflineReady() {
        toast('Bereit für die Offline-Nutzung');
      },
    });
    setUpdateChecker(async () => {
      if (!reg || !isOnline()) return false;
      await reg.update();
      return !!(reg.installing || reg.waiting);
    });
  });
}
