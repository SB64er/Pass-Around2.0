/**
 * Navigation, Bildschirme, Sheets, Dialoge und Toasts – Verhalten wie im Prototyp
 * (Push-/Pop-Animationen, grosse Titel, Bottom Sheets, iOS-Dialoge).
 *
 * Bildschirme (S) liefern sicheres Markup (html``), Aktionen (A) werden per
 * Ereignis-Delegation über data-a/data-v ausgelöst. Gibt eine Aktion ein Promise zurück,
 * zeigt der auslösende Button einen Ladezustand; Fehler erscheinen als verständlicher Toast.
 */
import { html, esc, type Html } from './html';
import { I } from './icons';
import { t } from './i18n';
import { fx } from './fx';
import { errorText } from '../online/errors';

export type Params = Record<string, unknown>;
export interface Route {
  n: string;
  p: Params;
}
export type Screen = (p: Params) => Html;
export type Action = (v: string, el: HTMLElement) => unknown;

export const S: Record<string, Screen> = {};
export const A: Record<string, Action> = {};
/** Teilbereiche, die bei Live-Updates ohne Neuaufbau aktualisiert werden (Eingaben bleiben erhalten). */
export const LIVE: Record<string, () => Html> = {};
/** Bildschirme, bei denen die System-Zurück-Geste eine Aktion statt Navigation auslöst. */
export const GUARD: Record<string, string> = {};
/** Bildschirme, die bei Server-Ereignissen automatisch neu gezeichnet werden. */
export const LIVE_SCREENS = new Set<string>();

let ROUTE: Route[] = [];
export const cur = (): Route => ROUTE[ROUTE.length - 1] ?? { n: '', p: {} };
export const stack = (): readonly Route[] => ROUTE;

const $ = <T extends HTMLElement = HTMLElement>(s: string): T | null => document.querySelector<T>(s);
export const q = $;
export const val = (sel: string): string => ($<HTMLInputElement | HTMLTextAreaElement>(sel)?.value ?? '').trim();
export const setErr = (sel: string, msg: string): void => {
  const el = $(sel);
  if (el) el.textContent = msg;
  if (msg) fx('err');
};

// ---------------------------------------------------------------------------
// Rendern
// ---------------------------------------------------------------------------
let netBanner: () => Html | '' = () => '';
export const setNetBanner = (fn: () => Html | ''): void => {
  netBanner = fn;
};

type Dir = 'none' | 'fwd' | 'back' | 'up';
export function render(dir: Dir = 'none'): void {
  const r = cur();
  const app = $('#app');
  if (!r.n || !app) return;
  app.querySelectorAll('.scr.old').forEach((x) => x.remove());
  const old = app.querySelector<HTMLElement>('.scr');
  const ob = old?.querySelector<HTMLElement>('.body');
  const sc = ob && dir === 'none' ? ob.scrollTop : 0;
  let markup: Html;
  try {
    const fn = S[r.n];
    if (!fn) throw new Error('Unbekannter Bildschirm');
    markup = fn(r.p);
  } catch (e) {
    console.error(e);
    markup = html`<div class="top"><span class="sp"></span><h2>Fehler</h2><span class="sp"></span></div><div class="body"><div class="empty">Dieser Bildschirm konnte nicht angezeigt werden.<br>${(e as Error).message}</div><button class="btn pri" data-a="goHome">Startseite</button></div>`;
  }
  const el = document.createElement('div');
  el.className = 'scr' + (dir === 'none' ? '' : ' ' + dir);
  el.innerHTML = markup.s;
  const banner = netBanner();
  if (banner) el.insertAdjacentHTML('afterbegin', banner.s);
  const tp = el.querySelector<HTMLElement>('.top[data-lt]'), bd = el.querySelector<HTMLElement>('.body');
  if (tp && bd) {
    const h = document.createElement('h1');
    h.className = 'lt-h';
    h.textContent = tp.dataset.lt ?? '';
    bd.prepend(h);
  }
  if (old) {
    if (dir === 'fwd' || dir === 'back') {
      old.classList.add('old', dir + '-out');
      old.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
      old.querySelectorAll('[data-live]').forEach((x) => x.removeAttribute('data-live'));
      setTimeout(() => old.remove(), 440);
    } else old.remove();
  }
  app.appendChild(el);
  if (bd && sc) {
    bd.scrollTop = sc;
    navScroll(bd);
  }
  if (SHEET) drawOv();
}
function navScroll(b: HTMLElement): void {
  const tp = b.parentElement?.querySelector('.top');
  if (tp) tp.classList.toggle('sc', b.scrollTop > (tp.classList.contains('lt') ? 44 : 4));
}
document.addEventListener('scroll', (e) => {
  const b = e.target as HTMLElement;
  if (b?.classList?.contains('body')) navScroll(b);
}, true);

