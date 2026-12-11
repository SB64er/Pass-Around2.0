/** Einstellungen, Profil, Freunde, Benachrichtigungen. */
import { html, type Html } from '../core/html';
import { AVG, I, WM, appIcon, avGlyph, avHTML } from '../core/icons';
import { t } from '../core/i18n';
import { fx } from '../core/fx';
import { A, INPUT, S, closeSheet, confirmD, cur, dialog, go, q, render, reset, setErr, sheet, top, toast, val } from '../core/ui';
import {
  allDecks, deckById, deleteAccount, installIdForDeck, isLocalOnly, localPool, logout, me, notifCall, notifs, ownDecks, resetLocalData, saveSettings,
  setAllDecks, settings, social, socialCall, statsView, updateProfile, type UserBrief,
} from '../state/app';
import { rpc } from '../online/client';
import { errorText } from '../online/errors';
import { leaveCurrentLobby } from '../online/lobby';
import { LIMITS, NCAT, VERSION, type NotifCat } from '../config';
import { STANDARD_DECKS } from '../data/standardDecks';
import { deckRow, linkRow, tgRow } from './parts';
import { RULES_HTML, UPDATES_HTML } from './docs';

/* ============ EINSTELLUNGEN ============ */
S.settings = () => {
  const s = settings, ds = allDecks();
  return html`${top(t('Einstellungen'))}<div class="body">
 <div class="lbl">${t('Kartenauswahl')} · gilt für alle lokalen Spiele</div>
 <div class="grp">${linkRow('Decks für lokale Spiele', 'nav', 'localDecks', `${ds.filter((d) => d.on).length} von ${ds.length} Decks aktiv · ${localPool().length} Karten spielbar`, 'cards')}</div>
 <div class="lbl">${t('Sprache')}</div>
 <div class="seg" role="radiogroup">${[['de', 'Deutsch'], ['en', 'English']].map(([k, l]) => html`<button class="${s.lang === k ? 'on' : ''}" data-a="setLang" data-v="${k}" role="radio" aria-checked="${s.lang === k}">${l}</button>`)}</div>
 <p class="hint">Betrifft die Benutzeroberfläche. Karteninhalte bleiben in ihrer Originalsprache.</p>
 <div class="lbl">${t('Erscheinungsbild')}</div>
 <div class="seg" role="radiogroup">${[['light', 'Hell'], ['dark', 'Dunkel'], ['system', 'System']].map(([k, l]) => html`<button class="${s.theme === k ? 'on' : ''}" data-a="setTheme" data-v="${k}" role="radio" aria-checked="${s.theme === k}">${t(l)}</button>`)}</div>
 <div class="lbl">Feedback</div>
 <div class="grp">${tgRow(t('Haptisches Feedback'), s.haptic, 'setTg', 'haptic', 'Vibration, sofern vom Gerät unterstützt')}${tgRow(t('Soundeffekte'), s.sound, 'setTg', 'sound')}</div>
 ${isLocalOnly() ? '' : html`<div class="lbl">${t('Benachrichtigungen')} · nur innerhalb der App</div>
 <div class="grp">${(Object.entries(NCAT) as [NotifCat, string][]).map(([k, l]) => tgRow(l, s.notif[k], 'setNotif', k))}</div>`}
 <div class="lbl">Info</div>
 <div class="grp">${linkRow(t('Updates'), 'nav', 'updates', 'Neuerungen · nach Updates suchen', 'star')}${linkRow(t('Über Pass Around'), 'nav', 'about', 'Version ' + VERSION, 'info')}${linkRow(t('Spielregeln'), 'nav', 'rules', 'Regeln, Punktevergabe & Sonderfälle', 'book')}</div>
 <div class="lbl">Daten</div>
 <div class="grp"><button class="row tap" data-a="resetData" style="color:var(--bad)">${I('trash')}<span class="tx"><span class="t1">${t('Daten zurücksetzen')}</span><span class="t2" style="display:block">Lokale Einstellungen und Spieldaten – nicht das Benutzerkonto</span></span></button></div>
 </div>`;
};
S.localDecks = () => {
  const ds = allDecks();
  const groups: [string, string][] = [['std', 'Standarddecks'], ['own', 'Eigene Decks'], ['sdeckOwn', 'Eigene SDecks'], ['extra', 'Zusatzdecks'], ['sdeck', 'SDecks']];
  return html`${top(t('Kartenauswahl'))}<div class="body"><p class="hint">Diese Auswahl gilt global für One Card, Wild Cards und Best Answer (lokal) und ist mit «Meine Decks» identisch. Deaktivierte Einzelkarten werden ebenfalls ausgeschlossen. Online-Decks wählt der Host beim Erstellen der Lobby.</p>
 <div class="prog" style="margin:10px 0">${localPool().length} Karten spielbar</div>
 ${groups.map(([k, l]) => {
    const g = ds.filter((d) => d.kind === k);
    return g.length ? html`<div class="lbl">${l}</div><div class="grp">${g.map(deckRow)}</div>` : '';
  })}
 <div style="display:flex;gap:8px;margin-top:14px"><button class="btn sm" data-a="allDecks" data-v="1">Alle aktivieren</button><button class="btn sm" data-a="allDecks" data-v="0">Alle deaktivieren</button></div></div>`;
};
A.allDecks = (v) => {
  setAllDecks(v === '1');
  render();
};
A.setLang = async (k) => {
  await saveSettings({ lang: k as 'de' | 'en' });
  render();
};
A.setTheme = async (k) => {
  await saveSettings({ theme: k as 'light' | 'dark' | 'system' });
  render();
};
A.setTg = async (k) => {
  const key = k as 'haptic' | 'sound';
  await saveSettings({ [key]: !settings[key] });
  fx();
  render();
};
A.setNotif = async (k) => {
  const key = k as NotifCat;
  render();
  await saveSettings({ notif: { ...settings.notif, [key]: !settings.notif[key] } });
  render();
};
A.resetData = () =>
  confirmD('Lokale Daten zurücksetzen?', 'Einstellungen, Deck- und Kartenaktivierungen sowie laufende lokale Spiele werden zurückgesetzt. Konto, eigene Decks, installierte Decks, Freunde und Statistiken bleiben erhalten.', 'Zurücksetzen', async () => {
    await resetLocalData();
    toast('Lokale Daten zurückgesetzt');
    render();
  });

