import { useState } from 'react';
import { Dock, DockBack, DockPrimary } from '../../components/Dock';
import { Screen, TitleBlock } from '../../components/Screen';
import { LIMITS } from '../../config/app';
import { cleanName } from '../../game/players';
import { onlineNameStore, useOnlineName } from '../../online/store';

/** Schritt «Spielername» – gemeinsam für Lobby erstellen und beitreten. */
export function NameStep({ eyebrow, onBack, onNext }: { eyebrow: string; onBack: () => void; onNext: () => void }) {
  const name = useOnlineName();
  const [touched, setTouched] = useState(false);
  const ok = cleanName(name).length > 0;
  const next = () => {
    setTouched(true);
    if (!ok) return;
    onlineNameStore.set(cleanName(name));
    onNext();
  };
  return (
    <Screen label="Spielername">
      <TitleBlock eyebrow={eyebrow} title="Dein Name" />
      <form
        className="scroll gap-10"
        style={{ paddingTop: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          next();
        }}
      >
        <label className="field-label">
          <span className="label">Spielername</span>
          <input
            className={`text-input ${ok ? 'valid' : touched ? 'invalid' : ''}`}
            value={name}
            onChange={(e) => onlineNameStore.set(e.target.value.slice(0, LIMITS.maxNameLength))}
            placeholder="Wie heisst du?"
            maxLength={LIMITS.maxNameLength}
            autoComplete="nickname"
            autoCapitalize="words"
            enterKeyHint="next"
            autoFocus
          />
        </label>
        <p className="note">So sehen dich die anderen in der Lobby. Ein Benutzerkonto brauchst du nicht.</p>
      </form>
      <Dock>
        <DockBack onClick={onBack} />
        <DockPrimary onClick={next} disabled={!ok}>
          Weiter
        </DockPrimary>
      </Dock>
    </Screen>
  );
}
