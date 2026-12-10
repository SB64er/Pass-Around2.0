import { Navigate } from 'react-router-dom';
import { Dock, DockBack, DockPrimary } from '../../components/Dock';
import { IconCopy, IconShare } from '../../components/Icons';
import { CodeTiles, copyCode, invite } from '../../components/LobbyCode';
import { Screen, TitleBlock } from '../../components/Screen';
import { MODES, ROUTES } from '../../config/modes';
import { useNav } from '../../lib/nav';
import { online, useOnline } from '../../online/store';
import { confirmDialog } from '../../store/ui';

export default function CreateCode() {
  const { session, state } = useOnline();
  const { go, back } = useNav();
  if (!session) return <Navigate to={ROUTES.online} replace />;
  const mode = state?.lobby.mode;

  const cancel = async () => {
    const ok = await confirmDialog({
      title: 'Lobby schliessen?',
      message: 'Die Lobby wird geschlossen. Du kannst danach einen anderen Spielmodus wählen.',
      confirmLabel: 'Schliessen',
    });
    if (!ok) return;
    await online.leave();
    back(ROUTES.createMode, { silent: true });
  };

  return (
    <Screen label="Lobby-Code">
      <TitleBlock eyebrow="Lobby erstellen · 3 von 3" title="Lobby-Code" />
      <div className="scroll gap-16" style={{ paddingTop: 8 }}>
        <div className="code-card">
          <span className="label" style={{ margin: 0 }}>
            Privater Lobby-Code
          </span>
          <CodeTiles code={session.code} />
          <div className="two-btns">
            <button type="button" className="tint-btn" onClick={() => copyCode(session.code)}>
              <IconCopy />
              Kopieren
            </button>
            <button type="button" className="tint-btn" onClick={() => invite(session.code)}>
              <IconShare />
              Link teilen
            </button>
          </div>
        </div>
        {mode && (
          <div className="mode-pill-row">
            <span>Spielmodus</span>
            <span className="pill">
              <span className="dot" style={{ width: 7, height: 7, background: 'var(--accent)' }} />
              {MODES[mode].name}
            </span>
          </div>
        )}
        <p className="note">Teile den Code oder den Einladungslink mit deinen Freunden. Nur wer den Code kennt, kann beitreten.</p>
      </div>
      <Dock>
        <DockBack onClick={cancel} label="Lobby schliessen" />
        <DockPrimary onClick={() => go(ROUTES.lobby, { replace: true })}>Zur Wartelobby</DockPrimary>
      </Dock>
    </Screen>
  );
}
