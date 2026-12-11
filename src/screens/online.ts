/** Online-Bereich: Hub, Lobby erstellen/beitreten, Wartelobby, Spielansicht (Server-gesteuert). */
import { html, type Html } from '../core/html';
import { I, avHTML } from '../core/icons';
import { t } from '../core/i18n';
import { fx } from '../core/fx';
import {
  A, GUARD, INPUT, LIVE, LIVE_SCREENS, S, closeSheet, confirmD, cur, dialog, dialogOpen, drawOv, go, q, refresh, render, reset, setErr,
  sheet, top, toast, val,
} from '../core/ui';
import { allDecks, isLocalOnly, kindLabel, me, poolFor, social } from '../state/app';
import { LIMITS, MIN_PLAYERS, ONLINE_NAMES, TIMING } from '../config';
import { errorText } from '../online/errors';
import { isOnline } from '../online/client';
import * as L from '../online/lobby';
import { G, type LState, type Mode } from '../online/lobby';
import * as voice from '../online/voice';
import { finalRank } from '../game/scoring';
import { cardFront, dkIcon, finalRows, podium, rankRows, totalsRows, winTitle, type RankEntry } from './parts';

const MN = ONLINE_NAMES;
LIVE_SCREENS.add('lobby').add('online');
GUARD.lobby = 'leaveG';

/* ---------- Online-Hub ---------- */
S.online = () => {
  const st = G?.st;
  return html`${top(t('Online'), { homeIcon: true })}<div class="body">
 <p class="hint" style="font-size:15px">Private Lobbys für bis zu ${LIMITS.lobbyMax} Spieler. Beitritt nur per Raumcode oder Einladung – keine öffentliche Lobby-Liste.</p>
 ${isLocalOnly() ? html`<div class="mini warn">Online-Funktionen sind nicht verfügbar: Der Server ist nicht eingerichtet.</div>` : ''}
 ${st && st.lobby.status !== 'closed' ? html`<button class="tile" data-a="resumeG" style="margin:0 0 12px;box-shadow:inset 0 0 0 2px var(--g)"><span class="ic">${I('play')}</span><span style="flex:1"><b style="font-size:19px">Zurück zur Lobby</b><small>«${st.lobby.name}» · ${MN[st.lobby.mode]}</small></span></button>` : ''}
 <div class="stack"><button class="tile big1" data-a="olNew"><span class="ic">${I('plus')}</span><span><b>${t('Lobby erstellen')}</b><small>Du bist Host und wählst die Decks</small></span></button>
 <button class="tile big2" data-a="olJoin"><span class="ic">${I('link')}</span><span><b>${t('Lobby beitreten')}</b><small>Mit Raumcode beitreten</small></span></button></div>
 <div class="lbl">Spielmodi</div><div class="grp">${(Object.entries(MN) as [Mode, string][]).map(([k, n]) => html`<div class="row"><span class="tx"><span class="t1">${n}</span><span class="t2" style="display:block">${{ one: 'Alle beantworten dieselbe Frage schriftlich', wild: 'Jeder erhält eine eigene Frage', best: 'Anonym abstimmen, Punkte sammeln' }[k]} · ${MIN_PLAYERS[k]}–${LIMITS.lobbyMax} Spieler</span></span></div>`)}</div>
 <p class="hint">${I('mic')} Mit Sprachchat: Beim Betreten einer Lobby fragt dein Gerät nach dem Mikrofon. Es wird nichts aufgezeichnet.</p></div>`;
};
const requireOnline = (): boolean => {
  if (isLocalOnly()) {
    toast('Online-Funktionen sind nicht eingerichtet.', true);
    return false;
  }
  if (!isOnline()) {
    toast('Keine Internetverbindung.', true);
    return false;
  }
  return true;
};
A.resumeG = () => go('lobby');
A.olNew = () => {
  if (!requireOnline()) return;
  if (G?.st && G.st.lobby.status !== 'closed') return toast('Verlasse zuerst deine aktuelle Lobby');
  go('olCreate', { mode: 'best' });
};
A.olJoin = (code) => {
  if (!requireOnline()) return;
  if (G?.st && G.st.lobby.status !== 'closed') return toast('Verlasse zuerst deine aktuelle Lobby');
  go('join', { code: code || '' });
};