/* Updates: Service-Worker-Aktualisierung (siehe main.ts) */
let checkUpdate: (() => Promise<boolean>) | null = null;
export const setUpdateChecker = (fn: () => Promise<boolean>): void => {
  checkUpdate = fn;
};
S.updates = () => html`${top(t('Updates'))}<div class="body doc">${UPDATES_HTML}
 <div style="margin-top:22px"><button class="btn" style="width:100%" data-a="checkUpd">${I('sync')} Nach Updates suchen</button><p class="hint">Installierte Version: ${VERSION}. Updates werden automatisch geladen und beim nächsten Start aktiv.</p></div></div>`;
A.checkUpd = async () => {
  if (!checkUpdate) return toast('Updates werden in dieser Umgebung nicht unterstützt');
  const found = await checkUpdate();
  toast(found ? 'Update gefunden – wird installiert' : 'Du hast die neueste Version');
};
S.about = () => html`${top(t('Über Pass Around'))}<div class="body" style="text-align:center"><div style="display:flex;justify-content:center;margin:18px 0">${appIcon(128)}</div>${WM}<p class="hint" style="font-size:15px;margin-top:14px">Das Fragen- und Kartenspiel für gute Runden – lokal mit einem Handy oder online mit Freunden. Für Erwachsene (18+). Funktioniert auch ohne Konsum.</p>
 <div class="grp" style="text-align:left;margin-top:16px"><div class="row"><span class="tx t1">Version</span><span class="t2">${VERSION}</span></div><div class="row"><span class="tx t1">Standardkarten</span><span class="t2">${STANDARD_DECKS.reduce((n, d) => n + d.cards.length, 0)} in ${STANDARD_DECKS.length} Decks</span></div><div class="row"><span class="tx t1">Konto</span><span class="t2">An dieses Gerät gebunden</span></div></div>
 <p class="hint">${isLocalOnly() ? 'Diese Version läuft komplett auf deinem Gerät: Es werden keine Daten an einen Server gesendet. Keine Werbung, kein Tracking.' : 'Sprachchat wird direkt zwischen den Geräten übertragen und nie aufgezeichnet. Es gibt keine Push-Benachrichtigungen, keine Werbung und keinen gespeicherten Spielverlauf.'}</p></div>`;
