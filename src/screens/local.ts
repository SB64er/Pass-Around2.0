/**
 * Lokale Spielmodi (ein Gerät, funktioniert offline):
 *  One Card – Karte antippen → nächste Frage.
 *  Wild Cards – ab 2 Spielern, feste Reihenfolge, Anzeige wer dran ist.
 *  Best Answer – ab 3 Spielern, Handy weitergeben, pro Spieler eine Stimme,
 *  Stimmen bleiben verborgen, danach Rundenrangliste und am Ende Top-3-Rangliste.
 */
import { html } from '../core/html';
import { I, avHTML, markSVG } from '../core/icons';
import { t } from '../core/i18n';
import { fx } from '../core/fx';
import { A, GUARD, INPUT, S, back, confirmD, cur, go, goHome, q, render, setErr, stack, toast, val } from '../core/ui';
import { countLocalRound, localPool, ls } from '../state/app';
import { draw, makeBag, type Bag } from '../game/bag';
import { finalRank, scoreRound } from '../game/scoring';
import type { LocalPlayer, ModeKey, PoolCard } from '../game/types';
import { KEYS, LIMITS, LOCAL_MIN, MODE_NAMES } from '../config';
import { finalRows, noCards, playCard, podium, rankRows, totalsRows, winTitle, type RankEntry } from './parts';

interface LocalGame {
  mode: ModeKey;
  players: LocalPlayer[];
  bag: Bag;
  round: number;
  idx: number;
  card: PoolCard | null;
  votes: Record<string, number>;
  left: number;
  scores: Record<string, number>;
  res: { list: RankEntry[]; void3: boolean } | null;
}
let LG: LocalGame | null = null;
let SETUP: { mode: 'wild' | 'best'; players: LocalPlayer[] } | null = null;

const uid = (p = 'p'): string => p + Math.random().toString(36).slice(2, 9);
const save = (): void => {
  try {
    sessionStorage.setItem(KEYS.localGame, JSON.stringify(LG));
  } catch {
    /* ignorieren */
  }
};
/** Nach einem Neuladen der Seite: laufendes lokales Spiel wiederherstellen. */
export function restoreLocalGame(): boolean {
  try {
    const g = JSON.parse(sessionStorage.getItem(KEYS.localGame) || 'null') as LocalGame | null;
    if (g && g.bag) {
      LG = g;
      return true;
    }
  } catch {
    /* ignorieren */
  }
  return false;
}
export const localGameRoute = (): string => (LG?.res && LG.mode === 'best' ? 'lround' : 'lgame');

const MODES: [ModeKey, string, string, string][] = [
  ['one', 'One Card', 'Alle beantworten dieselbe Frage', '1 Handy · beliebig viele'],
  ['wild', 'Wild Cards', 'Jeder bekommt seine eigene Frage', 'ab 2 Spielern'],
  ['best', 'Best Answer', 'Abstimmen, wer die beste Antwort hat', 'ab 3 Spielern · Punkte'],
];
const modeArt = (i: number) =>
  i === 0
    ? html`<i></i>${I('cards')}`
    : i === 1
      ? html`<i class="e" style="transform:rotate(-12deg)"></i><i class="d" style="transform:rotate(-6deg)"></i><i style="transform:rotate(6deg)"></i>`
      : html`<i class="e" style="transform:translate(6px,6px)"></i><i></i>${I('star')}`;

S.modes = () =>
  html`${topBar(t('Spielmodus wählen'))}<div class="body"><div class="stack">
 ${MODES.map(([k, n, d, m], i) => html`<button class="mode" data-a="pickMode" data-v="${k}"><span class="mc">${modeArt(i)}</span><span style="flex:1"><b>${n}</b><small>${t(d)}</small><span class="meta">${m}</span></span>${I('chev', 'chev')}</button>`)}
 </div><p class="hint" style="margin-top:18px">${localPool().length} Karten aus deinen aktiven Decks · ändern unter Einstellungen › Kartenauswahl</p></div>`;