/* ---------- Lobby erstellen ---------- */
S.olCreate = (p) => {
  const ds = allDecks();
  if (!p.sel) p.sel = ds.filter((d) => d.on).map((d) => d.id);
  const sel = p.sel as string[];
  const mode = p.mode as Mode;
  return html`${top(t('Lobby erstellen'))}<div class="body">
 <div class="lbl">Spielmodus</div><div class="stack" style="gap:8px">${(Object.entries(MN) as [Mode, string][]).map(([k, n]) => html`<button class="row tap grp" style="border-radius:16px;${mode === k ? 'box-shadow:inset 0 0 0 2px var(--ac2)' : ''}" data-a="olMode" data-v="${k}" aria-pressed="${mode === k}"><span class="tx"><span class="t1">${n}</span><span class="t2" style="display:block">${MIN_PLAYERS[k]}–${LIMITS.lobbyMax} Spieler</span></span>${mode === k ? I('check') : ''}</button>`)}</div>
 <div class="lbl">Lobby-Name</div><input class="inp" id="olName" maxlength="${LIMITS.lobbyName}" value="${(p.name as string) ?? (me ? me.name + 's Runde' : '')}" data-inp="olName">
 <div class="lbl">Dein Spielername (Host)</div><input class="inp" id="olHost" maxlength="${LIMITS.playerName}" value="${(p.host as string) ?? me?.name ?? ''}" data-inp="olHost">
 <div class="lbl">Decks für dieses Spiel · gelten für alle Teilnehmer</div>
 <div class="grp">${ds.map((d) => html`<div class="row">${dkIcon(d)}<span class="tx"><span class="t1">${d.name}</span><span class="t2" style="display:block">${kindLabel(d.kind)} · ${d.enabledCount} Karten</span></span><button class="tg ${sel.includes(d.id) ? 'on' : ''}" data-a="olDeck" data-v="${d.id}" role="switch" aria-checked="${sel.includes(d.id)}" aria-label="${d.name}"></button></div>`)}</div>
 <p class="hint">Mitspieler müssen diese Decks nicht besitzen. Deine lokale Kartenauswahl wird davon nicht verändert.</p>
 <div class="err" id="olErr" role="alert"></div></div>
 <div class="foot"><button class="btn pri" data-a="olCreateGo">${t('Lobby erstellen')} · ${poolFor(sel).length} Karten</button></div>`;
};
INPUT.olName = (v) => (cur().p.name = v);
INPUT.olHost = (v) => (cur().p.host = v);
A.olMode = (k) => {
  cur().p.mode = k;
  render();
};
A.olDeck = (id) => {
  const p = cur().p;
  const sel = p.sel as string[];
  p.sel = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id];
  render();
};
A.olCreateGo = async () => {
  const p = cur().p;
  const name = val('#olName'), host = val('#olHost');
  if (!name) return setErr('#olErr', 'Bitte einen Lobby-Namen eingeben.');
  if (!host) return setErr('#olErr', 'Bitte deinen Spielernamen eingeben.');
  const sel = p.sel as string[];
  if (!sel.length) return setErr('#olErr', 'Wähle mindestens ein Deck.');
  if (!poolFor(sel).length) return setErr('#olErr', 'Die gewählten Decks enthalten keine aktivierten Karten.');
  if (!requireOnline()) return;
  try {
    await L.createLobby(name, host, p.mode as Mode, sel);
  } catch (e) {
    return setErr('#olErr', errorText(e));
  }
  fx('ok');
  reset([{ n: 'home' }, { n: 'online' }, { n: 'lobby' }], 'fwd');
  history.pushState({}, '');
  history.pushState({}, '');
};

/* ---------- Lobby beitreten ---------- */
S.join = (p) => html`${top(t('Lobby beitreten'))}<div class="body">
 <div class="lbl">${t('Raumcode')}</div><input class="inp code" id="jCode" maxlength="6" autocapitalize="characters" autocomplete="off" value="${String(p.code || '')}" placeholder="XXXXXX" style="text-transform:uppercase;font-size:24px;text-align:center" aria-label="${t('Raumcode')}">
 <div class="lbl">Dein Spielername</div><input class="inp" id="jName" maxlength="${LIMITS.playerName}" value="${me?.name ?? ''}" data-enter="joinGo">
 <p class="hint">Aus deinem Profil übernommen – du kannst ihn für diese Lobby ändern.</p>
 <div class="err" id="jErr" role="alert"></div>
 </div><div class="foot"><button class="btn pri" data-a="joinGo">Beitreten</button></div>`;
A.joinGo = async () => {
  const code = val('#jCode').toUpperCase().replace(/\s/g, ''), name = val('#jName');
  if (!/^[A-Z0-9]{6}$/.test(code)) return setErr('#jErr', 'Ein Raumcode besteht aus 6 Zeichen.');
  if (!name) return setErr('#jErr', 'Bitte einen Spielernamen eingeben.');
  if (!requireOnline()) return;
  try {
    await L.joinLobby(code, name);
  } catch (e) {
    return setErr('#jErr', errorText(e));
  }
  fx('ok');
  const st = G?.st;
  reset([{ n: 'home' }, { n: 'online' }, { n: 'lobby' }], 'fwd');
  history.pushState({}, '');
  history.pushState({}, '');
  if (st?.me.state === 'active') toast('Lobby «' + st.lobby.name + '» beigetreten');
};