S.rules = () => html`${top(t('Spielregeln'))}<div class="body doc">${RULES_HTML}</div>`;

/* ============ PROFIL ============ */
S.profile = () => {
  if (!me) return html``;
  const st = statsView(), own = ownDecks();
  const cardsN = own.reduce((n, d) => n + d.cards.length, 0);
  return html`${top(t('Profil'))}<div class="body"><div style="display:flex;flex-direction:column;align-items:center;gap:10px;margin:6px 0 18px">
 <button data-a="pickAv" style="border:0;background:none;cursor:pointer;padding:0" aria-label="Avatar ändern">${avHTML(me.name, me.avatar, 'lg me')}</button>
 <h1 style="font:800 28px/1.1 var(--br)">${me.name}</h1><div style="display:flex;gap:8px"><button class="btn sm" data-a="pickAv">Avatar</button><button class="btn sm" data-a="renameMe">Name ändern</button></div></div>
 <div class="lbl">${t('Statistiken')}</div>
 <div class="g2">${((isLocalOnly() ? [[st.rounds, 'Gespielte Runden'], [cardsN, 'Eigene Karten'], [own.length, 'Eigene Decks']] : [[st.online, 'Online-Spiele'], [st.rounds, 'Gespielte Runden'], [st.baWins, 'Best-Answer-Siege'], [st.points, 'Gesammelte Punkte'], [cardsN, 'Eigene Karten'], [own.length, 'Eigene Decks']]) as [number, string][]).map(([v, l]) => html`<div class="stat"><b>${v}</b><span>${l}</span></div>`)}</div>
 ${isLocalOnly() ? '' : html`<div class="lbl">${t('Beste Antwort')}</div>`}
 ${me.best
    ? html`<div class="best"><div class="qx">${me.best.q}</div><p>«${me.best.a}»</p><div class="pill" style="margin-top:12px;background:rgba(4,20,11,.12);color:var(--gI)">${I('star')} ${me.best.votes} ${me.best.votes === 1 ? 'Stimme' : 'Stimmen'}</div></div>`
    : isLocalOnly() ? '' : html`<div class="ans"><p class="hint" style="margin:0">Gewinne eine Runde in Best Answer Online – deine stärkste Siegerantwort erscheint hier.</p></div>`}
 <div class="lbl">Konto</div>
 <div class="grp">${isLocalOnly() ? '' : linkRow(t('Freunde'), 'nav', 'friends', `${social.friends.length} Freunde${social.incoming.length ? ` · ${social.incoming.length} Anfrage${social.incoming.length > 1 ? 'n' : ''}` : ''}`, 'users')}
 <button class="row tap" data-a="logout">${I('door')}<span class="tx t1">${t('Abmelden')}</span></button>
 <button class="row tap" data-a="delAcc" style="color:var(--bad)">${I('trash')}<span class="tx t1">Benutzerkonto löschen</span></button></div>
 <p class="hint">Dein Konto ist an dieses Gerät gebunden (Anmeldung per Spielername, ohne Passwort). Nach dem Abmelden kannst du es auf diesem Gerät wieder auswählen.</p></div>`;
};
A.pickAv = () => {
  if (!me) return;
  sheet(() => html`${top('Avatar wählen', { backAct: 'closeSheet' })}<div class="body"><div class="avpick">${AVG.map((_, i) => html`<button class="${me!.avatar === i ? 'on' : ''}" data-a="setAv" data-v="${i}" aria-label="Avatar ${i + 1}">${avGlyph(me!.name, i)}</button>`)}</div></div>`);
};
A.setAv = async (i) => {
  await updateProfile(null, Number(i));
  closeSheet();
  render();
};
A.renameMe = () =>
  sheet(() => html`${top('Spielername ändern', { backAct: 'closeSheet' })}<div class="body"><input class="inp" id="meName" maxlength="${LIMITS.playerName}" value="${me?.name ?? ''}" data-enter="doRenameMe"><div class="err" id="meErr" role="alert"></div><button class="btn pri" style="width:100%;margin-top:8px" data-a="doRenameMe">${t('Speichern')}</button></div>`);
