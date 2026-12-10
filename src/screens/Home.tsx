import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { IconCards, IconPlay, IconSliders } from '../components/Icons';
import { Screen } from '../components/Screen';
import { ROUTES } from '../config/modes';
import { useNav } from '../lib/nav';
import { endLocalGame } from '../store/localGame';

export default function Home() {
  const { go } = useNav();
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if ((location.state as { endLocalGame?: boolean } | null)?.endLocalGame) {
      endLocalGame();
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);
  return (
    <Screen label="Startseite">
      <div className="haze one" aria-hidden="true" />
      <div className="haze two" aria-hidden="true" />
      <div className="home">
        <div className="home-hero">
          <Logo size={128} />
          <h1 className="home-title">Pass Around</h1>
        </div>
        <div className="home-actions">
          <button type="button" className="home-play" onClick={() => go(ROUTES.play)}>
            <IconPlay />
            Spielen
          </button>
          <div className="home-grid">
            <button type="button" className="home-tile glass" onClick={() => go(ROUTES.cards)}>
              <span className="icon-chip accent">
                <IconCards />
              </span>
              <span className="label-text">Kartenverwaltung</span>
            </button>
            <button type="button" className="home-tile glass" onClick={() => go(ROUTES.settings)}>
              <span className="icon-chip">
                <IconSliders />
              </span>
              <span className="label-text">Einstellungen</span>
            </button>
          </div>
        </div>
      </div>
    </Screen>
  );
}
