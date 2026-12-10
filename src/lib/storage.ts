/** Sicherer Zugriff auf localStorage/sessionStorage (z. B. Privatmodus, volle Quote). */
type Area = 'local' | 'session';

function area(a: Area): Storage | null {
  try {
    return a === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readJSON<T>(key: string, fallback: T, a: Area = 'local'): T {
  try {
    const raw = area(a)?.getItem(key);
    if (raw == null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJSON(key: string, value: unknown, a: Area = 'local'): void {
  try {
    area(a)?.setItem(key, JSON.stringify(value));
  } catch {
    /* Speicher voll oder gesperrt – App bleibt nutzbar, nur ohne Persistenz. */
  }
}

export function removeKey(key: string, a: Area = 'local'): void {
  try {
    area(a)?.removeItem(key);
  } catch {
    /* ignorieren */
  }
}
