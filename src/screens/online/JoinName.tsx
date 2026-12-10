import { useSearchParams } from 'react-router-dom';
import { ROUTES } from '../../config/modes';
import { useNav } from '../../lib/nav';
import { NameStep } from './NameStep';

export default function JoinName() {
  const { go, back } = useNav();
  const [params] = useSearchParams();
  const code = (params.get('code') ?? '').replace(/\D/g, '').slice(0, 6);
  return (
    <NameStep
      eyebrow={code ? `Einladung · Code ${code.slice(0, 3)} ${code.slice(3)}` : 'Lobby beitreten · 1 von 2'}
      onBack={() => back(ROUTES.online)}
      onNext={() => go(code ? `${ROUTES.joinCode}?code=${code}` : ROUTES.joinCode)}
    />
  );
}
