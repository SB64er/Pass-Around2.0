import { ChoiceCard } from '../../components/ChoiceCard';
import { Dock, DockBack } from '../../components/Dock';
import { IconCreate, IconJoin } from '../../components/Icons';
import { Screen, TitleBlock } from '../../components/Screen';
import { MODES, ROUTES } from '../../config/modes';
import { formatCode } from '../../lib/share';
import { useNav } from '../../lib/nav';
import { useIsOnline } from '../../lib/useOnlineStatus';
import { isOnlineConfigured } from '../../online/client';
import { online, useOnline } from '../../online/store';

export default function Online() {
  const { go, back } = useNav();
  const isOnline = useIsOnline();
  const { session, state, ended } = useOnline();
  const blocked = !isOnlineConfigured || !isOnline;

  return (
    <Screen label="Online">
      <TitleBlock eyebrow="Jeder auf seinem Smartphone" title="Online" />
      <div className="scroll">
        {!isOnlineConfigured && (
          <div className="banner warn" role="alert">
            <strong>Online-Modus nicht eingerichtet</strong>
            <span>
              Für Online-Spiele braucht diese Installation ein Supabase-Backend (VITE_SUPABASE_URL und
              VITE_SUPABASE_ANON_KEY). Die lokalen Spielmodi funktionieren trotzdem.
            </span>
          </div>
        )}
        {isOnlineConfigured && !isOnline && (
          <div className="banner warn" role="alert">
            <strong>Keine Internetverbindung</strong>
            <span>Der Online-Modus braucht eine Internetverbindung. Lokal könnt ihr jederzeit offline spielen.</span>
          </div>
        )}
        {ended && (
          <div className="banner warn" role="alert">
            <strong>Lobby beendet</strong>
            <span>{ended}</span>
            <button type="button" className="banner-action" onClick={online.clearEnded}>
              OK
            </button>
          </div>
        )}
        {session && !blocked && (
          <div className="banner">
            <strong>Du bist noch in einer Lobby</strong>
            <span>
              Code {formatCode(session.code)}
              {state ? ` · ${MODES[state.lobby.mode].name}` : ''}
            </span>
            <button type="button" className="banner-action" onClick={() => go(ROUTES.lobby)}>
              Zurück zur Lobby
            </button>
          </div>
        )}
        <ChoiceCard
          icon={<IconCreate />}
          name="Lobby erstellen"
          desc="Du bist Host, wählst den Spielmodus und lädst Freunde ein."
          onClick={() => go(ROUTES.createName)}
          disabled={blocked}
        />
        <ChoiceCard
          icon={<IconJoin />}
          name="Lobby beitreten"
          desc="Gib den sechsstelligen Code deiner Freunde ein."
          onClick={() => go(ROUTES.joinName)}
          disabled={blocked}
        />
        <p className="note">Spielen ohne Benutzerkonto. Lobbys sind privat.</p>
      </div>
      <Dock>
        <DockBack onClick={() => back(ROUTES.play)} />
      </Dock>
    </Screen>
  );
}
