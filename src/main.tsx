import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, useNavigationType } from 'react-router-dom';
import '@fontsource-variable/inter';
import './styles/tokens.css';
import './styles/global.css';
import App from './App';
import { setNavDirection } from './lib/nav';
import { applyAppearance, settingsStore } from './store/settings';

applyAppearance(settingsStore.get().appearance);

/** Browser-Zurück (POP) animiert wie «Zurück». */
function PopDirection() {
  const type = useNavigationType();
  if (type === 'POP') setNavDirection(-1);
  return null;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <PopDirection />
      <App />
    </BrowserRouter>
  </StrictMode>,
);
