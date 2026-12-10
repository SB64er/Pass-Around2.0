import { ChoiceCard } from '../components/ChoiceCard';
import { Dock, DockBack } from '../components/Dock';
import { IconLocal, IconOnline } from '../components/Icons';
import { Screen, TitleBlock } from '../components/Screen';
import { ROUTES } from '../config/modes';
import { useNav } from '../lib/nav';

export default function Play() {
  const { go, back } = useNav();
  return (
    <Screen label="Spielen">
      <TitleBlock title="Spielen" />
      <div className="scroll">
        <ChoiceCard
          icon={<IconLocal />}
          name="Lokal"
          desc="Ein Smartphone für alle – es wird in der Runde weitergegeben."
          onClick={() => go(ROUTES.local)}
        />
        <ChoiceCard
          icon={<IconOnline />}
          name="Online"
          desc="Jeder spielt auf seinem eigenen Smartphone."
          onClick={() => go(ROUTES.online)}
        />
      </div>
      <Dock>
        <DockBack onClick={() => back(ROUTES.home)} />
      </Dock>
    </Screen>
  );
}
