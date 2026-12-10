import { createStore, useStore } from './createStore';

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'accent';
  resolve: (ok: boolean) => void;
}

interface UiState {
  confirm: ConfirmRequest | null;
  toast: { id: number; text: string; error?: boolean } | null;
}

export const uiStore = createStore<UiState>({ confirm: null, toast: null });
export const useUi = () => useStore(uiStore);

/** Zeigt einen Bestätigungsdialog im App-Design (kein Browser-Dialog). */
export function confirmDialog(opts: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => {
    uiStore.get().confirm?.resolve(false);
    uiStore.set((s) => ({ ...s, confirm: { ...opts, resolve } }));
  });
}

export function closeConfirm(ok: boolean) {
  const c = uiStore.get().confirm;
  uiStore.set((s) => ({ ...s, confirm: null }));
  c?.resolve(ok);
}

let toastId = 0;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
export function toast(text: string, error = false, ms = error ? 3200 : 1800) {
  const id = ++toastId;
  uiStore.set((s) => ({ ...s, toast: { id, text, error } }));
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (uiStore.get().toast?.id === id) uiStore.set((s) => ({ ...s, toast: null }));
  }, ms);
}
