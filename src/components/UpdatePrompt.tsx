import { useRegisterSW } from 'virtual:pwa-register/react';

/** Registriert den Service Worker (Offline-Support) und meldet neue Versionen. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true });
  if (!needRefresh) return null;
  return (
    <div className="update-bar glass" role="status">
      <span>Neue Version verfügbar</span>
      <button type="button" onClick={() => updateServiceWorker(true)}>
        Aktualisieren
      </button>
      <button type="button" style={{ background: 'transparent', color: 'var(--text2)' }} onClick={() => setNeedRefresh(false)}>
        Später
      </button>
    </div>
  );
}
