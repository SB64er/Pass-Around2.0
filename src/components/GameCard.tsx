import { useEffect, useRef, useState, type ReactNode } from 'react';
import { fx } from '../lib/feedback';

export interface CardFace {
  key: string;
  theme: string;
  color: string;
  text: string;
}

type Phase = 'idle' | 'out' | 'pre';

/**
 * Spielkarte mit Kartenstapel und den Animationen aus dem Design:
 * Antippen → Karte fliegt nach links weg → neue Karte gleitet von unten ein.
 */
export function GameCard({
  face,
  tappable,
  onTap,
  swipe = true,
  sub,
  footer,
  label,
}: {
  face: CardFace;
  tappable: boolean;
  onTap?: () => void;
  /** true: Karte fliegt beim Tippen weg, bevor onTap aufgerufen wird (lokal). */
  swipe?: boolean;
  sub?: ReactNode;
  footer?: ReactNode;
  label?: string;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [shown, setShown] = useState(face);
  const swiping = useRef(false);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  const enter = (f: CardFace) => {
    setShown(f);
    setPhase('pre');
    requestAnimationFrame(() => requestAnimationFrame(() => setPhase('idle')));
  };

  useEffect(() => {
    if (face.key === shown.key) {
      if (face.text !== shown.text || face.theme !== shown.theme || face.color !== shown.color) setShown(face);
      return;
    }
    if (swiping.current) return;
    enter(face);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face.key, face.text, face.theme, face.color]);

  const latest = useRef(face);
  latest.current = face;

  const tap = () => {
    if (!tappable || phase !== 'idle' || !onTap) return;
    fx('card');
    if (!swipe) {
      onTap();
      return;
    }
    swiping.current = true;
    setPhase('out');
    timers.current.push(
      window.setTimeout(() => {
        onTap();
        timers.current.push(
          window.setTimeout(() => {
            swiping.current = false;
            enter(latest.current);
          }, 0),
        );
      }, 260),
    );
  };

  const len = shown.text.length;
  const qSize = len > 90 ? 'sm' : len > 60 ? 'md' : '';

  return (
    <div className="deck">
      <div className="deck-layer l2" />
      <div className="deck-layer l1" />
      <button
        type="button"
        className={`play-card ${phase} ${tappable ? 'tappable' : ''}`}
        onClick={tap}
        aria-label={label ?? (tappable ? `${shown.text} – antippen für die nächste Frage` : shown.text)}
        aria-disabled={!tappable}
        data-card-id={shown.key}
      >
        <span className="card-theme">
          <span className="dot" style={{ background: shown.color }} />
          {shown.theme}
        </span>
        <span className="card-body">
          <span className={`card-q ${qSize}`} aria-live="polite">
            {shown.text}
          </span>
          {sub && <span className="card-sub">{sub}</span>}
        </span>
        {footer && <span className="card-foot">{footer}</span>}
      </button>
    </div>
  );
}
