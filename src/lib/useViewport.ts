import { useEffect } from 'react';

/**
 * Setzt --app-height auf die sichtbare Höhe (visualViewport). So bleibt die
 * untere Bedienleiste über der Bildschirmtastatur sichtbar (v. a. iOS Safari).
 */
export function useViewportHeight() {
  useEffect(() => {
    const vv = window.visualViewport;
    const set = () => {
      const h = vv ? vv.height : window.innerHeight;
      document.documentElement.style.setProperty('--app-height', `${Math.round(h)}px`);
      if (vv && vv.offsetTop) window.scrollTo(0, 0);
    };
    set();
    vv?.addEventListener('resize', set);
    vv?.addEventListener('scroll', set);
    window.addEventListener('resize', set);
    window.addEventListener('orientationchange', set);
    return () => {
      vv?.removeEventListener('resize', set);
      vv?.removeEventListener('scroll', set);
      window.removeEventListener('resize', set);
      window.removeEventListener('orientationchange', set);
    };
  }, []);
}
