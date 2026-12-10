import { useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Dock, DockBack, DockPrimary } from '../../components/Dock';
import { IconDelete } from '../../components/Icons';
import { Screen, TitleBlock } from '../../components/Screen';
import { LIMITS } from '../../config/app';
import { ROUTES } from '../../config/modes';
import { cleanName } from '../../game/players';
import { fx } from '../../lib/feedback';
import { useNav } from '../../lib/nav';
import { toOnlineError } from '../../online/errors';
import { online, useOnlineName } from '../../online/store';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

export default function JoinCode() {
  const [params] = useSearchParams();
  const name = useOnlineName();
  const { go, back } = useNav();
  const [code, setCode] = useState((params.get('code') ?? '').replace(/\D/g, '').slice(0, LIMITS.lobbyCodeLength));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const press = (k: string) => {
    fx();
    setError(null);
    setCode((v) => (k === 'del' ? v.slice(0, -1) : v.length < LIMITS.lobbyCodeLength ? v + k : v));
  };

  // Physische Tastatur (Desktop) unterstützen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter') void join();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!cleanName(name)) return <Navigate to={params.get('code') ? `${ROUTES.joinName}?code=${params.get('code')}` : ROUTES.joinName} replace />;

  async function join() {
    if (code.length !== LIMITS.lobbyCodeLength || busy) return;
    setBusy(true);
    setError(null);
    try {
      await online.check(code);
      await online.join(code, cleanName(name));
      fx('success');
      go(ROUTES.lobby, { replace: true, silent: true });
    } catch (e) {
      setError(toOnlineError(e).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen label="Lobby-Code eingeben">
      <TitleBlock eyebrow="Lobby beitreten · 2 von 2" title="Lobby-Code" />
      <div className="scroll" style={{ paddingTop: 8, gap: 22, paddingBottom: 'calc(130px + var(--safe-bottom))' }}>
        <div
          className={`code-tiles ${error ? 'error' : ''}`}
          role="textbox"
          aria-label={`Lobby-Code: ${code || 'leer'}`}
          aria-invalid={!!error}
        >
          {Array.from({ length: LIMITS.lobbyCodeLength }, (_, i) => (
            <span key={i} className={`code-tile input ${i === 3 ? 'gap' : ''} ${i === code.length ? 'active' : ''}`}>
              {code.charAt(i)}
            </span>
          ))}
        </div>
        {error && (
          <p className="error-note" role="alert" style={{ textAlign: 'center' }}>
            {error}
          </p>
        )}
        <div className="keypad">
          {KEYS.map((k, i) =>
            k === '' ? (
              <span key={i} />
            ) : k === 'del' ? (
              <button type="button" key={i} className="key del" aria-label="Ziffer löschen" onClick={() => press('del')}>
                <IconDelete />
              </button>
            ) : (
              <button type="button" key={i} className="key" onClick={() => press(k)}>
                {k}
              </button>
            ),
          )}
        </div>
      </div>
      <Dock>
        <DockBack onClick={() => back(ROUTES.joinName)} />
        <DockPrimary onClick={join} loading={busy} disabled={code.length !== LIMITS.lobbyCodeLength}>
          {busy ? 'Prüfe Code …' : 'Beitreten'}
        </DockPrimary>
      </Dock>
    </Screen>
  );
}
