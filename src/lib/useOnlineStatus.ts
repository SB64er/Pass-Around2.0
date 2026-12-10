import { useSyncExternalStore } from 'react';

const subscribe = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};

/** true, wenn der Browser eine Netzwerkverbindung meldet. */
export const useIsOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