/* ---------- Bausteine ---------- */
const playerState = (p: LState['players'][number]) => (p.conn === 'dc' ? 'dc' : 'on');
function vbar(): Html {
  const st = G?.st;
  if (!st || !(st.me.state === 'active' || st.me.state === 'pending')) return html`<span class="pill">Sprachchat getrennt</span>`;
  const v = voice.voiceState();
  const meId = st.me.id;
  const micOn = v.mic && v.status !== 'denied';
  return html`<button class="mic ${micOn ? '' : 'off'}" data-a="mic" aria-label="Mikrofon ${micOn ? 'aus' : 'ein'}schalten" aria-pressed="${micOn}">${I(micOn ? 'mic' : 'micoff')}</button>
 ${st.players.map((p) => {
    const mutedBadge = (p.id === meId && !micOn) || v.muted.has(p.id) || (p.id !== meId && v.remoteMicOff.has(p.id));
    return html`<button class="vav ${v.speaking.has(p.id) ? 'spk' : ''}" data-sp="${p.id}" data-a="vMute" data-v="${p.id}" aria-label="${p.name}${v.muted.has(p.id) ? ' (stumm)' : ''}">${avHTML(p.name, p.avatar, p.id === meId ? 'me' : '', playerState(p))}${mutedBadge ? html`<span class="mm">${I('micoff')}</span>` : ''}<span class="vn">${p.id === meId ? 'Du' : p.name}</span></button>`;
  })}
 <span class="vst ${G?.dcSince || v.status === 'error' || v.status === 'off' ? 'off' : ''}">${G?.dcSince ? 'getrennt' : v.status === 'connecting' ? 'verbinde …' : v.status === 'denied' ? 'nur hören' : v.status === 'error' ? 'Voice nicht verfügbar' : 'Voice'}</span>`;
}
LIVE.vbar = vbar;
LIVE.prog = () => {
  const pr = G?.st?.progress;
  if (!pr || !G?.st) return html``;
  const what = G.st.lobby.phase === 'vote' ? 'abgestimmt' : 'geantwortet';
  return html`${pr.done} von ${pr.total} Spielern haben ${what} <span class="bar"><i style="width:${pr.total ? (pr.done / pr.total) * 100 : 0}%"></i></span>`;
};
LIVE.dcs = () => html`${dcLeft()}`;
const dcLeft = () => (G?.dcSince ? Math.max(0, TIMING.disconnectGrace - Math.floor((Date.now() - G.dcSince) / 1000)) : TIMING.disconnectGrace);
const gameTop = (title: string) =>
  html`<div class="top"><button class="ib" data-a="lobbyMenu" aria-label="Teilnehmer">${I('users')}</button><h2>${title}</h2><button class="ib" data-a="lobbyMenu" aria-label="Menü">${I('menu')}${G?.st?.requests.length ? html`<span class="badge">${G.st.requests.length}</span>` : ''}</button></div><div class="voice" data-live="vbar">${vbar()}</div>`;

function playerRow(p: LState['players'][number], host: boolean, inGame: boolean): Html {
  const st = G!.st!;
  const meId = st.me.id;
  const status = p.conn === 'dc' ? `Verbindung unterbrochen · ${p.dcLeft} s` : p.state === 'pending' ? 'spielt ab nächster Runde' : 'verbunden';
  const muted = voice.voiceState().muted.has(p.id);
  return html`<div class="row">${avHTML(p.name, p.avatar, p.id === meId ? 'me' : '', playerState(p))}<span class="tx"><span class="t1">${p.name}${p.id === meId ? ' (du)' : ''} ${p.isHost ? html`<span class="pill ac">${I('crown')} Host</span>` : ''}</span><span class="t2" style="display:block">${status}${inGame && st.lobby.mode === 'best' ? ` · ${p.score} P` : ''}</span></span>
 ${p.id !== meId ? html`<button class="ib gh" style="width:38px;height:38px" data-a="vMute" data-v="${p.id}" aria-label="${muted ? 'Stummschaltung aufheben' : 'Stummschalten'}">${I(muted ? 'micoff' : 'vol')}</button>` : ''}
 ${host && p.id !== meId ? html`<button class="ib gh" style="width:38px;height:38px" data-a="kick" data-v="${p.id}" aria-label="Entfernen">${I('x')}</button>` : ''}</div>`;
}

/* ---------- Lobby / Spiel (eine Route, gesteuert durch den Serverzustand) ---------- */
S.lobby = () => {
  const st = G?.st;
  if (!st) return html`${top('Lobby', { backAct: 'goHome' })}<div class="body"><div class="empty">Keine aktive Lobby.</div><button class="btn pri" data-a="goHome">${t('Zur Startseite')}</button></div>`;
  if (st.lobby.status === 'closed') return closedScreen(st);
  if (st.me.state === 'requesting') return requestScreen(st);
  if (st.me.state === 'declined') return html`${top(st.lobby.name, { backAct: 'leaveG' })}<div class="body"><div class="wait">${I('x')}<h3>Anfrage abgelehnt</h3><p class="hint">Der Host hat deine Beitrittsanfrage abgelehnt.</p><button class="btn pri" data-a="leaveG">Zur Startseite</button></div></div>`;
  if (st.me.state === 'gone') return goneScreen(st);
  if (st.lobby.status === 'playing') return gameScreen(st);
  const host = L.meIsHost(), n = st.players.filter((p) => p.state === 'active').length, min = st.lobby.minPlayers;
  return html`${top(st.lobby.name, { backAct: 'leaveG' })}<div class="voice" data-live="vbar">${vbar()}</div><div class="body">
 <div class="lobbyhead"><span class="pill v">${MN[st.lobby.mode]}</span><div class="code" aria-label="${t('Raumcode')}">${st.lobby.code}</div><button class="btn sm" style="margin:0 auto" data-a="copy" data-v="${st.lobby.code}">${I('copy')} Raumcode kopieren</button></div>
 <div class="lbl">${t('Spieler')} · ${st.players.length} / ${st.lobby.maxPlayers} (mind. ${min})</div>
 <div class="grp">${st.players.map((p) => playerRow(p, host, false))}</div>
 ${host ? html`<button class="btn" style="width:100%;margin-top:12px" data-a="inviteSheet">${I('users')} Freunde einladen</button>` : html`<div class="wait"><div class="spin"></div><b>Warte auf den Spielstart durch den Host …</b></div>`}
 ${host ? html`<button class="btn out" style="width:100%;margin-top:14px;color:var(--bad)" data-a="dissolve">Lobby auflösen</button>` : ''}
 </div>${host ? html`<div class="foot"><button class="btn pri" data-a="startG" ${n < min ? 'disabled' : ''}>${n < min ? `Noch ${min - n} Spieler nötig` : t('Spiel starten')}</button></div>` : html`<div class="foot"><button class="btn" data-a="leaveG">${t('Lobby verlassen')}</button></div>`}`;
};

