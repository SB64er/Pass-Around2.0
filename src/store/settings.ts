import { STORAGE_KEYS } from '../config/app';
import { readJSON, writeJSON } from '../lib/storage';
import { createStore, useStore } from './createStore';

export type Appearance = 'dark' | 'light';

export interface Settings {
  /** Deaktivierte Kartenthemen (IDs). Nicht enthaltene Themen sind aktiv – so sind neue Themen automatisch an. */
  disabledCategories: string[];
  appearance: Appearance;
  sound: boolean;
  haptic: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  disabledCategories: [],
  appearance: 'dark',
  sound: true,
  haptic: true,
};

export function loadSettings(): Settings {
  const raw = readJSON<Partial<Settings>>(STORAGE_KEYS.settings, {});
  return {
    disabledCategories: Array.isArray(raw.disabledCategories)
      ? raw.disabledCategories.filter((x): x is string => typeof x === 'string')
      : [],
    appearance: raw.appearance === 'light' ? 'light' : 'dark',
    sound: typeof raw.sound === 'boolean' ? raw.sound : DEFAULT_SETTINGS.sound,
    haptic: typeof raw.haptic === 'boolean' ? raw.haptic : DEFAULT_SETTINGS.haptic,
  };
}

export function applyAppearance(a: Appearance): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = a;
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', a === 'light' ? '#F2F2F7' : '#000000');
}

export const settingsStore = createStore<Settings>(loadSettings(), (s) => {
  writeJSON(STORAGE_KEYS.settings, s);
  applyAppearance(s.appearance);
});

export const useSettings = () => useStore(settingsStore);

export function isCategoryEnabled(s: Settings, id: string): boolean {
  return !s.disabledCategories.includes(id);
}

export function setCategoryEnabled(id: string, on: boolean): void {
  settingsStore.set((s) => ({
    ...s,
    disabledCategories: on ? s.disabledCategories.filter((x) => x !== id) : [...new Set([...s.disabledCategories, id])],
  }));
}

export function setAllCategories(on: boolean, ids: string[]): void {
  settingsStore.set((s) => ({ ...s, disabledCategories: on ? [] : [...ids] }));
}

export function updateSettings(patch: Partial<Settings>): void {
  settingsStore.set((s) => ({ ...s, ...patch }));
}