A.doRenameMe = async () => {
  const n = val('#meName').replace(/\s+/g, ' ');
  if (n.length < 2) return setErr('#meErr', 'Mindestens 2 Zeichen.');
  if (!/^[\p{L}\p{N} _.-]+$/u.test(n)) return setErr('#meErr', 'Nur Buchstaben, Zahlen, Leerzeichen und _ . - erlaubt.');
  try {
    await updateProfile(n, null);
  } catch (e) {
    return setErr('#meErr', errorText(e));
  }
  closeSheet();
  toast('Name geändert');
  render();
};
A.logout = () =>
  confirmD('Abmelden?', 'Dein Konto bleibt erhalten und kann auf diesem Gerät wieder ausgewählt werden.', t('Abmelden'), async () => {
    await leaveCurrentLobby().catch(() => {});
    await logout();
    reset([{ n: 'login' }]);
  }, false);
A.delAcc = () => {
  if (!me) return;
  const name = me.name;
  dialog({
    title: 'Konto endgültig löschen?',
    body: html`Alle Daten von <b>${name}</b> – eigene Decks, Freunde, Statistiken – werden gelöscht. Wer deine Decks installiert hat, behält eine feste Kopie. Tippe zur Bestätigung deinen Spielernamen ein.<input class="inp" id="delConf" style="margin-top:12px" placeholder="${name}" autocomplete="off">`,
    btns: [
      { label: t('Abbrechen') },
      {
        label: 'Endgültig löschen', cls: 'dan',
        fn: async () => {
          const v = q<HTMLInputElement>('#delConf')?.value ?? '';
          if (v.trim() !== name) {
            toast('Name stimmt nicht überein', true);
            return false;
          }
                await leaveCurrentLobby().catch(() => {});
          await deleteAccount();
          reset([{ n: 'login' }]);
          toast('Konto gelöscht');
        },
      },
    ],
  });
};

