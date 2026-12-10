import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { navDirection } from '../lib/nav';

/** Bildschirm-Container mit dem Einblend-Übergang aus dem Design (Fade + 28px Versatz). */
export function Screen({ children, className = '', label }: { children: ReactNode; className?: string; label?: string }) {
  const [entering, setEntering] = useState(true);
  const dir = useRef(navDirection());
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setEntering(false)));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <main
      className={`screen ${entering ? 'entering' : ''} ${className}`}
      style={{ '--dir': dir.current } as CSSProperties}
      aria-label={label}
    >
      {children}
    </main>
  );
}

export function TitleBlock({ title, eyebrow }: { title: string; eyebrow?: string }) {
  const size = title.length > 18 ? 'sm' : title.length > 14 ? 'md' : '';
  return (
    <header className="title-block">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1 className={`title ${size}`}>{title}</h1>
    </header>
  );
}