function closedScreen(st: LState): Html {
  const why = st.lobby.closedReason === 'dissolved' ? 'Der Host hat die Lobby aufgelöst.' : st.lobby.closedReason === 'empty' ? 'Alle Spieler haben die Lobby verlassen.' : 'Die Lobby ist nicht mehr verfügbar.';
  return html`${top(st.lobby.name, { noBack: true })}<div class="body"><div class="wait">${I('info')}<h3>Lobby geschlossen</h3><p class="hint">${why}</p></div></div><div class="foot"><button class="btn pri" data-a="leaveG">${I('home')} ${t('Zur Startseite')}</button></div>`;
}
function requestScreen(st: LState): Html {
  return html`${top(st.lobby.name, { backAct: 'leaveG' })}<div class="body"><div class="wait"><div class="spin"></div><h3>Beitrittsanfrage gesendet</h3><p class="hint">Das Spiel «${st.lobby.name}» läuft bereits. Der Host entscheidet über deine Anfrage – angenommen spielst du ab der nächsten Runde mit.</p><button class="btn" data-a="leaveG">Anfrage zurückziehen</button></div></div>`;
}
function goneScreen(st: LState): Html {
  const kicked = st.me.goneReason === 'kicked';
  return html`${top(st.lobby.name, { backAct: 'leaveG' })}<div class="body"><div class="wait">${I(kicked ? 'x' : 'wifi')}<h3>${kicked ? 'Du wurdest entfernt' : 'Du wurdest entfernt'}</h3><p class="hint">${kicked ? 'Der Host hat dich aus der Lobby entfernt.' : `Nach ${TIMING.disconnectGrace} Sekunden ohne Verbindung wurdest du aus der aktiven Teilnehmerliste entfernt.`} ${st.me.score ? `Deine ${st.me.score} Punkte bleiben für diese Spielsitzung gespeichert.` : ''}</p>${st.lobby.status === 'playing' && !kicked ? html`<button class="btn pri" data-a="meRejoin">Erneut beitreten</button>` : ''}<button class="btn" data-a="leaveG">Zur Startseite</button></div></div>`;
}