/* ============ FREUNDE ============ */
let searchRes: UserBrief[] = [];
let searchSeq = 0;
S.friends = (p) => {
  const qq = String(p.q || '').trim();
  if (isLocalOnly()) return html`${top(t('Freunde'))}<div class="body"><div class="empty">${I('users')}<p>Freunde sind nur mit Server-Verbindung verfügbar.</p></div></div>`;
  return html`${top(t('Freunde'))}<div class="body">
 <input class="inp" id="fq" type="search" placeholder="Spieler nach Namen suchen" value="${qq}" data-inp="friendQ" maxlength="${LIMITS.playerName}" aria-label="Spieler suchen">
 <div id="fRes">${friendRes(qq)}</div>
 ${social.incoming.length ? html`<div class="lbl">Freundschaftsanfragen</div><div class="grp">${social.incoming.map((r) => html`<div class="row">${avHTML(r.name, r.avatar)}<span class="tx t1">${r.name}</span><button class="btn sm" data-a="frDecline" data-v="${r.id}">Ablehnen</button><button class="btn sm pri" data-a="frAccept" data-v="${r.id}">Annehmen</button></div>`)}</div>` : ''}
 ${social.outgoing.length ? html`<div class="lbl">Gesendet</div><div class="grp">${social.outgoing.map((r) => html`<div class="row">${avHTML(r.name, r.avatar)}<span class="tx t1">${r.name}</span><span class="pill">ausstehend</span><button class="ib gh" data-a="frRemove" data-v="${r.id}" aria-label="Anfrage zurückziehen">${I('x')}</button></div>`)}</div>` : ''}
 <div class="lbl">Freundesliste (${social.friends.length})</div>
 ${social.friends.length ? html`<div class="grp">${social.friends.map((f) => html`<div class="row">${avHTML(f.name, f.avatar, '', f.online ? 'on' : 'off')}<span class="tx"><span class="t1">${f.name}</span><span class="t2" style="display:block">${f.online ? 'Online' : 'Offline'}</span></span><button class="ib gh" data-a="frRemove" data-v="${f.id}" aria-label="Entfernen">${I('trash')}</button></div>`)}</div>` : html`<div class="empty" style="padding:20px">Noch keine Freunde. Suche nach einem Spielernamen.</div>`}
 </div>`;
};
function friendRes(qq: string): Html {
  if (!qq) return html``;
  if (!searchRes.length) return html`<p class="hint">Kein Spieler mit diesem Namen gefunden.</p>`;
  return html`<div class="grp" style="margin-top:10px">${searchRes.map((u) => html`<div class="row">${avHTML(u.name, u.avatar)}<span class="tx t1">${u.name}</span>${u.rel === 'friend' ? html`<span class="pill ok">Freund</span>` : u.rel === 'sent' ? html`<span class="pill">gesendet</span>` : u.rel === 'incoming' ? html`<button class="btn sm pri" data-a="frAccept" data-v="${u.id}">Annehmen</button>` : html`<button class="btn sm pri" data-a="frSend" data-v="${u.id}">Anfrage senden</button>`}</div>`)}</div>`;
}
let searchTimer: ReturnType<typeof setTimeout> | undefined;
INPUT.friendQ = (v) => {
  cur().p.q = v;
  clearTimeout(searchTimer);
  const qq = v.trim();
  if (!qq) {
    searchRes = [];
    const el = q('.scr:not(.old) #fRes');
    if (el) el.innerHTML = '';
    return;
  }
  searchTimer = setTimeout(async () => {
    const seq = ++searchSeq;
    try {
      const r = await rpc<UserBrief[]>('search_players', { p_query: qq });
      if (seq !== searchSeq) return;
      searchRes = r;
    } catch (e) {
      searchRes = [];
      toast(errorText(e), true);
    }
    const el = q('.scr:not(.old) #fRes');
    if (el) el.innerHTML = friendRes(qq).s;
  }, 280);
};
const refreshSearch = async () => {
  const qq = String(cur().p.q || '').trim();
  if (qq) searchRes = await rpc<UserBrief[]>('search_players', { p_query: qq }).catch(() => searchRes);
};
A.frSend = async (id) => {
  await socialCall('send_friend_request', { p_user: id });
  await refreshSearch();
  fx('ok');
  toast('Anfrage gesendet');
  render();
};
A.frAccept = async (id) => {
  await socialCall('respond_friend_request', { p_user: id, p_accept: true });
  await refreshSearch();
  void notifCall('list_notifications', {});
  fx('ok');
  toast('Ihr seid jetzt befreundet');
  closeSheet();
  render();
};
A.frDecline = async (id) => {
  await socialCall('respond_friend_request', { p_user: id, p_accept: false });
  void notifCall('list_notifications', {});
  toast('Anfrage abgelehnt');
  render();
};
A.frRemove = (id) => {
  const f = [...social.friends, ...social.outgoing].find((x) => x.id === id);
  confirmD(social.friends.some((x) => x.id === id) ? 'Freund entfernen?' : 'Anfrage zurückziehen?', `${f?.name ?? 'Dieser Spieler'} wird aus deiner Liste entfernt.`, 'Entfernen', async () => {
    await socialCall('remove_friend', { p_user: id });
    await refreshSearch();
    render();
  });
};