/** Live-Aktualisierung (Server-Ereignisse) ohne Eingabefelder zu zerstören. */
export function refresh(): void {
  if (!LIVE_SCREENS.has(cur().n)) return;
  const ae = document.activeElement as HTMLElement | null;
  if (ae && (ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT') && ae.closest('.scr:not(.old)')) {
    document.querySelectorAll<HTMLElement>('.scr:not(.old) [data-live]').forEach((el) => {
      const f = LIVE[el.dataset.live ?? ''];
      if (f) el.innerHTML = f().s;
    });
  } else render('none');
  if (SHEET) drawOv();
}

// ---------------------------------------------------------------------------
// Navigation (mit Browser-Verlauf: Zurück-Geste/-Taste funktioniert)
// ---------------------------------------------------------------------------
export function go(n: string, p: Params = {}): void {
  ROUTE.push({ n, p });
  history.pushState({ pa: ROUTE.length }, '');
  render('fwd');
}
let skipGuard = false;
/** Zurück (wie System-Zurück). force: ohne Rückfrage des Bildschirms (GUARD). */
export function back(force = false): void {
  if (ROUTE.length > 1) {
    skipGuard = force;
    history.back();
  }
}
function doBack(): void {
  if (ROUTE.length > 1) ROUTE.pop();
  render('back');
}
export function reset(routes: { n: string; p?: Params }[], dir: Dir = 'back'): void {
  ROUTE = routes.map((r) => ({ n: r.n, p: r.p ?? {} }));
  history.replaceState({ pa: ROUTE.length }, '');
  render(dir);
}
export const goHome = (): void => reset([{ n: 'home' }]);
export function swap(n: string, p: Params = {}, dir: Dir = 'fwd'): void {
  ROUTE[ROUTE.length - 1] = { n, p };
  render(dir);
}
window.addEventListener('popstate', () => {
  if (DLG) {
    if (DLG.cancelable !== false) closeDlg();
    history.pushState({ pa: ROUTE.length }, '');
    return;
  }
  if (SHEET) {
    closeSheet();
    history.pushState({ pa: ROUTE.length }, '');
    return;
  }
  const g = skipGuard ? '' : GUARD[cur().n];
  skipGuard = false;
  if (g && A[g]) {
    history.pushState({ pa: ROUTE.length }, '');
    void A[g]('', document.body);
    return;
  }
  if (ROUTE.length > 1) doBack();
});

export const top = (title: string, o: { noBack?: boolean; backAct?: string; homeIcon?: boolean; small?: boolean; right?: Html } = {}): Html => {
  const lg = !o.noBack && o.backAct !== 'closeSheet' && !o.small;
  return html`<div class="top${lg ? ' lt' : ''}"${lg ? html` data-lt="${title}"` : ''}>${o.noBack ? html`<span class="sp"></span>` : html`<button class="ib" data-a="${o.backAct || 'back'}" aria-label="Zurück">${I(o.homeIcon ? 'home' : 'back')}</button>`}<h2>${title}</h2>${o.right || html`<span class="sp"></span>`}</div>`;
};

// ---------------------------------------------------------------------------
// Toast, Sheets, Dialoge
// ---------------------------------------------------------------------------
let toastT: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string, bad = false): void {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('bad', bad);
  el.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('on'), bad ? 3200 : 2200);
}

interface SheetState {
  fn: (arg: unknown) => Html;
  arg: unknown;
  k: string;
}
export interface DlgBtn {
  label: string;
  cls?: string;
  /** false zurückgeben, um den Dialog offen zu lassen */
  fn?: () => unknown;
}
interface DlgState {
  title: string;
  text?: string;
  body?: Html;
  btns: DlgBtn[];
  cancelable?: boolean;
  onClose?: () => void;
}
let SHEET: SheetState | null = null;
let DLG: DlgState | null = null;
let sheetSeq = 0;