function gameScreen(st: LState): Html {
  const mode = st.lobby.mode, ph = st.lobby.phase;
  const title = MN[mode] + (st.lobby.round ? ' · R' + st.lobby.round : '');
  const foot = (h: Html) => html`<div class="foot">${h}</div>`;
  const host = L.meIsHost();
  if (G?.dcSince) return html`${gameTop(title)}<div class="body"><div class="wait"><div class="spin" style="border-top-color:var(--warn)"></div><h3>Verbindung unterbrochen</h3><p class="hint">Du bleibst noch <b data-live="dcs">${dcLeft()}</b> Sekunden in der Lobby. Antworten, Stimmen und Punkte bleiben gespeichert.</p><button class="btn pri" data-a="meReconnect">Wiederverbinden</button></div></div>`;
  if (ph === 'blocked')
    return html`${gameTop(title)}<div class="body"><div class="wait">${I('info')}<h3>Runde kann nicht starten</h3><p class="hint">${st.lobby.blocked ?? ''}</p></div>${host ? html`<div class="stack">${(st.lobby.blocked ?? '').startsWith('Zu wenige Spieler') ? html`<button class="btn pri" data-a="nextRound">Erneut versuchen</button><button class="btn" data-a="inviteSheet">Freunde einladen</button>` : ''}<button class="btn dan" data-a="endAll">Spiel beenden</button></div>` : html`<p class="hint" style="text-align:center">Warte auf den Host …</p>`}</div>`;
  if (ph === 'final') {
    const fr = finalRank(st.scores.map((s) => ({ id: s.id, name: s.name, pts: s.pts })));
    return html`<div class="top"><span class="sp"></span><h2>${t('Spielrangliste')}</h2><span class="sp"></span></div><div class="body"><h1 class="win">${winTitle(fr, 'Keine Punkte vergeben')}</h1><p class="hint" style="text-align:center">${st.lobby.roundsDone} ${st.lobby.roundsDone === 1 ? 'Runde' : 'Runden'} · ${st.lobby.name}</p>${podium(fr)}
  ${finalRows(fr, st.me.id)}</div>${foot(html`<button class="btn pri" data-a="leaveG">${I('home')} ${t('Zur Startseite')}</button>`)}`;
  }
  if (ph === 'ended') return html`<div class="top"><span class="sp"></span><h2>${st.lobby.name}</h2><span class="sp"></span></div><div class="body"><div class="wait">${I('check')}<h3>Spiel beendet</h3><p class="hint">Das Spiel wurde vom Host für alle beendet. ${st.lobby.roundsDone} ${st.lobby.roundsDone === 1 ? 'Runde' : 'Runden'} gespielt.</p></div></div>${foot(html`<button class="btn pri" data-a="leaveG">${I('home')} ${t('Zur Startseite')}</button>`)}`;

  const spectator = st.me.state === 'pending';
  const specNote = spectator ? html`<div class="mini note">Du nimmst ab der nächsten Runde aktiv teil.</div>` : '';
  const hostFoot = (lbl: string) => (host ? foot(html`<button class="btn pri" data-a="nextRound">${lbl}</button>`) : foot(html`<div class="prog" style="margin:0 auto">${I('crown')} Warte auf den Host …</div>`));
  const card = st.card ? { id: 'c', text: st.card.text, deck: st.card.deck, color: st.card.color } : null;

  if (ph === 'question') {
    const mine = st.me.answer;
    if (spectator || mine !== null || !card)
      return html`${gameTop(title)}<div class="body">${specNote}<div class="prog" data-live="prog">${LIVE.prog()}</div>
   ${card ? html`<div class="mini"><span class="dk"></span><span class="qq">${card.text}</span></div>` : ''}
   ${mine !== null ? html`<div class="ans"><div class="who">${I('check')} Deine Antwort ist abgegeben</div><p>${mine}</p></div>` : ''}
   <div class="wait"><div class="spin"></div><b>Warte auf die anderen Spieler …</b><p class="hint">Antworten bleiben verborgen, bis alle geantwortet haben. Kein Zeitlimit.</p></div></div>`;
    const flipped = !!G?.flipped;
    const anim = flipped ? 'flip' : G && G.flipRound !== st.lobby.round ? ((G.flipRound = st.lobby.round), 'in') : '';
    const backF = html`<div class="bkh"><span>Deine Antwort</span><button class="ib" style="color:var(--g)" data-a="oUnflip" aria-label="Frage ansehen">${I('sync')}</button></div><div class="bkq">${card.text}</div>
   <div class="bkb"><textarea class="inp" id="oAns" data-inp="draft" maxlength="${LIMITS.answer}" placeholder="Schreib deine Antwort …">${G?.draft ?? ''}</textarea><div class="err" id="oErr" role="alert"></div><button class="btn pri" style="flex:none" data-a="oSubmit">${t('Antwort abgeben')}</button></div>`;
    return html`${gameTop(title)}<div class="prog" data-live="prog">${LIVE.prog()}</div>
   <div class="stage" style="padding-bottom:calc(var(--sb) + 14px)"><div class="cw"><span class="u u2"></span><span class="u u1"></span><div class="pc ${anim}" id="pc">
   <div class="face" data-a="cardTap" role="button" tabindex="0" aria-label="Karte umdrehen">${cardFront(card, t('Tippe zum Umdrehen'))}</div>
   <div class="face bk">${backF}</div></div></div></div>`;
  }
  if (ph === 'overview') {
    return html`${gameTop(title)}<div class="body"><h3 class="lt-h" style="font-size:28px">${t('Antworten')}</h3>
  ${mode === 'one' && card ? html`<div class="mini"><span class="dk"></span><span class="qq">${card.text}</span></div>` : ''}
  ${st.answers.map((a) => html`<div class="ans"><div class="who">${avHTML(a.name ?? '?', a.avatar ?? 0, 'sm')}${a.name}${a.userId === st.me.id ? ' (du)' : ''}${a.present ? '' : html` <span class="pill">hat verlassen</span>`}</div>${mode === 'wild' && a.question ? html`<div class="qx">${a.question}</div>` : ''}<p>${a.text}</p></div>`)}
  </div>${hostFoot(mode === 'one' ? t('Nächste Karte') : t('Nächste Runde'))}`;
  }
  if (ph === 'vote') {
    const voted = st.me.vote;
    const can = !spectator && st.answers.some((a) => !a.mine);
    return html`${gameTop(title)}<div class="body">${specNote}<div class="prog" data-live="prog">${LIVE.prog()}</div>
  ${card ? html`<div class="mini"><span class="dk"></span><span class="qq">${card.text}</span></div>` : ''}
  <p class="hint">${voted ? 'Deine Stimme ist abgegeben und kann nicht geändert werden.' : can ? 'Wähle anonym die beste Antwort. Für die eigene Antwort kannst du nicht stimmen.' : 'Du stimmst in dieser Runde nicht ab.'}</p>
  ${st.answers.map((a) => html`<button class="ans vote ${a.mine ? 'mine' : ''} ${G?.sel === a.id || voted === a.id ? 'sel' : ''}" ${a.mine || voted || !can ? 'disabled' : ''} data-a="oSel" data-v="${a.id}" aria-pressed="${G?.sel === a.id || voted === a.id}"><p>${a.text}</p>${a.mine ? html`<span class="pill" style="margin-top:8px">Deine Antwort</span>` : ''}${voted === a.id ? html`<span class="pill v" style="margin-top:8px">Deine Stimme</span>` : ''}</button>`)}
  </div>${can && !voted ? foot(html`<button class="btn pri" data-a="oVote" ${G?.sel ? '' : 'disabled'}>Stimme abgeben</button>`) : ''}`;
  }
  if (ph === 'rank') {
    const list: RankEntry[] = (st.results ?? []).map((r) => ({ id: r.userId, name: r.name, av: r.avatar, votes: r.votes, pts: r.points, place: r.place, note: r.present ? undefined : 'hat das Spiel verlassen' }));
    const totals = finalRank(st.scores.map((s) => ({ id: s.id, name: s.name, pts: s.pts })));
    return html`${gameTop(title)}<div class="body"><h3 class="lt-h" style="font-size:28px">${t('Rundenrangliste')}</h3>
  ${card ? html`<div class="mini"><span class="dk"></span><span class="qq">${card.text}</span></div>` : ''}
  ${st.voided ? html`<div class="mini warn">Drei oder mehr Spieler auf demselben Platz – keine Punkte in dieser Runde.</div>` : ''}
  <p class="hint">Tippe auf einen Spieler, um seine Antwort zu lesen.</p>${rankRows(list, { click: true })}
  <div class="lbl">Gesamtpunkte</div>${totalsRows(totals, st.me.id)}
  </div>${host ? foot(html`<button class="btn" data-a="endAll">${t('Spiel beenden')}</button><button class="btn pri" data-a="nextRound">${t('Nächste Runde')}</button>`) : hostFoot('')}`;
  }
  return html`${gameTop(title)}<div class="body"><div class="wait"><div class="spin"></div></div></div>`;
}

