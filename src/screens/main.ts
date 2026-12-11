/** Anmeldung und Startseite. */
import { html } from '../core/html';
import { I, WM, appIcon, avHTML, markSVG } from '../core/icons';
import { t } from '../core/i18n';
import { fx } from '../core/fx';
import { A, S, go, reset, setErr, toast, val } from '../core/ui';
import { allDecks, deviceAccounts, isLocalOnly, login, me, switchAccount, unread } from '../state/app';
import { backendConfigured } from '../online/client';
import { LIMITS } from '../config';
import { lobbyBadge } from '../online/lobby';
import { errorText } from '../online/errors';

S.login = () => {
  const known = deviceAccounts().slice(-4).reverse();
  return html`<div class="login">${appIcon(112)}${WM}
 <input class="inp" id="lgName" maxlength="${LIMITS.playerName}" placeholder="Dein Spielername" autocomplete="nickname" enterkeyhint="go" aria-label="${t('Spielername')}" data-enter="login">
 <div class="err" id="lgErr" style="margin:6px 0 0" role="alert"></div>
 ${known.length ? html`<div style="width:100%;text-align:left;margin-top:18px"><div class="lbl">Auf diesem Gerät</div><div class="grp">${known.map((a) => html`<button class="row tap" data-a="loginId" data-v="${a.id}">${avHTML(a.name, a.avatar)}<span class="tx t1">${a.name}</span>${I('chev', 'chev')}</button>`)}</div></div>` : ''}
 </div><div class="foot" style="flex-direction:column;gap:4px"><button class="btn pri" data-a="login">Los geht’s</button><p class="hint" style="text-align:center;margin:6px 0 0">${backendConfigured() ? 'Dein Konto ist an dieses Gerät gebunden. Für die erste Anmeldung brauchst du Internet.' : 'Dein Spielername und deine Decks bleiben nur auf diesem Gerät. Funktioniert auch offline.'}</p></div>`;
};
A.login = async () => {
  const n = val('#lgName');
  if (n.length < 2) return setErr('#lgErr', 'Bitte mindestens 2 Zeichen eingeben.');
  if (!/^[\p{L}\p{N} _.-]+$/u.test(n)) return setErr('#lgErr', 'Nur Buchstaben, Zahlen, Leerzeichen und _ . - erlaubt.');
  try {
    await login(n);
  } catch (e) {
    return setErr('#lgErr', errorText(e));
  }
  fx('ok');
  reset([{ n: 'home' }], 'up');
};
A.loginId = async (id) => {
  await switchAccount(id);
  fx('ok');
  reset([{ n: 'home' }], 'up');
};

S.home = () => {
  if (!me) return S.login({});
  const u = unread();
  const n = allDecks().filter((d) => d.on).length;
  return html`<div class="hhead">${markSVG({ w: 30 })}<span style="flex:1"></span>
${isLocalOnly() ? '' : html`<button class="ib" data-a="nav" data-v="notifs" aria-label="${t('Benachrichtigungen')}" style="color:var(--ink)">${I('bell')}${u ? html`<span class="badge">${u > 9 ? '9+' : u}</span>` : ''}</button>`}
 <button class="ib" data-a="nav" data-v="profile" aria-label="${t('Profil')}">${avHTML(me.name, me.avatar, 'sm me')}</button></div>
 <div class="hbody">${WM}
  <button class="tile play" data-a="nav" data-v="modes"><span class="mk">${markSVG({ fill: 'currentColor', gap: 'var(--g)' })}</span><span class="ic">${I('play')}</span><span><b>${t('Spielen')}</b><small>Ein iPhone für die ganze Runde</small></span></button>
  ${isLocalOnly() ? '' : html`<button class="tile on" data-a="nav" data-v="online"${lobbyBadge() ? html` style="box-shadow:inset 0 0 0 2px var(--g)"` : ''}><span class="ic">${I('globe')}</span><span><b>${t('Online')}</b><small>${lobbyBadge() || 'Private Lobby · jeder mit eigenem Handy'}</small></span></button>`}
  <div class="g2">
   <button class="tile half" data-a="nav" data-v="cards"><span class="ic">${I('cards')}</span><span><b>${t('Karten')}</b><small>${n} Decks aktiv</small></span></button>
   <button class="tile half" data-a="nav" data-v="settings"><span class="ic">${I('gear')}</span><span><b>${t('Einstellung')}</b><small>Decks · Look · Sound</small></span></button>
  </div></div>`;
};
A.nav = (v) => {
  fx();
  go(v);
};
A.goHome = () => {
  fx();
  reset([{ n: 'home' }]);
};
A.home = A.goHome;
A.copy = async (v) => {
  try {
    await navigator.clipboard.writeText(v);
    toast('Kopiert: ' + v);
    fx('ok');
  } catch {
    toast('Kopieren nicht möglich – bitte manuell abschreiben: ' + v);
  }
};