function topBar(title: string) {
  return html`<div class="top lt" data-lt="${title}"><button class="ib" data-a="back" aria-label="Zurück">${I('home')}</button><h2>${title}</h2><span class="sp"></span></div>`;
}

A.pickMode = (k) => {
  fx();
  if (k === 'one') return startLocal('one', []);
  const mode = k as 'wild' | 'best';
  const saved = ls.get<LocalPlayer[]>(KEYS.setup);
  SETUP = { mode, players: SETUP?.mode === mode ? SETUP.players : (saved ?? []).map((p) => ({ ...p })) };
  go('setup');
};

function startLocal(mode: ModeKey, players: LocalPlayer[]): void {
  const bag = makeBag(localPool());
  LG = { mode, players, bag, round: 1, idx: 0, card: null, votes: {}, left: players.length, scores: Object.fromEntries(players.map((p) => [p.id, 0])), res: null };
  LG.card = draw(bag);
  if (LG.card) countLocalRound();
  save();
  go('lgame');
}

/* Spielvorbereitung (Wild Cards / Best Answer) */
S.setup = () => {
  if (!SETUP) return S.modes({});
  const m = SETUP.mode, min = LOCAL_MIN[m], n = SETUP.players.length;
  return html`<div class="top lt" data-lt="${MODE_NAMES[m]}"><button class="ib" data-a="back" aria-label="Zurück">${I('back')}</button><h2>${MODE_NAMES[m]}</h2><span class="sp"></span></div>
 <div class="body"><div class="lbl">${t('Spieler')} (${n}) · mindestens ${min}</div>
 <div class="grp" id="plist">${SETUP.players.length ? SETUP.players.map((p, i) => html`<div class="row"><span class="pl" style="width:28px;font-weight:800;color:var(--mut)">${i + 1}</span>${avHTML(p.name, i)}<input class="inp" style="min-height:42px;border-width:1px" value="${p.name}" data-edit="${p.id}" data-inp="pname" maxlength="${LIMITS.playerName}" aria-label="Name Spieler ${i + 1}"><button class="ib gh" data-a="rmP" data-v="${p.id}" aria-label="Entfernen">${I('x')}</button></div>`) : html`<div class="row"><span class="t2">Noch keine Spieler eingetragen.</span></div>`}</div>
 <div style="display:flex;gap:8px;margin-top:12px"><input class="inp" id="newP" maxlength="${LIMITS.playerName}" placeholder="Spielername" enterkeyhint="done" data-enter="addP"><button class="btn sm pri" data-a="addP" style="min-height:50px" aria-label="${t('Spieler hinzufügen')}">${I('plus')}</button></div>
 <div class="err" id="setErr" role="alert"></div>
 <p class="hint">Die Reihenfolge entspricht der Eintragung${m === 'wild' ? ' und bleibt während des ganzen Spiels gleich' : ''}. Namen kannst du direkt antippen und ändern.</p>
 </div><div class="foot"><button class="btn pri" data-a="startSetup" ${n < min ? 'disabled' : ''}>${t('Spiel starten')}</button></div>`;
};
INPUT.pname = (v, el) => {
  const p = SETUP?.players.find((x) => x.id === el.dataset.edit);
  if (p) p.name = v.trim() || p.name;
};
A.addP = () => {
  if (!SETUP) return;
  const n = val('#newP').replace(/\s+/g, ' ');
  if (!n) return setErr('#setErr', 'Bitte einen Spielernamen eingeben.');
  if (SETUP.players.some((p) => p.name.toLowerCase() === n.toLowerCase())) return setErr('#setErr', 'Dieser Name ist schon eingetragen.');
  SETUP.players.push({ id: uid(), name: n });
  fx();
  render();
  setTimeout(() => q<HTMLInputElement>('.scr:not(.old) #newP')?.focus(), 30);
};
A.rmP = (id) => {
  if (!SETUP) return;
  SETUP.players = SETUP.players.filter((p) => p.id !== id);
  render();
};
A.startSetup = () => {
  if (!SETUP) return;
  let bad = false;
  document.querySelectorAll<HTMLInputElement>('.scr:not(.old) [data-edit]').forEach((el) => {
    const p = SETUP!.players.find((x) => x.id === el.dataset.edit);
    const v = el.value.trim().replace(/\s+/g, ' ');
    if (!v) bad = true;
    else if (p) p.name = v;
  });
  if (bad) return setErr('#setErr', 'Leere Spielernamen sind nicht erlaubt.');
  const names = SETUP.players.map((p) => p.name.toLowerCase());
  if (new Set(names).size !== names.length) return setErr('#setErr', 'Jeder Name darf nur einmal vorkommen.');
  if (SETUP.players.length < LOCAL_MIN[SETUP.mode]) return setErr('#setErr', `Mindestens ${LOCAL_MIN[SETUP.mode]} Spieler nötig.`);
  ls.set(KEYS.setup, SETUP.players);
  fx('ok');
  startLocal(SETUP.mode, SETUP.players.map((p) => ({ ...p })));
};

