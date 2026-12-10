/** Haptik (Vibrations-API, falls vorhanden) und kurze Töne (Web Audio) – gemäss Einstellungen. */
export type FxKind = 'tap' | 'ok' | 'err' | 'card' | 'vote';

let prefs = { haptic: true, sound: true };
export const setFxPrefs = (p: { haptic: boolean; sound: boolean }): void => {
  prefs = p;
};

let ac: AudioContext | null = null;
export function fx(kind: FxKind = 'tap'): void {
  if (prefs.haptic && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(kind === 'ok' ? [12, 40, 12] : kind === 'err' ? [40, 30, 40] : 10);
    } catch {
      /* nicht unterstützt */
    }
  }
  if (prefs.sound) {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      ac = ac || new Ctx();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.value = { tap: 520, ok: 780, err: 220, card: 420, vote: 660 }[kind] || 520;
      g.gain.setValueAtTime(0.08, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.15);
      o.connect(g);
      g.connect(ac.destination);
      o.start();
      o.stop(ac.currentTime + 0.16);
    } catch {
      /* Audio blockiert */
    }
  }
}
