import { ChoiceCard } from '../../components/ChoiceCard';
import { Dock, DockBack } from '../../components/Dock';
import { EmptyDeckNotice } from '../../components/EmptyDeckNotice';
import { MODE_ICONS } from '../../components/Icons';
import { Screen, TitleBlock } from '../../components/Screen';
import { MODES, ROUTES } from '../../config/modes';
import { GAME_MODES, type GameMode } from '../../game/types';
import { useNav } from '../../lib/nav';
import { startLocalGame } from '../../store/localGame';
import { toast } from '../../store/ui';
import { useActiveCards } from '../../store/useActiveCards';

export default function LocalModes() {
  const { go, back } = useNav();
  const { activeIds, all } = useActiveCards();
  const empty = activeIds.length === 0;

  const pick = (mode: GameMode) => {
    if (empty) {
      toast('Aktiviere mindestens ein Kartenthema.', true);
      return;
    }
    if (mode === 'best') {
      go(ROUTES.bestPlayers);
      return;
    }
    startLocalGame(mode, activeIds);
    go(mode === 'one' ? ROUTES.localOne : ROUTES.localWild);
  };

  return (
    <Screen label="Lokal – Spielmodus">
      <TitleBlock eyebrow="Lokal · Ein Smartphone" title="Spielmodus" />
      <div className="scroll">
        {empty && <EmptyDeckNotice hasCards={all.length > 0} />}
        {GAME_MODES.map((m) => {
          const Icon = MODE_ICONS[m];
          return <ChoiceCard key={m} icon={<Icon />} name={MODES[m].name} desc={MODES[m].local} onClick={() => pick(m)} />;
        })}
      </div>
      <Dock>
        <DockBack onClick={() => back(ROUTES.play)} />
      </Dock>
    </Screen>
  );
}
