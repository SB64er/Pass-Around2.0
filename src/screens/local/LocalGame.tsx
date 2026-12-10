import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { Dock, DockBack, DockHint, DockPrimary } from '../../components/Dock';
import { GameCard } from '../../components/GameCard';
import { Screen } from '../../components/Screen';
import { MODES, ROUTES } from '../../config/modes';
import type { GameMode } from '../../game/types';
import { useNav } from '../../lib/nav';
import { nextLocalCard, startLocalGame, syncLocalDeck, useLocalGame } from '../../store/localGame';
import { confirmDialog } from '../../store/ui';
import { useActiveCards } from '../../store/useActiveCards';

const HINTS: Record<GameMode, string> = {
  one: 'Alle beantworten diese Frage.',
  wild: 'Deine Frage – danach gibst du das Handy weiter.',
  best: 'Alle antworten – danach wählt ihr die beste Antwort.',
};

/** Spielansicht für die lokalen Modi (One Card, Wild Cards, Best Answer). */
export default function LocalGame({ mode }: { mode: GameMode }) {
  const game = useLocalGame();
  const { activeIds, byId, catById, all } = useActiveCards();
  const { go, reset } = useNav();
  const valid = game && game.mode === mode;

  // Direkter Aufruf / Reload ohne laufendes Spiel: One Card & Wild Cards neu starten.
  useEffect(() => {
    if (!valid && mode !== 'best' && activeIds.length > 0) startLocalGame(mode, activeIds);
  }, [valid, mode, activeIds]);

  // Themen/Karten geändert → aktuelle Karte prüfen.
  useEffect(() => {
    if (valid) syncLocalDeck(activeIds);
  }, [valid, activeIds]);

  if (!valid && mode === 'best') return <Navigate to={ROUTES.bestPlayers} replace />;

  const current = game?.deck.current ? byId.get(game.deck.current) : undefined;
  const cat = current ? catById.get(current.category) : undefined;
  const empty = !current;

  const leave = async () => {
    const ok = await confirmDialog({
      title: 'Spiel verlassen?',
      message: 'Der aktuelle Spielstand geht verloren.',
      confirmLabel: 'Verlassen',
    });
    if (ok) {
      // Spiel erst auf der Startseite beenden, damit dieser Bildschirm nicht umleitet.
      reset(ROUTES.home, { endLocalGame: true });
    }
  };

  return (
    <Screen label={`${MODES[mode].name} – Spielansicht`}>
      <div className="game">
        <div className="game-top">
          <span className="mode-chip glass">
            <span className="dot" style={{ background: 'var(--accent)' }} />
            {MODES[mode].name}
          </span>
          <span className="game-right">
            {mode === 'best' ? `Runde ${game?.round ?? 1}` : `Karte ${Math.max(1, game?.deck.drawn ?? 1)}`}
          </span>
        </div>
        <p className="game-hint">{HINTS[mode]}</p>
        <GameCard
          face={{
            key: current?.id ?? 'empty',
            theme: cat?.name ?? 'Kein Thema',
            color: cat?.color ?? 'var(--text3)',
            text: current?.text ?? (all.length ? 'Keine Kartenthemen aktiv' : 'Keine Karten vorhanden'),
          }}
          tappable={mode !== 'best' && !empty}
          onTap={() => nextLocalCard(activeIds)}
          sub={
            empty
              ? all.length
                ? 'Aktiviere in den Einstellungen mindestens ein Kartenthema.'
                : 'Erstelle in der Kartenverwaltung eine Karte.'
              : undefined
          }
        />
      </div>
      <Dock>
        <DockBack close label="Spiel verlassen" onClick={leave} />
        {mode === 'best' ? (
          <DockPrimary onClick={() => go(ROUTES.bestWinner)} disabled={empty}>
            Gewinner auswählen
          </DockPrimary>
        ) : empty ? (
          <DockPrimary onClick={() => go(ROUTES.settings)}>Zu den Einstellungen</DockPrimary>
        ) : (
          <DockHint pulse={false}>Antippen für die nächste Frage</DockHint>
        )}
      </Dock>
    </Screen>
  );
}
