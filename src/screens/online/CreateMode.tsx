import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { ChoiceCard } from '../../components/ChoiceCard';
import { Dock, DockBack, DockPrimary } from '../../components/Dock';
import { EmptyDeckNotice } from '../../components/EmptyDeckNotice';
import { MODE_ICONS } from '../../components/Icons';
import { Screen, TitleBlock } from '../../components/Screen';
import { MODES, ROUTES } from '../../config/modes';
import { cleanName } from '../../game/players';
import { GAME_MODES } from '../../game/types';
import { fx } from '../../lib/feedback';
import { useNav } from '../../lib/nav';
import { toOnlineError } from '../../online/errors';
import { draftModeStore, online, useDraftMode, useOnlineName } from '../../online/store';
import { CATEGORIES } from '../../store/cards';
import { useActiveCards } from '../../store/useActiveCards';

export default function CreateMode() {
  const mode = useDraftMode();
  const name = useOnlineName();
  const { active, all } = useActiveCards();
  const { go, back } = useNav();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!cleanName(name)) return <Navigate to={ROUTES.createName} replace />;

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      await online.create(cleanName(name), mode, active, CATEGORIES);
      fx('success');
      go(ROUTES.createCode, { silent: true });
    } catch (e) {
      setError(toOnlineError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen label="Spielmodus wählen">
      <TitleBlock eyebrow="Lobby erstellen · 2 von 3" title="Spielmodus" />
      <div className="scroll">
        {active.length === 0 && <EmptyDeckNotice hasCards={all.length > 0} />}
        <div role="radiogroup" aria-label="Spielmodus" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {GAME_MODES.map((m) => {
            const Icon = MODE_ICONS[m];
            return (
              <ChoiceCard
                key={m}
                icon={<Icon />}
                name={MODES[m].name}
                desc={MODES[m].online}
                selectable
                selected={mode === m}
                onClick={() => {
                  fx();
                  draftModeStore.set(m);
                }}
              />
            );
          })}
        </div>
        <p className="note">
          Gespielt wird mit deinen aktiven Kartenthemen ({active.length} {active.length === 1 ? 'Karte' : 'Karten'}).
        </p>
        {error && (
          <p className="error-note" role="alert">
            {error}
          </p>
        )}
      </div>
      <Dock>
        <DockBack onClick={() => back(ROUTES.createName)} />
        <DockPrimary onClick={create} loading={busy} disabled={active.length === 0}>
          {busy ? 'Wird erstellt …' : 'Lobby erstellen'}
        </DockPrimary>
      </Dock>
    </Screen>
  );
}
