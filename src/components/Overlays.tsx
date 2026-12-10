import { useEffect, useRef, useState } from 'react';
import { closeConfirm, useUi } from '../store/ui';

export function ConfirmDialog() {
  const { confirm } = useUi();
  // Inhalt während der Ausblend-Animation behalten
  const [shown, setShown] = useState(confirm);
  const confirmBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirm) setShown(confirm);
  }, [confirm]);
  useEffect(() => {
    if (!confirm) return;
    confirmBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeConfirm(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirm]);
  const c = confirm ?? shown;
  return (
    <div className={`overlay ${confirm ? 'open' : ''}`} aria-hidden={!confirm} onClick={() => closeConfirm(false)}>
      <div role="alertdialog" aria-modal="true" aria-label={c?.title} className="alert" onClick={(e) => e.stopPropagation()}>
        <span className="t">{c?.title}</span>
        <span className="m">{c?.message}</span>
        <div className="btns">
          <button type="button" className="cancel" onClick={() => closeConfirm(false)} tabIndex={confirm ? 0 : -1}>
            Abbrechen
          </button>
          <button
            ref={confirmBtn}
            type="button"
            className={`confirm ${c?.tone === 'accent' ? 'accent' : ''}`}
            onClick={() => closeConfirm(true)}
            tabIndex={confirm ? 0 : -1}
          >
            {c?.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Toast() {
  const { toast } = useUi();
  const [last, setLast] = useState(toast);
  useEffect(() => {
    if (toast) setLast(toast);
  }, [toast]);
  const t = toast ?? last;
  return (
    <div role="status" aria-live="polite" className={`toast glass ${toast ? 'show' : ''} ${t?.error ? 'error' : ''}`}>
      <span className="dot" style={{ background: t?.error ? 'var(--danger)' : 'var(--accent)' }} />
      {t?.text}
    </div>
  );
}