/* ---------- Aktionen im Spiel ---------- */
A.oFlip = () => {
  if (!G?.st || G.st.lobby.phase !== 'question') return;
  G.flipped = true;
  const el = q('.scr:not(.old) #pc');
  if (el) {
    el.classList.remove('in');
    el.classList.add('flip');
  }
  fx('card');
  setTimeout(() => q<HTMLTextAreaElement>('.scr:not(.old) #oAns')?.focus({ preventScroll: true }), 600);
};
A.oUnflip = () => {
  if (!G) return;
  G.flipped = false;
  q('.scr:not(.old) #pc')?.classList.remove('flip');
};
INPUT.draft = (v) => {
  if (G) G.draft = v;
};
A.oSubmit = async () => {
  const v = val('.scr:not(.old) #oAns');
  if (!v) return setErr('#oErr', 'Bitte zuerst eine Antwort schreiben.');
  if (v.length > LIMITS.answer) return setErr('#oErr', `Höchstens ${LIMITS.answer} Zeichen.`);
  try {
    await L.submitAnswer(v);
  } catch (e) {
    return setErr('#oErr', errorText(e));
  }
  if (G) G.draft = '';
  (document.activeElement as HTMLElement | null)?.blur();
  fx('ok');
  toast('Antwort abgegeben');
  render();
};
A.oSel = (id) => {
  if (!G?.st || G.st.me.vote) return;
  G.sel = id;
  fx();
  render();
};
A.oVote = async () => {
  if (!G?.sel || G.st?.me.vote) return;
  await L.submitVote(G.sel);
  fx('vote');
  toast('Stimme abgegeben');
  render();
};
A.nextRound = async () => {
  await L.nextRound();
  fx('card');
  render();
};
A.startG = async () => {
  await L.startGame();
  fx('ok');
  render('up');
};
A.showAns = (id) => {
  const st = G?.st;
  const e = st?.results?.find((x) => x.userId === id);
  if (!st || !e) return;
  sheet(() => html`${top(e.name, { backAct: 'closeSheet' })}<div class="body">${st.card ? html`<div class="mini"><span class="qq">${st.card.text}</span></div>` : ''}<div class="ans"><p style="font:700 21px/1.25 var(--br)">«${e.answer ?? '–'}»</p><div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap"><span class="pill v">Platz ${e.place}</span><span class="pill">${e.votes} ${e.votes === 1 ? 'Stimme' : 'Stimmen'}</span><span class="pill ac">+${e.points} Punkte</span></div></div></div>`);
};
A.mic = async () => {
  const v = voice.voiceState();
  if (v.status === 'denied' || (!v.mic && !voice.hasMic())) {
    // erneut fragen – auf dem iPhone klappt das nur direkt nach dem Tippen
    if (await voice.requestMic()) {
      fx();
      toast('Mikrofon an');
      return refresh();
    }
    return toast('Kein Mikrofonzugriff. iPhone: Einstellungen › Safari › Mikrofon › «Erlauben». Du kannst trotzdem zuhören.', true);
  }
  voice.setMic(!v.mic);
  fx();
  toast(voice.voiceState().mic ? 'Mikrofon an' : 'Mikrofon stumm');
  refresh();
};
A.vMute = (id) => {
  if (G?.st && id === G.st.me.id) return A.mic('', document.body);
  const m = voice.toggleMute(id);
  toast(`${L.pname(id)} ${m ? 'stummgeschaltet' : 'wieder hörbar'}`);
  refresh();
  if (!dialogOpen()) drawOv();
};
A.kick = (id) =>
  confirmD('Spieler entfernen?', L.pname(id) + ' wird aus der Lobby entfernt. Bereits abgegebene Antworten und Punkte bleiben für diese Runde bestehen.', 'Entfernen', async () => {
    await L.kick(id);
    toast(L.pname(id) + ' wurde entfernt');
    refresh();
  });
