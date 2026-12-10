import { settingsStore } from '../store/settings';

let ctx: AudioContext | null = null;

export const hapticsSupported = (): boolean =>
  typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

/** Kurzer, dezenter Klick-Ton (Web Audio, keine Audiodateien nötig). */
export function playTick(freq = 720): void {
  try {
    const A = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!A) return;
    ctx = ctx || new A();
    if (ctx.state === 'suspended') void ctx.resume();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    o.stop(t + 0.13);
  } catch {
    /* Audio nicht verfügbar */
  }
}

export function vibrate(ms: number | number[] = 8): void {
  if (!hapticsSupported()) return;
  try {
    navigator.vibrate(ms);
  } catch {
    /* ignorieren */
  }
}

/** Feedback für Bedienaktionen – respektiert die Einstellungen. */
export function fx(kind: 'tap' | 'success' | 'card' = 'tap'): void {
  const s = settingsStore.get();
  if (s.haptic) vibrate(kind === 'success' ? [10, 40, 10] : 8);
  if (s.sound) playTick(kind === 'success' ? 880 : kind === 'card' ? 620 : 720);
}