export function drawOv(): void {
  const ov = $('#ov');
  if (!ov) return;
  const sh = ov.querySelector<HTMLElement>('.sheet');
  if (SHEET && !DLG && sh && sh.dataset.k === SHEET.k && !ov.querySelector('.dlg')) {
    const c = sh.querySelector<HTMLElement>('.shc');
    const ae = document.activeElement as HTMLElement | null;
    // Eingabefelder im Sheet nicht zerstören, solange sie bearbeitet werden
    if (c && !(ae && c.contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA'))) c.innerHTML = SHEET.fn(SHEET.arg).s;
    return;
  }
  let h = html``;
  if (SHEET) h = html`<div class="veil" data-a="closeSheet"></div><div class="sheet" role="dialog" aria-modal="true" data-k="${SHEET.k}"><div class="grab"></div><div class="shc">${SHEET.fn(SHEET.arg)}</div></div>`;
  if (DLG) h = html`${h}<div class="veil" ${DLG.cancelable === false ? '' : html`data-a="closeDlg"`}></div><div class="dlg" role="alertdialog" aria-modal="true"><h3>${DLG.title}</h3><p>${DLG.body ?? DLG.text ?? ''}</p><div class="acts">${DLG.btns.map((b, i) => html`<button class="btn ${b.cls || ''}" data-a="dlgBtn" data-v="${i}">${b.label}</button>`)}</div></div>`;
  ov.innerHTML = h.s;
}
export function sheet<T>(fn: (arg: T) => Html, arg?: T): void {
  SHEET = { fn: fn as (a: unknown) => Html, arg, k: 's' + ++sheetSeq };
  drawOv();
}
export const sheetOpen = (): boolean => !!SHEET;
export function closeSheet(): void {
  SHEET = null;
  drawOv();
}
export function dialog(o: DlgState): void {
  DLG = o;
  drawOv();
}
export const dialogOpen = (): boolean => !!DLG;
function closeDlg(): void {
  const d = DLG;
  DLG = null;
  drawOv();
  d?.onClose?.();
}
export function confirmD(title: string, text: string, okLabel: string, fn: () => unknown, danger = true): void {
  dialog({ title, text, btns: [{ label: t('Abbrechen') }, { label: okLabel, cls: danger ? 'dan' : 'pri', fn }] });
}

// ---------------------------------------------------------------------------
// Aktionen: Ereignis-Delegation, Ladezustand, Fehlerbehandlung
// ---------------------------------------------------------------------------
export async function runAction(fn: () => unknown, el?: HTMLElement | null): Promise<unknown> {
  let r: unknown;
  try {
    r = fn();
    if (r instanceof Promise) {
      el?.classList.add('busy');
      el?.setAttribute('aria-busy', 'true');
      r = await r;
    }
  } catch (e) {
    console.warn(e);
    toast(errorText(e), true);
    fx('err');
    r = false;
  } finally {
    el?.classList.remove('busy');
    el?.removeAttribute('aria-busy');
  }
  return r;
}

let dlgBusy = false;
document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
  if (!el || (el as HTMLButtonElement).disabled || el.classList.contains('busy')) return;
  if (el.closest('.scr.old')) return;
  const a = el.dataset.a ?? '';
  if (a === 'back') return GUARD[cur().n] && A[GUARD[cur().n]] ? void runAction(() => A[GUARD[cur().n]]('', el), el) : back();
  if (a === 'closeSheet') return closeSheet();
  if (a === 'closeDlg') return closeDlg();
  if (a === 'dlgBtn') {
    if (!DLG || dlgBusy) return;
    const d = DLG, b = d.btns[Number(el.dataset.v)];
    dlgBusy = true;
    void runAction(() => (b.fn ? b.fn() : undefined), el).then((r) => {
      dlgBusy = false;
      if (r !== false && DLG === d) {
        DLG = null;
        drawOv();
        d.onClose?.();
      }
    });
    return;
  }
  const fn = A[a];
  if (fn) {
    e.preventDefault();
    void runAction(() => fn(el.dataset.v ?? '', el), el);
  }
});

/** Eingaben (data-inp) */
export const INPUT: Record<string, (v: string, el: HTMLInputElement | HTMLTextAreaElement) => void> = {};
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  const k = el.dataset?.inp;
  if (k && INPUT[k]) INPUT[k](el.value, el);
});

/** Enter-Taste: data-enter="aktion" auf dem Eingabefeld */
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
  const el = e.target as HTMLElement;
  const a = el.dataset?.enter;
  if (a && A[a]) {
    e.preventDefault();
    const btn = el.closest('.scr,.sheet,.dlg')?.querySelector<HTMLElement>(`[data-a="${a}"]`) ?? null;
    if (btn?.classList.contains('busy')) return;
    void runAction(() => A[a](btn?.dataset.v ?? '', btn ?? el), btn);
  }
});

export { esc };
