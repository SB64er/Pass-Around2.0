/**
 * Volle Bildschirmhöhe auf dem iPhone.
 *
 * Als Web-App auf dem Home-Bildschirm (Statusleiste «black-translucent») meldet iOS teils eine
 * Höhe, die um die Statusleiste zu klein ist – unten bleibt dann ein schwarzer Streifen.
 * Erkennt genau diesen Fall (Differenz zur Bildschirmhöhe in Grösse der Statusleiste, keine
 * Tastatur offen) und setzt die App-Höhe auf die tatsächliche Bildschirmhöhe. In allen anderen
 * Fällen bleibt das normale responsive Layout (100 %) aktiv.
 */
export function fitViewport(): void {
  const root = document.documentElement;
  const update = (): void => {
    const standalone =
      (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
    const portrait = window.innerHeight >= window.innerWidth;
    const screenH = portrait ? Math.max(screen.height, screen.width) : Math.min(screen.height, screen.width);
    const gap = screenH - window.innerHeight;
    const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;
    if (standalone && !typing && gap > 0 && gap <= 80) root.style.setProperty('--app-h', screenH + 'px');
    else root.style.removeProperty('--app-h');
  };
  update();
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', () => setTimeout(update, 300));
  document.addEventListener('focusin', update);
  document.addEventListener('focusout', () => setTimeout(update, 50));
}
