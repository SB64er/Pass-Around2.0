/** Icons und Marke 1:1 aus dem Prototyp (statisches SVG-Markup). */
import { esc, html, raw, type Html } from './html';

const P: Record<string, string> = {
  back: '<path d="M15 5l-7 7 7 7"/>', chev: '<path d="M9 5l7 7-7 7"/>', bell: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4z"/><path d="M10 20a2 2 0 004 0"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>', play: '<path d="M7 4l13 8-13 8z"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  cards: '<rect x="3" y="6" width="12" height="15" rx="2"/><path d="M8 3h11a2 2 0 012 2v13"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  home: '<path d="M3 11l9-8 9 8v10H3z"/><path d="M9 21v-6h6v6"/>', plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V4h12"/>',
  share: '<path d="M12 3v13M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>', micoff: '<path d="M3 3l18 18"/><path d="M9 9v2a3 3 0 005 2M15 10V6a3 3 0 00-6 0"/><path d="M5 11a7 7 0 0011 5.5M19 11a7 7 0 01-.5 2.5"/>',
  menu: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>', crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
  link: '<path d="M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1"/><path d="M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1"/>', sync: '<path d="M20 11a8 8 0 00-14-5L4 8M4 4v4h4M4 13a8 8 0 0014 5l2-2M20 20v-4h-4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  check: '<path d="M5 12l5 5L20 7"/>', dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V4h12M14 11v6M11 14h6"/>', move: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c.8-3.5 3.5-5 7-5s6.2 1.5 7 5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.5 0 4.3 1.2 5 4"/>',
  wifi: '<path d="M2 9a15 15 0 0120 0M5 12.5a10 10 0 0114 0M8.5 16a5 5 0 017 0"/><circle cx="12" cy="19" r="1"/>', flask: '<path d="M9 3h6M10 3v6L4 19a1.5 1.5 0 001.3 2h13.4a1.5 1.5 0 001.3-2L14 9V3"/>',
  door: '<path d="M14 3H5v18h9M10 12h11M17 8l4 4-4 4"/>', vol: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 010 6"/>',
  book: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 19V5"/>', download: '<path d="M12 3v13M7 11l5 5 5-5"/><path d="M5 21h14"/>',
};

export type IconName = keyof typeof P;
export const I = (n: string, c = ''): Html =>
  raw(`<svg class="${esc(c)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] ?? ''}</svg>`);

/** Marke: Blatt aus gefächerten Spielkarten. Farben nur aus festen Werten/CSS-Variablen. */
export function markSVG(o: { fill?: string; gap?: string; alt?: string; bg?: string; w?: number } = {}): Html {
  const fill = o.fill || 'var(--g)', gap = o.gap || 'var(--bg)', alt = o.alt || fill;
  const cards: [number, number][] = [[-92, 0.36], [92, 0.36], [-58, 0.64], [58, 0.64], [-30, 0.84], [30, 0.84], [0, 1]];
  const px = 512, py = 742, L = 560;
  const parts = cards.map(([a, s]) => {
    const h = L * s, w = 108 * (0.7 + 0.3 * s);
    const f = Math.abs(a) === 30 || Math.abs(a) === 92 ? alt : fill;
    return `<rect transform="rotate(${a} ${px} ${py})" x="${(px - w / 2).toFixed(1)}" y="${(py - h).toFixed(1)}" width="${w.toFixed(1)}" height="${(h + 24).toFixed(1)}" rx="${(w * 0.24).toFixed(1)}" style="fill:${f};stroke:${gap};stroke-width:22"/>`;
  }).join('');
  const pip = `<path d="M512 ${py - L + 52}l24 34-24 34-24-34z" style="fill:${gap}"/>`;
  return raw(`<svg class="mark" viewBox="0 0 1024 1024" ${o.w ? `style="width:${o.w}px;height:${o.w}px"` : ''} aria-hidden="true">${o.bg ? `<rect width="1024" height="1024" style="fill:${o.bg}"/>` : ''}${parts}${pip}<rect x="493" y="${py - 40}" width="38" height="178" rx="19" style="fill:${fill}"/></svg>`);
}
export const appIcon = (px: number): Html =>
  html`<div class="appicon" style="width:${px}px;height:${px}px">${markSVG({ bg: '#000', fill: '#3fd97f', alt: '#2bb866', gap: '#000' })}</div>`;
export const WM = raw(`<h1 class="wm">pass<br><span>around</span></h1>`);

/* Avatare: 0 = Initiale, 1–11 = Symbole */
export const AVG = ['', '<path d="M12 21v-7M12 14V3M12 14C10 10 7 8 3.5 8.5M12 14c2-4 5-6 8.5-5.5M12 14c-3 .5-6 2.5-8 5M12 14c3 .5 6 2.5 8 5"/>', '<rect x="4" y="6" width="11" height="15" rx="2"/><path d="M9 3h9a2 2 0 012 2v12"/>', '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>', '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>', '<circle cx="12" cy="12" r="5"/><path d="M3.5 16.5c1.5 2 17-4.5 17-9"/>', '<path d="M2 12c3-4 5-4 8 0s5 4 8 0 3-3 4-2M2 17c3-4 5-4 8 0s5 4 8 0"/>', '<path d="M7 18h10a4 4 0 000-8 6 6 0 00-11.5 1.5A3.5 3.5 0 007 18z"/>', '<path d="M12 3c1 4 5 6 5 11a5 5 0 01-10 0c0-3 2-4 2-7 2 1 3 3 3 5"/>', '<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="16" r="2"/>', '<path d="M3 19l6-10 4 6 3-4 5 8z"/>', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>'];
export function avGlyph(name: string, av: number | null | undefined): Html {
  const i = (((av ?? 0) % 12) + 12) % 12;
  return i === 0
    ? html`${(name || '?').trim().slice(0, 1).toUpperCase()}`
    : raw(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${AVG[i]}</svg>`);
}
export const avHTML = (name: string, av: number | null | undefined, cls = '', status?: string): Html =>
  html`<span class="av ${cls}">${avGlyph(name, av)}${status ? html`<span class="dot ${status}"></span>` : ''}</span>`;