S.lgame = () => {
  const g = LG;
  if (!g) return S.modes({});
  const title = MODE_NAMES[g.mode];
  const right = html`<button class="ib" data-a="leaveLocal" aria-label="Zur Startseite">${I('home')}</button>`;
  const top = (tt: string) => html`<div class="top"><span class="sp"></span><h2>${tt}</h2>${right}</div>`;
  if (!g.card) return html`${top(title)}<div class="body">${noCards()}</div>`;
  if (g.mode === 'one') return html`${top(title)}<div class="stage">${playCard(g.card)}<div class="tapHint">${t('Tippe auf die Karte für die nächste Frage')}</div></div><div style="height:calc(var(--sb) + 12px)"></div>`;
  if (g.mode === 'wild') {
    const p = g.players[g.idx];
    return html`${top(title)}<div class="stage"><div class="whose"><small>Runde ${g.round}</small><b><span>${p.name}</span> ${t('ist dran')}</b></div>${playCard(g.card, { who: 'Runde ' + g.round })}<div class="tapHint">Antworten, dann Karte antippen · als Nächstes ${g.players[(g.idx + 1) % g.players.length].name}</div></div><div style="height:calc(var(--sb) + 12px)"></div>`;
  }
  return html`${top(title + ' · Runde ' + g.round)}
 <div class="body">
 <div class="qcard"><div class="ch"><span>${g.card.deck}</span>${markSVG({ fill: 'currentColor', gap: 'var(--g)' })}</div><div class="q">${g.card.text}</div></div>
 <div class="prog">${t('Verbleibende Stimmen')} <b>${g.left}</b></div>
 <p class="hint" style="text-align:center;margin:0 16px 16px">Alle antworten mündlich. Dann iPhone weitergeben – jede Person tippt ihren Favoriten an.</p>
 <div class="vlist">${g.players.map((p, i) => html`<button class="vbtn" data-a="lvote" data-v="${p.id}">${avHTML(p.name, i, 'sm')}<span>${p.name}</span></button>`)}</div>
 </div>`;
};
GUARD.lgame = 'leaveLocal';
GUARD.lround = 'leaveLocal';
GUARD.lfinal = 'endLocal';

