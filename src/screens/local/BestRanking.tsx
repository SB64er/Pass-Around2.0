import { Navigate } from 'react-router-dom';
import { Dock, DockGlass, DockPrimary } from '../../components/Dock';
import { Ranking } from '../../components/Ranking';
import { Screen, TitleBlock } from '../../components/Screen';
import { ROUTES } from '../../config/modes';
import { useNav } from '../../lib/nav';
import { newLocalRound, useLocalGame } from '../../store/localGame';
import { useActiveCards } from '../../store/useActiveCards';
import { toast } from '../../store/ui';

export default function BestRanking() {
  const game = useLocalGame();
  const { activeIds } = useActiveCards();
  const { go, reset } = useNav();
  if (!game || game.mode !== 'best') return <Navigate to={ROUTES.bestPlayers} replace />;

  const next = () => {
    if (activeIds.length === 0) {
      toast('Aktiviere mindestens ein Kartenthema.', true);
      return;
    }
    newLocalRound(activeIds);
    go(ROUTES.bestGame, { replace: true });
  };
  const home = () => {
    // Spiel erst auf der Startseite beenden, damit dieser Bildschirm nicht umleitet.
    reset(ROUTES.home, { endLocalGame: true });
  };

  return (
    <Screen label="Rangliste">
      <TitleBlock eyebrow={`Runde ${game.round} · Best Answer`} title="Rangliste" />
      <div className="scroll" style={{ gap: 0 }}>
        <Ranking entries={game.players.map((p) => ({ id: p.id, name: p.name, score: p.score, colorIndex: p.id - 1 }))} />
      </div>
      <Dock>
        <DockGlass icon="home" onClick={home}>
          Zurück zu Home
        </DockGlass>
        <DockPrimary onClick={next}>Neue Runde</DockPrimary>
      </Dock>
    </Screen>
  );
}
