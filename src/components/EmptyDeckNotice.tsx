import { ROUTES } from '../config/modes';
import { useNav } from '../lib/nav';

/** Hinweis, wenn alle Kartenthemen deaktiviert sind (oder keine Karten existieren). */
export function EmptyDeckNotice({ hasCards }: { hasCards: boolean }) {
  const { go } = useNav();
  return (
    <div className="banner warn" role="alert">
      <strong>{hasCards ? 'Keine Kartenthemen aktiv' : 'Keine Karten vorhanden'}</strong>
      <span>
        {hasCards
          ? 'Aktiviere in den Einstellungen mindestens ein Kartenthema, um zu spielen.'
          : 'Erstelle eine Karte oder stelle in der Kartenverwaltung den ursprünglichen Kartenbestand wieder her.'}
      </span>
      <button type="button" className="banner-action" onClick={() => go(hasCards ? ROUTES.settings : ROUTES.cards)}>
        {hasCards ? 'Zu den Einstellungen' : 'Zur Kartenverwaltung'}
      </button>
    </div>
  );
}