/* ============ BENACHRICHTIGUNGEN ============ */
const NIC: Record<string, string> = { freq: 'users', facc: 'check', inv: 'globe', sync: 'sync', upd: 'star' };
const ago = (at: string) => {
  const m = Math.round((Date.now() - Date.parse(at)) / 60000);
  return m < 1 ? 'gerade eben' : m < 60 ? `vor ${m} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : `vor ${Math.round(m / 1440)} T.`;
};
S.notifs = () => {
  const ns = notifs;
  return html`${top(t('Benachrichtigungen'), { right: ns.some((n) => !n.read) ? html`<button class="ib" data-a="readAll" aria-label="Alle gelesen">${I('check')}</button>` : undefined })}<div class="body" style="padding-left:0;padding-right:0">
 ${ns.length ? ns.map((n) => {
    const d = n.data || {};
    const frOpen = d.fr && !n.done && social.incoming.some((r) => r.id === d.fr);
    return html`<div class="notif ${n.read ? '' : 'unread'}"><span class="ni">${I(NIC[n.cat] || 'bell')}</span><div style="flex:1"><div style="font-weight:700">${n.text}</div><div class="t2" style="font-size:12px;color:var(--mut)">${NCAT[n.cat]} · ${ago(n.at)}${n.done ? ' · ' + n.done : ''}</div>
 <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
 ${frOpen ? html`<button class="btn sm pri" data-a="frAccept" data-v="${d.fr}">Annehmen</button><button class="btn sm" data-a="frDecline" data-v="${d.fr}">Ablehnen</button>` : ''}
 ${d.inv && !n.done ? html`<button class="btn sm pri" data-a="invAccept" data-v="${n.id}">Annehmen</button><button class="btn sm" data-a="invDecline" data-v="${n.id}">Ablehnen</button>` : ''}
 ${d.open ? html`<button class="btn sm" data-a="nav" data-v="${d.open}">Ansehen</button>` : ''}
 ${d.deck ? html`<button class="btn sm" data-a="openSrcDeck" data-v="${d.deck}">Deck öffnen</button>` : ''}
 ${n.read ? '' : html`<button class="btn sm out" data-a="readN" data-v="${n.id}">Gelesen</button>`}
 <button class="btn sm out" data-a="delN" data-v="${n.id}" aria-label="Löschen">${I('trash')}</button></div></div></div>`;
  }) : html`<div class="empty">${I('bell')}<p>Keine Benachrichtigungen.</p></div>`}</div>`;
};
A.readN = (id) => notifCall('mark_notifications_read', { p_id: id });
A.readAll = () => notifCall('mark_notifications_read', { p_id: null });
A.delN = (id) => notifCall('delete_notification', { p_id: id });
A.openSrcDeck = (deckId) => {
  const id = installIdForDeck(deckId);
  if (!id || !deckById(id)) return toast('Deck nicht mehr installiert');
  go('deck', { id });
};
A.invAccept = async (id) => {
  const r = await rpc<{ code: string | null }>('respond_invite', { p_notification: id, p_accept: true });
  void notifCall('list_notifications', {});
  if (!r.code) return toast('Diese Einladung ist nicht mehr gültig.', true);
  go('join', { code: r.code });
};
A.invDecline = async (id) => {
  await rpc('respond_invite', { p_notification: id, p_accept: false });
  await notifCall('list_notifications', {});
  toast('Einladung abgelehnt');
};