A.dissolve = () =>
  confirmD('Lobby auflösen?', 'Alle Spieler werden aus der Lobby entfernt.', 'Auflösen', async () => {
    await L.dissolve();
    toast('Lobby aufgelöst');
    reset([{ n: 'home' }, { n: 'online' }]);
  });
A.leaveG = () => {
  const st = G?.st;
  const done = () => {
    reset([{ n: 'home' }, { n: 'online' }]);
  };
  if (!st || st.lobby.status === 'closed' || st.me.state === 'gone' || st.me.state === 'declined' || st.lobby.phase === 'final' || st.lobby.phase === 'ended') {
    void L.leaveCurrentLobby().catch(() => {});
    return done();
  }
  if (st.me.state === 'requesting') {
    void L.leaveCurrentLobby().catch(() => {});
    return done();
  }
  const playing = st.lobby.status === 'playing';
  confirmD(playing ? t('Spiel verlassen') + '?' : t('Lobby verlassen') + '?', playing ? 'Die anderen spielen weiter. Deine bisherigen Punkte bleiben für diese Spielsitzung gespeichert.' : 'Die Sprachverbindung wird beendet.', 'Verlassen', async () => {
    await L.leaveCurrentLobby();
    closeSheet();
    done();
    toast('Lobby verlassen – Sprachchat beendet');
  });
};
A.meReconnect = async () => {
  await L.retryNow();
  if (G && !G.dcSince) {
    toast('Wieder verbunden – alles ist noch da');
    fx('ok');
  } else toast('Noch keine Verbindung – nächster Versuch läuft automatisch', true);
  render();
};
A.meRejoin = async () => {
  await L.rejoin();
  render();
};
A.endAll = () =>
  confirmD('Spiel für alle beenden?', G?.st?.lobby.mode === 'best' ? 'Alle Spieler sehen anschliessend die Spielrangliste.' : 'Das Spiel wird für alle Teilnehmer beendet.', 'Beenden', async () => {
    closeSheet();
    await L.endGame();
    render();
  });

/* ---------- Einladen, Menü, Host übertragen, Beitrittsanfragen ---------- */
A.inviteSheet = () => sheet(inviteHTML);
function inviteHTML(): Html {
  const st = G?.st;
  if (!st) return html``;
  const fs = social.friends;
  return html`${top('Freunde einladen', { backAct: 'closeSheet' })}<div class="body">${fs.length
    ? html`<div class="grp">${fs.map((f) => {
      const inL = st.players.some((p) => p.id === f.id);
      const sent = G?.invited.has(f.id);
      return html`<div class="row">${avHTML(f.name, f.avatar, '', f.online ? 'on' : 'off')}<span class="tx"><span class="t1">${f.name}</span><span class="t2" style="display:block">${f.online ? 'Online' : 'Offline'}</span></span>${inL ? html`<span class="pill ok">in Lobby</span>` : sent ? html`<span class="pill">eingeladen</span>` : html`<button class="btn sm pri" data-a="invite" data-v="${f.id}">${t('Einladen')}</button>`}</div>`;
    })}</div>`
    : html`<div class="empty">Du hast noch keine Freunde.<br><br><button class="btn" data-a="goFriends">Freunde finden</button></div>`}
 <p class="hint">Eingeladene erhalten eine Benachrichtigung in der App. Während eines laufenden Spiels gilt die Beitrittsanfrage.</p></div>`;
}
A.goFriends = () => {
  closeSheet();
  go('friends', {});
};
A.invite = async (id) => {
  await L.inviteFriend(id);
  toast('Einladung gesendet');
  drawOv();
};
A.lobbyMenu = () => sheet(menuHTML);
function menuHTML(): Html {
  const st = G?.st;
  if (!st) return html``;
  const host = L.meIsHost();
  return html`${top('Lobby «' + st.lobby.name + '»', { backAct: 'closeSheet' })}<div class="body">
 <div class="mini note" style="justify-content:space-between"><span><span class="t2" style="font-size:12px;display:block">${t('Raumcode')}</span><span class="code" style="font-size:24px;color:var(--gT)">${st.lobby.code}</span></span><button class="btn sm" data-a="copy" data-v="${st.lobby.code}">${I('copy')} Kopieren</button></div>
 <div class="lbl">Teilnehmer · ${st.players.length} / ${st.lobby.maxPlayers} · ${MN[st.lobby.mode]}</div>
 <div class="grp">${st.players.map((p) => playerRow(p, host, true))}</div>
 ${host ? html`${st.requests.length ? html`<div class="lbl">Offene Beitrittsanfragen</div><div class="grp">${st.requests.map((r) => html`<div class="row">${avHTML(r.name, r.avatar)}<span class="tx t1">${r.name} ${r.returning ? html`<span class="pill v">kehrt zurück</span>` : ''}</span><button class="btn sm" data-a="joinNo" data-v="${r.userId}">Ablehnen</button><button class="btn sm pri" data-a="joinYes" data-v="${r.userId}">Annehmen</button></div>`)}</div>` : ''}
 <div class="lbl">Host-Funktionen</div><div class="grp">
 <button class="row tap" data-a="inviteSheet">${I('users')}<span class="tx t1">Freunde einladen</span>${I('chev', 'chev')}</button>
 <button class="row tap" data-a="transferSheet">${I('crown')}<span class="tx t1">Host-Rechte übertragen</span>${I('chev', 'chev')}</button>
 <button class="row tap" data-a="endAll" style="color:var(--bad)">${I('x')}<span class="tx t1">Spiel für alle beenden</span></button></div>` : ''}
 <div class="grp" style="margin-top:12px"><button class="row tap" data-a="leaveG">${I('door')}<span class="tx t1">${t('Spiel verlassen')}</span></button></div></div>`;
}
A.transferSheet = () =>
  sheet(() => {
    const st = G?.st;
    if (!st) return html``;
    const list = st.players.filter((p) => p.id !== st.me.id && p.state === 'active');
    return html`${top('Host übertragen', { backAct: 'closeSheet' })}<div class="body"><div class="grp">${list.length ? list.map((p) => html`<button class="row tap" data-a="transfer" data-v="${p.id}">${avHTML(p.name, p.avatar)}<span class="tx t1">${p.name}</span>${I('chev', 'chev')}</button>`) : html`<div class="row t2">Kein anderer aktiver Spieler.</div>`}</div></div>`;
  });
