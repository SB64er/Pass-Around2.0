import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ConfirmDialog, Toast } from './components/Overlays';
import { UpdatePrompt } from './components/UpdatePrompt';
import { ROUTES } from './config/modes';
import { useViewportHeight } from './lib/useViewport';
import { isOnlineConfigured } from './online/client';
import { OnlineSync } from './online/OnlineSync';
import CardEdit from './screens/cards/CardEdit';
import Cards from './screens/cards/Cards';
import Home from './screens/Home';
import BestPlayers from './screens/local/BestPlayers';
import BestRanking from './screens/local/BestRanking';
import BestWinner from './screens/local/BestWinner';
import LocalGame from './screens/local/LocalGame';
import LocalModes from './screens/local/LocalModes';
import CreateCode from './screens/online/CreateCode';
import CreateMode from './screens/online/CreateMode';
import CreateName from './screens/online/CreateName';
import JoinCode from './screens/online/JoinCode';
import JoinName from './screens/online/JoinName';
import Lobby from './screens/online/Lobby';
import Online from './screens/online/Online';
import Play from './screens/Play';
import Info from './screens/settings/Info';
import Settings from './screens/settings/Settings';

/** Online-Bildschirme nur, wenn das Backend konfiguriert ist. */
function RequireOnline({ children }: { children: ReactNode }) {
  return isOnlineConfigured ? <>{children}</> : <Navigate to={ROUTES.online} replace />;
}

export default function App() {
  useViewportHeight();
  const location = useLocation();
  return (
    <>
      {/* key = Pfad → jeder Bildschirm bekommt den Einblend-Übergang */}
      <Routes location={location} key={location.pathname}>
        <Route path={ROUTES.home} element={<Home />} />
        <Route path={ROUTES.play} element={<Play />} />
        <Route path={ROUTES.local} element={<LocalModes />} />
        <Route path={ROUTES.localOne} element={<LocalGame mode="one" />} />
        <Route path={ROUTES.localWild} element={<LocalGame mode="wild" />} />
        <Route path={ROUTES.bestPlayers} element={<BestPlayers />} />
        <Route path={ROUTES.bestGame} element={<LocalGame mode="best" />} />
        <Route path={ROUTES.bestWinner} element={<BestWinner />} />
        <Route path={ROUTES.bestRanking} element={<BestRanking />} />
        <Route path={ROUTES.online} element={<Online />} />
        <Route path={ROUTES.createName} element={<RequireOnline><CreateName /></RequireOnline>} />
        <Route path={ROUTES.createMode} element={<RequireOnline><CreateMode /></RequireOnline>} />
        <Route path={ROUTES.createCode} element={<RequireOnline><CreateCode /></RequireOnline>} />
        <Route path={ROUTES.joinName} element={<RequireOnline><JoinName /></RequireOnline>} />
        <Route path={ROUTES.joinCode} element={<RequireOnline><JoinCode /></RequireOnline>} />
        <Route path={ROUTES.lobby} element={<RequireOnline><Lobby /></RequireOnline>} />
        <Route path={ROUTES.cards} element={<Cards />} />
        <Route path={ROUTES.cardNew} element={<CardEdit />} />
        <Route path="/karten/:id" element={<CardEdit />} />
        <Route path={ROUTES.settings} element={<Settings />} />
        <Route path="/einstellungen/:topic" element={<Info />} />
        <Route path="*" element={<Navigate to={ROUTES.home} replace />} />
      </Routes>
      <OnlineSync />
      <ConfirmDialog />
      <Toast />
      <UpdatePrompt />
    </>
  );
}
