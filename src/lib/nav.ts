import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { fx } from './feedback';

/** Richtung der letzten Navigation (1 = vorwärts, -1 = zurück) für die Seitenübergänge. */
let lastDir: 1 | -1 = 1;
export const navDirection = () => lastDir;
export const setNavDirection = (d: 1 | -1) => {
  lastDir = d;
};

interface NavState {
  from?: string;
}

/**
 * Navigation mit einheitlichen Übergängen.
 * - go(): vorwärts, merkt sich die Herkunft.
 * - back(parent): Wenn wir vom Elternbildschirm kamen, wird die Browser-Historie
 *   zurückgegangen (so bleibt die Browser-Zurück-Taste konsistent). Sonst wird
 *   der Elternbildschirm ersetzt (z. B. nach einem Reload oder Deep-Link).
 */
export function useNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as NavState | null)?.from;

  const go = useCallback(
    (to: string, opts?: { replace?: boolean; silent?: boolean }) => {
      if (!opts?.silent) fx();
      lastDir = 1;
      navigate(to, { replace: opts?.replace, state: { from: location.pathname + location.search } });
    },
    [navigate, location.pathname, location.search],
  );

  const back = useCallback(
    (parent: string, opts?: { silent?: boolean }) => {
      if (!opts?.silent) fx();
      lastDir = -1;
      const parentPath = parent.split('?')[0];
      if (from && from.split('?')[0] === parentPath && window.history.length > 1) navigate(-1);
      else navigate(parent, { replace: true });
    },
    [navigate, from],
  );

  /** Springt zu einem Ziel zurück und ersetzt den aktuellen Eintrag. */
  const reset = useCallback(
    (to: string, state?: Record<string, unknown>) => {
      lastDir = -1;
      navigate(to, { replace: true, state });
    },
    [navigate],
  );

  return { go, back, reset };
}
