import { ROUTES } from '../../config/modes';
import { useNav } from '../../lib/nav';
import { NameStep } from './NameStep';

export default function CreateName() {
  const { go, back } = useNav();
  return (
    <NameStep eyebrow="Lobby erstellen · 1 von 3" onBack={() => back(ROUTES.online)} onNext={() => go(ROUTES.createMode)} />
  );
}
