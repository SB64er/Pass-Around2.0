import type { ReactNode } from 'react';
import { IconChevronLeft, IconClose, IconHome, IconLeave } from './Icons';

/** Untere Bedienleiste (Daumenzone) – ersetzt eine Tab-Bar. */
export function Dock({ children }: { children: ReactNode }) {
  return <nav className="dock">{children}</nav>;
}

export function DockBack({ onClick, label = 'Zurück', close = false }: { onClick: () => void; label?: string; close?: boolean }) {
  return (
    <button type="button" className="dock-round glass" aria-label={label} onClick={onClick}>
      {close ? <IconClose /> : <IconChevronLeft />}
    </button>
  );
}

export function DockGlass({
  children,
  onClick,
  icon,
}: {
  children: ReactNode;
  onClick: () => void;
  icon?: 'home' | 'leave';
}) {
  return (
    <button type="button" className="dock-glass glass" onClick={onClick}>
      {icon === 'home' && <IconHome />}
      {icon === 'leave' && <IconLeave />}
      {children}
    </button>
  );
}

export function DockHint({ children, pulse = true }: { children: ReactNode; pulse?: boolean }) {
  return (
    <div role="status" className="dock-hint glass">
      {pulse ? <span className="pulse-dot" /> : <span className="dot" style={{ background: 'var(--accent)' }} />}
      <span>{children}</span>
    </div>
  );
}

export function DockPrimary({
  children,
  onClick,
  disabled,
  loading,
  flex,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  flex?: number;
}) {
  return (
    <button
      type="button"
      className="btn-primary"
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      style={flex ? { flex } : undefined}
    >
      {loading && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}
