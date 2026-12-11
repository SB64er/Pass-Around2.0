/**
 * Markiert die App als Home-Bildschirm-Web-App (Klasse `standalone` auf <html>).
 * iOS meldet `display-mode: standalone` nicht immer zuverlässig, daher zusätzlich
 * `navigator.standalone`. Die eigentliche Korrektur steht in styles/app.css (WebKit-Bug 301108).
 */
export function fitViewport(): void {
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;
  document.documentElement.classList.toggle('standalone', standalone);
}