A.cardTap = () => {
  const r = cur().n;
  if (r === 'lgame') return nextLocal();
  return A.oFlip?.('', document.body);
};
let animating = false;
function nextLocal(): void {
  const g = LG;
  if (!g || g.mode === 'best' || animating) return;
  animating = true;
  const el = q('.scr:not(.old) #pc');
  if (el) {
    el.classList.remove('in');
    el.classList.add('out');
  }
  fx('card');
  setTimeout(() => {
    animating = false;
    if (g.mode === 'wild') {
      g.idx = (g.idx + 1) % g.players.length;
      if (g.idx === 0) g.round++;
    }
    g.card = draw(g.bag);
    countLocalRound();
    save();
    render('none');
  }, 260);
}
A.lvote = (id, el) => {
  const g = LG;
  if (!g || g.left <= 0) return;
  g.votes[id] = (g.votes[id] || 0) + 1;
  g.left--;
  fx('vote');
  el.classList.remove('hit');
  void el.offsetWidth;
  el.classList.add('hit');
  toast(g.left ? 'Stimme gezählt – iPhone weitergeben' : 'Alle Stimmen vergeben');
  const pr = q('.scr:not(.old) .prog b');
  if (pr) pr.textContent = String(g.left);
  save();
  if (g.left === 0)
    setTimeout(() => {
      const r = scoreRound(g.players.map((p) => ({ id: p.id, name: p.name, votes: g.votes[p.id] || 0 })));
      const list: RankEntry[] = r.scores.map((s) => {
        const i = g.players.findIndex((p) => p.id === s.id);
        return { id: s.id, name: g.players[i].name, av: i, votes: s.votes, pts: s.points, place: s.place };
      });
      list.forEach((e) => (g.scores[e.id] += e.pts));
      g.res = { list, void3: r.voided };
      countLocalRound();
      save();
      go('lround');
    }, 500);
};
A.leaveLocal = () => {
  const g = LG;
  const end = () => {
    LG = null;
    save();
    goHome();
  };
  if (g && g.mode === 'best' && Object.values(g.scores).some((v) => v > 0)) confirmD('Spiel verlassen?', 'Der aktuelle Punktestand geht verloren.', 'Verlassen', end);
  else end();
};
A.endLocal = () => {
  LG = null;
  save();
  goHome();
};

const totals = (g: LocalGame) => finalRank(g.players.map((p) => ({ id: p.id, name: p.name, pts: g.scores[p.id] })));
S.lround = () => {
  const g = LG;
  if (!g || !g.res || !g.card) return S.lgame({});
  const r = g.res;
  return html`<div class="top"><span class="sp"></span><h2>${t('Rundenrangliste')}</h2><span class="sp"></span></div><div class="body">
 <div class="mini"><span class="dk"></span><span class="qq">${g.card.text}</span></div>
 ${r.void3 ? html`<div class="mini warn">Drei oder mehr Spieler teilen sich einen Platz – in dieser Runde gibt es keine Punkte.</div>` : ''}
 ${rankRows(r.list)}
 <div class="lbl">Zwischenstand</div>
 ${totalsRows(totals(g))}
 </div><div class="foot"><button class="btn" data-a="lEnd">${t('Spiel beenden')}</button><button class="btn pri" data-a="lNext">${t('Nächste Karte')}</button></div>`;
};
A.lNext = () => {
  const g = LG;
  if (!g) return;
  g.votes = {};
  g.left = g.players.length;
  g.round++;
  g.res = null;
  g.card = draw(g.bag);
  save();
  if (stack().length > 1 && stack()[stack().length - 2].n === 'lgame') back(true);
  else go('lgame');
};
A.lEnd = () => {
  fx('ok');
  go('lfinal');
};
S.lfinal = () => {
  const g = LG;
  if (!g) return S.modes({});
  const list = totals(g);
  return html`<div class="top"><span class="sp"></span><h2>${t('Spielrangliste')}</h2><span class="sp"></span></div><div class="body"><h1 class="win">${winTitle(list, 'Unentschieden')}</h1>
 <p class="hint" style="text-align:center">${g.round} ${g.round === 1 ? 'Runde' : 'Runden'} gespielt</p>${podium(list)}
 ${finalRows(list)}
 </div><div class="foot"><button class="btn pri" data-a="endLocal">${I('home')} ${t('Zur Startseite')}</button></div>`;
};