A.transfer = (id) =>
  confirmD('Host-Rechte übertragen?', L.pname(id) + ' wird neuer Host. Du verlierst die Host-Funktionen; der Spielstand bleibt unverändert.', 'Übertragen', async () => {
    await L.transferHost(id);
    closeSheet();
    toast(L.pname(id) + ' ist jetzt Host');
    refresh();
  }, false);
A.joinYes = async (id) => {
  await L.respondJoin(id, true);
  toast('Angenommen – spielt ab der nächsten Runde mit');
  drawOv();
};
A.joinNo = async (id) => {
  await L.respondJoin(id, false);
  drawOv();
};

/** Host: neue Beitrittsanfragen als Dialog anzeigen (eine nach der anderen). */
function pumpJoin(): void {
  const st = G?.st;
  if (!st || !L.meIsHost() || dialogOpen() || cur().n !== 'lobby') return;
  const r = st.requests.find((x) => !G!.seenReq.has(x.userId));
  if (!r) return;
  G!.seenReq.add(r.userId);
  fx('ok');
  dialog({
    title: 'Beitrittsanfrage',
    cancelable: false,
    body: html`<span style="display:flex;align-items:center;gap:10px;color:var(--ink);justify-content:center">${avHTML(r.name, r.avatar)}<b>${r.name}</b>${r.returning ? html`<span class="pill v">kehrt zurück</span>` : ''}</span><br>möchte dem laufenden Spiel beitreten. Annehmen bedeutet: Teilnahme ab der nächsten Runde.`,
    btns: [
      { label: 'Ablehnen', fn: () => L.respondJoin(r.userId, false).then(() => toast(r.name + ' wurde abgelehnt')) },
      { label: 'Annehmen', cls: 'pri', fn: () => L.respondJoin(r.userId, true).then(() => toast(r.name + ' spielt ab der nächsten Runde mit')) },
    ],
    onClose: () => setTimeout(pumpJoin, 300),
  });
}

/* ---------- Server-Ereignisse → Ansicht ---------- */
let lastPhase = '';
L.onLobby((ev) => {
  const st = G?.st;
  if (ev === 'state' && st) {
    const key = st.lobby.status + st.lobby.phase + st.lobby.round;
    if (lastPhase && key !== lastPhase && cur().n === 'lobby') fx(st.lobby.phase === 'question' ? 'card' : 'ok');
    lastPhase = key;
    pumpJoin();
  }
  if (ev === 'closed' && cur().n === 'lobby') toast('Die Lobby ist nicht mehr verfügbar.', true);
  if (cur().n === 'lobby' || cur().n === 'online' || cur().n === 'home') refresh();
});
voice.onVoice(() => {
  const el = q('.scr:not(.old) [data-live="vbar"]');
  if (el) el.innerHTML = vbar().s;
});
// Countdown bei eigener Verbindungsunterbrechung
setInterval(() => {
  if (G?.dcSince) {
    const el = q('.scr:not(.old) [data-live="dcs"]');
    if (el) el.textContent = String(dcLeft());
  }
}, 1000);
