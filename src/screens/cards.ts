/** Kartenbereich: Standarddecks, eigene Decks/Karten, Zusatzdecks, SDecks, «Meine Decks». */
import { html, type Html } from '../core/html';
import { I } from '../core/icons';
import { t } from '../core/i18n';
import { fx } from '../core/fx';
import { A, INPUT, S, back, closeSheet, confirmD, cur, drawOv, go, q, render, setErr, sheet, top, toast, val } from '../core/ui';
import {
  allDecks, deckById, isCreator, isLocalOnly, kindLabel, libCall, libCallWith, ownDeck, ownDecks, setCardOn, setDeckOn,
} from '../state/app';
import { rpc } from '../online/client';
import { AppError, errorText } from '../online/errors';
import { LIMITS } from '../config';
import type { Deck } from '../game/types';
import { deckRow, dkIcon } from './parts';

const needServer = (): void => {
  if (isLocalOnly()) throw new AppError('NO_BACKEND');
};

S.cards = () => {
  const d = allDecks();
  const c = (k: string[]) => d.filter((x) => k.includes(x.kind));
  const std = c(['std']);
  const sec: [string, string, string, string, Html | string][] = [
    ['std', 'Standarddecks', `${std.length} Decks · ${std.reduce((n, x) => n + x.cards.length, 0)} Karten`, '', String(std.reduce((n, x) => n + x.cards.length, 0))],
    ['own', 'Eigene Karten', `${c(['own', 'sdeckOwn']).length} eigene Decks`, '', I('edit')],
    ['extra', 'Zusatzdecks', `${c(['extra']).length} installiert · per Deck-Code`, 'ex', I('link')],
    ['sdeck', 'SDecks', `${c(['sdeck']).length} installiert · geheim`, 'sd', I('lock')],
  ];
  // ohne Server: Zusatzdecks/SDecks (Codes) nicht verfügbar
  if (isLocalOnly()) sec.splice(2, 2);
  return html`${top(t('Karten'))}<div class="body">
 <button class="tile" style="min-height:120px;margin-bottom:22px;background:var(--g);color:var(--gI)" data-a="cardSec" data-v="mine"><span class="ic" style="color:var(--gI)">${I('search')}</span><span><b>${t('Meine Decks')}</b><small style="color:rgba(4,20,11,.66)">${d.length} Decks · ${d.filter((x) => x.on).length} aktiv · suchen & filtern</small></span></button>
 <div class="grp">${sec.map(([k, n, dsc, cls, ic]) => html`<button class="row tap" data-a="cardSec" data-v="${k}"><span class="dkic ${cls}">${ic}</span><span class="tx"><span class="t1">${t(n)}</span><span class="t2" style="display:block">${dsc}</span></span>${I('chev', 'chev')}</button>`)}</div></div>`;
};
A.cardSec = (k) => {
  fx();
  if (k === 'std') go('deckList', { kinds: ['std'], title: 'Standarddecks' });
  else if (k === 'own') go('ownDecks');
  else if (k === 'extra') go('extra');
  else if (k === 'sdeck') go('sdecks');
  else go('mine', { q: '', f: 'all' });
};

S.deckList = (p) => {
  const kinds = p.kinds as string[];
  const ds = allDecks().filter((d) => kinds.includes(d.kind));
  return html`${top(t(String(p.title)))}<div class="body"><p class="hint">Standarddecks sind fest vorgegeben. Ganze Decks und einzelne Karten kannst du aktivieren oder deaktivieren.</p><div class="grp">${ds.map(deckRow)}</div></div>`;
};
A.tgDeck = (id) => {
  const d = deckById(id);
  if (!d) return;
  setDeckOn(id, !d.on);
  fx();
  render();
};
A.openDeck = (id) => {
  fx();
  go('deck', { id });
};
A.tgCard = (v) => {
  const [did, cid] = v.split('|');
  const d = deckById(did);
  if (!d) return;
  setCardOn(did, cid, d.off.has(cid));
  fx();
  render();
};

S.deck = (p) => {
  const d = deckById(String(p.id));
  if (!d) return html`${top('Deck')}<div class="body"><div class="empty">Dieses Deck ist nicht mehr verfügbar.</div></div>`;
  const own = d.kind === 'own' || d.kind === 'sdeckOwn';
  const menu = own
    ? html`<button class="ib" data-a="deckMenu" data-v="${d.id}" aria-label="Deck-Optionen">${I('menu')}</button>`
    : d.kind === 'extra' || d.kind === 'sdeck'
      ? html`<button class="ib" data-a="instMenu" data-v="${d.id}" aria-label="Deck-Optionen">${I('menu')}</button>`
      : undefined;
  return html`${top(d.name, { right: menu })}<div class="body">
 <div class="dhead">${dkIcon(d)}<span style="flex:1"><b style="font:700 18px/1.2 var(--br)">${kindLabel(d.kind)}</b>${d.creator ? html`<span class="t2" style="display:block">von ${d.creator}</span>` : ''}<span class="t2" style="display:block">${d.cards.length} Karten · ${d.enabledCount} aktiviert${d.kind === 'extra' ? ` · ${d.orphaned ? 'Original gelöscht – feste Kopie' : d.live ? 'Live-Synchronisation an' : 'Feste Kopie'}` : ''}${d.kind === 'sdeck' ? ' · immer live' : ''}</span></span>
 <button class="tg ${d.on ? 'on' : ''}" data-a="tgDeck" data-v="${d.id}" role="switch" aria-checked="${d.on}" aria-label="Deck aktivieren"></button></div>
 ${!d.on ? html`<p class="hint">Deck ist deaktiviert – die Einzel-Aktivierungen bleiben erhalten.</p>` : ''}
 ${own ? html`<button class="btn pri" style="width:100%;margin:6px 0 10px" data-a="newCard" data-v="${d.id}">${I('plus')} Neue Karte</button>` : ''}
 <div class="grp">${d.cards.length ? d.cards.map((c, i) => html`<div class="cardrow ${d.off.has(c.id) ? 'off' : ''}"><span class="pill" style="margin-top:2px">${i + 1}</span><span class="tx">${c.text}</span>
 ${own ? html`<button class="ib gh" style="width:36px;height:36px" data-a="cardMenu" data-v="${d.id}|${c.id}" aria-label="Karten-Optionen">${I('menu')}</button>` : ''}
 <button class="tg ${d.off.has(c.id) ? '' : 'on'}" data-a="tgCard" data-v="${d.id}|${c.id}" role="switch" aria-checked="${!d.off.has(c.id)}" aria-label="Karte aktivieren"></button></div>`) : html`<div class="empty">Dieses Deck ist leer.${own ? ' Erstelle die erste Karte.' : ''}</div>`}</div>
 ${d.kind === 'std' ? html`<p class="hint">Standardkarten können nicht bearbeitet oder gelöscht werden.</p>` : ''}
 ${d.kind === 'extra' || d.kind === 'sdeck' ? html`<p class="hint">Installierte Karten können nicht bearbeitet oder gelöscht werden.</p>` : ''}
 </div>`;
};

/* Eigene Decks */
S.ownDecks = () => {
  const ds = allDecks().filter((d) => d.kind === 'own' || d.kind === 'sdeckOwn');
  return html`${top(t('Eigene Karten'), { right: html`<button class="ib" data-a="newDeck" aria-label="Neues Deck">${I('plus')}</button>` })}<div class="body">
 ${ds.length ? html`<div class="grp">${ds.map(deckRow)}</div>` : html`<div class="empty">${I('edit')}<p>Noch keine eigenen Decks.<br>Erstelle ein Deck und fülle es mit deinen Fragen.</p></div>`}
 <button class="btn pri" style="width:100%;margin-top:14px" data-a="newDeck">${I('plus')} Neues Deck erstellen</button>
 ${isLocalOnly() ? html`<p class="hint">Deine Decks werden nur auf diesem Gerät gespeichert. Teilen per Code ist in dieser Version nicht verfügbar.</p>` : ''}
 ${isCreator() ? html`<p class="hint">${I('lock')} Ersteller-Status: Ein Deck-Name mit der Endung <b>.sdeck</b> erstellt ein geheimes SDeck.</p>` : ''}
 </div>`;
};
A.newDeck = () =>
  sheet(() => html`${top('Neues Deck', { backAct: 'closeSheet' })}<div class="body"><input class="inp" id="dkName" maxlength="${LIMITS.deckName + 6}" placeholder="Deck-Name" data-enter="createDeck"><div class="err" id="dkErr" role="alert"></div><button class="btn pri" style="width:100%;margin-top:8px" data-a="createDeck">Erstellen</button></div>`);
A.createDeck = async () => {
  const n = val('#dkName');
  if (!n) return setErr('#dkErr', 'Der Deck-Name darf nicht leer sein.');
  if (/\.sdeck$/i.test(n) && !isCreator()) return setErr('#dkErr', 'Nur autorisierte Ersteller können SDecks erstellen. Wähle einen anderen Namen.');
  let r: { id: string };
  try {
    r = await libCallWith<{ id: string }>('create_deck', { p_name: n });
  } catch (e) {
    return setErr('#dkErr', errorText(e));
  }
  closeSheet();
  fx('ok');
  toast(/\.sdeck$/i.test(n) ? 'SDeck erstellt' : 'Deck erstellt');
  go('deck', { id: r.id });
};
A.deckMenu = (id) => {
  const d0 = ownDeck(id);
  if (!d0) return;
  sheet(() => {
    const d = ownDeck(id);
    if (!d) return html``;
    return html`${top(d.name, { backAct: 'closeSheet' })}<div class="body"><div class="grp">
 <button class="row tap" data-a="renameDeck" data-v="${id}">${I('edit')}<span class="tx t1">Deck umbenennen</span></button>
 ${d.sdeck
    ? html`<button class="row tap" data-a="sdCodes" data-v="${id}">${I('lock')}<span class="tx"><span class="t1">SDeck-Codes verwalten</span><span class="t2" style="display:block">Einmal-Codes generieren · Zugriff entziehen</span></span></button>`
    : isLocalOnly() ? '' : html`<button class="row tap" data-a="shareDeck" data-v="${id}">${I('share')}<span class="tx"><span class="t1">Deck teilen</span><span class="t2" style="display:block">${d.code ? 'Code: ' + d.code : 'Deck-Code generieren'}</span></span></button>`}
 <button class="row tap" data-a="delDeck" data-v="${id}" style="color:var(--bad)">${I('trash')}<span class="tx t1">Deck löschen</span></button></div></div>`;
  });
};
A.renameDeck = (id) => {
  const d = ownDeck(id);
  if (!d) return;
  sheet(() => html`${top('Umbenennen', { backAct: 'closeSheet' })}<div class="body"><input class="inp" id="rnName" maxlength="${LIMITS.deckName}" value="${d.name}" data-enter="doRename"><div class="err" id="rnErr" role="alert"></div><button class="btn pri" style="width:100%;margin-top:8px" data-a="doRename" data-v="${id}">${t('Speichern')}</button></div>`);
};
A.doRename = async (id) => {
  const n = val('#rnName').replace(/\.sdeck$/i, '').trim();
  if (!n) return setErr('#rnErr', 'Der Deck-Name darf nicht leer sein.');
  try {
    await libCall('rename_deck', { p_deck: id || (cur().p.id as string), p_name: n });
  } catch (e) {
    return setErr('#rnErr', errorText(e));
  }
  closeSheet();
  render();
};
A.delDeck = (id) => {
  const d = ownDeck(id);
  if (!d) return;
  closeSheet();
  confirmD('Deck löschen?', `«${d.name}» mit ${d.cards.length} Karten wird endgültig gelöscht.${d.code ? ' Wer das Deck installiert hat, behält eine feste Kopie.' : ''}`, t('Löschen'), async () => {
    await libCall('delete_deck', { p_deck: id });
    toast('Deck gelöscht');
    if (cur().n === 'deck') back();
    else render();
  });
};
A.shareDeck = async (id) => {
  const r = await libCallWith<{ code: string }>('share_deck', { p_deck: id });
  const d = ownDeck(id);
  sheet(() => html`${top('Deck teilen', { backAct: 'closeSheet' })}<div class="body" style="text-align:center"><p class="hint">Freunde können «${d?.name ?? ''}» unter Karten › Zusatzdecks mit diesem Code installieren. Der Code ist mehrfach verwendbar.</p><div class="code" style="margin:18px 0;font-size:30px">${r.code}</div><button class="btn pri" style="width:100%" data-a="copy" data-v="${r.code}">${I('copy')} Code kopieren</button></div>`);
};

/* Karten bearbeiten */
A.newCard = (did) => cardEditor(did, null);
function cardEditor(did: string, cid: string | null): void {
  const d = ownDeck(did);
  const c = cid ? d?.cards.find((x) => x.id === cid) : null;
  sheet(() => html`${top(c ? 'Karte bearbeiten' : 'Neue Karte', { backAct: 'closeSheet' })}<div class="body"><textarea class="inp" id="cText" maxlength="${LIMITS.card}" placeholder="Deine Frage …">${c ? c.text : ''}</textarea><div class="err" id="cErr" role="alert"></div><button class="btn pri" style="width:100%;margin-top:8px" data-a="saveCard" data-v="${did}|${cid || ''}">${t('Speichern')}</button></div>`);
  setTimeout(() => q<HTMLTextAreaElement>('#cText')?.focus(), 250);
}
A.saveCard = async (v) => {
  const [did, cid] = v.split('|');
  const tx = val('#cText');
  if (!tx) return setErr('#cErr', 'Eine Fragekarte darf nicht leer sein.');
  try {
    if (cid) await libCall('update_card', { p_card: cid, p_text: tx });
    else await libCall('add_card', { p_deck: did, p_text: tx });
  } catch (e) {
    return setErr('#cErr', errorText(e));
  }
  closeSheet();
  fx('ok');
  render();
};
const sameKindOthers = (did: string) => {
  const src = ownDeck(did);
  return ownDecks().filter((x) => x.id !== did && x.sdeck === !!src?.sdeck);
};
A.cardMenu = (v) => {
  const [did] = v.split('|');
  const others = sameKindOthers(did);
  sheet(() => html`${top('Karte', { backAct: 'closeSheet' })}<div class="body"><div class="grp">
 <button class="row tap" data-a="editCard" data-v="${v}">${I('edit')}<span class="tx t1">Bearbeiten</span></button>
 <button class="row tap" data-a="dupCard" data-v="${v}">${I('dup')}<span class="tx t1">Duplizieren</span></button>
 <button class="row tap" data-a="moveCard" data-v="${v}" ${others.length ? '' : html`disabled style="opacity:.4"`}>${I('move')}<span class="tx"><span class="t1">In anderes Deck verschieben</span>${others.length ? '' : html`<span class="t2" style="display:block">Kein weiteres eigenes Deck vorhanden</span>`}</span></button>
 <button class="row tap" data-a="delCard" data-v="${v}" style="color:var(--bad)">${I('trash')}<span class="tx t1">Löschen</span></button></div></div>`);
};
A.editCard = (v) => {
  const [did, cid] = v.split('|');
  cardEditor(did, cid);
};
A.dupCard = async (v) => {
  await libCall('duplicate_card', { p_card: v.split('|')[1] });
  closeSheet();
  toast('Karte dupliziert');
  render();
};
A.delCard = (v) => {
  closeSheet();
  confirmD('Karte löschen?', 'Die Karte wird endgültig entfernt.', t('Löschen'), async () => {
    await libCall('delete_card', { p_card: v.split('|')[1] });
    render();
  });
};
A.moveCard = (v) => {
  const [did, cid] = v.split('|');
  const others = sameKindOthers(did);
  if (!others.length) return;
  sheet(() => html`${top('Verschieben nach', { backAct: 'closeSheet' })}<div class="body"><div class="grp">${others.map((o) => html`<button class="row tap" data-a="doMove" data-v="${cid}|${o.id}">${dkIcon({ id: o.id, name: o.name, kind: o.sdeck ? 'sdeckOwn' : 'own' })}<span class="tx t1">${o.name}</span>${I('chev', 'chev')}</button>`)}</div></div>`);
};
A.doMove = async (v) => {
  const [cid, to] = v.split('|');
  await libCall('move_card', { p_card: cid, p_to: to });
  closeSheet();
  toast('Verschoben nach «' + (ownDeck(to)?.name ?? '') + '»');
  render();
};

/* SDeck-Verwaltung (nur Ersteller, serverseitig geprüft) */
interface SdCodes { revoked: boolean; codes: { code: string; status: 'valid' | 'used' | 'revoked' }[] }
let sdState: { id: string; data: SdCodes } | null = null;
A.sdCodes = async (id) => {
  const data = await rpc<SdCodes>('sdeck_codes', { p_deck: id });
  sdState = { id, data };
  sheet(sdSheet);
};
function sdSheet(): Html {
  if (!sdState) return html``;
  const d = ownDeck(sdState.id);
  const { data } = sdState;
  return html`${top('SDeck «' + (d?.name ?? '') + '»', { backAct: 'closeSheet' })}<div class="body">
 ${data.revoked ? html`<div class="mini warn">Zugriff wurde allen Benutzern entzogen. Neue Codes ermöglichen neue Installationen.</div>` : ''}
 <div style="display:flex;gap:8px;align-items:center"><input class="inp" id="sdN" type="number" min="1" max="${LIMITS.sdeckCodesPerBatch}" value="3" style="width:90px" aria-label="Anzahl Codes"><button class="btn pri" data-a="genSd" data-v="${sdState.id}">Einmal-Codes generieren</button></div>
 <div class="lbl">Codes (${data.codes.length})</div>
 <div class="grp">${data.codes.length ? data.codes.map((c) => html`<div class="row"><span class="tx"><span class="t1" style="font-family:var(--br);letter-spacing:.06em">${c.code}</span><span class="t2" style="display:block">${c.status === 'used' ? 'verwendet – ungültig' : c.status === 'revoked' ? 'entzogen – ungültig' : 'noch gültig'}</span></span>${c.status === 'valid' ? html`<button class="ib gh" data-a="copy" data-v="${c.code}" aria-label="Kopieren">${I('copy')}</button>` : ''}</div>`) : html`<div class="row t2">Noch keine Codes generiert.</div>`}</div>
 <button class="btn dan" style="width:100%;margin-top:16px" data-a="revokeSd" data-v="${sdState.id}">Allen Benutzern Zugriff entziehen</button>
 <p class="hint">Jeder Code ist genau einmal verwendbar. Es gibt keine Übersicht, wer welchen Code verwendet hat.</p></div>`;
}
A.genSd = async (id) => {
  const n = Math.max(1, Math.min(LIMITS.sdeckCodesPerBatch, parseInt(val('#sdN'), 10) || 1));
  const data = await rpc<SdCodes>('sdeck_generate_codes', { p_deck: id, p_count: n });
  sdState = { id, data };
  fx('ok');
  toast(n + ' Codes generiert');
  drawOv();
};
A.revokeSd = (id) =>
  confirmD('Zugriff entziehen?', 'Das SDeck verschwindet bei allen Benutzern, die es installiert haben. Bereits ausgegebene, ungenutzte Codes werden ungültig.', 'Entziehen', async () => {
    const data = await rpc<SdCodes>('sdeck_revoke', { p_deck: id });
    sdState = { id, data };
    toast('Zugriff entzogen');
    setTimeout(drawOv, 0);
  });

/* Installierte Decks */
A.instMenu = (id) => {
  sheet(() => {
    const d = deckById(id);
    if (!d) return html``;
    return html`${top(d.name, { backAct: 'closeSheet' })}<div class="body"><div class="grp">
 ${d.kind === 'extra'
    ? html`<div class="row">${I('sync')}<span class="tx"><span class="t1">Live-Synchronisation</span><span class="t2" style="display:block">${d.orphaned ? 'Original wurde gelöscht – nur feste Kopie' : d.live ? 'Änderungen des Erstellers werden übernommen' : 'Feste Kopie – zuletzt synchronisierter Stand'}</span></span><button class="tg ${d.live ? 'on' : ''}" data-a="tgLive" data-v="${id}" role="switch" aria-checked="${!!d.live}" aria-label="Live-Synchronisation" ${d.orphaned ? 'disabled' : ''}></button></div>`
    : html`<div class="row">${I('lock')}<span class="tx"><span class="t1">SDeck · immer live</span><span class="t2" style="display:block">Kann nicht bearbeitet, dupliziert oder weitergeteilt werden.</span></span></div>`}
 <button class="row tap" data-a="uninst" data-v="${id}" style="color:var(--bad)">${I('trash')}<span class="tx t1">Deinstallieren</span></button></div></div>`;
  });
};
A.tgLive = async (id) => {
  const d = deckById(id);
  if (!d) return;
  await libCall('set_install_live', { p_install: id, p_live: !d.live });
  toast(d.live ? 'Feste Kopie: zuletzt synchronisierter Stand bleibt' : 'Auf aktuellen Stand gebracht – live');
  fx();
  drawOv();
  render();
};
A.uninst = (id) => {
  closeSheet();
  confirmD('Deck deinstallieren?', 'Das Deck wird aus deiner Sammlung entfernt. Du kannst es später mit einem Code erneut installieren.', 'Deinstallieren', async () => {
    await libCall('uninstall_deck', { p_install: id });
    toast('Deinstalliert');
    if (cur().n === 'deck') back();
    else render();
  });
};

/* Zusatzdecks und SDecks installieren */
S.extra = () => {
  const ds = allDecks().filter((d) => d.kind === 'extra');
  return html`${top(t('Zusatzdecks'))}<div class="body"><div class="lbl">Deck-Code eingeben</div>
 <div style="display:flex;gap:8px"><input class="inp" id="xCode" placeholder="z. B. PA-AB12CD" autocapitalize="characters" autocomplete="off" style="text-transform:uppercase" maxlength="20" data-enter="findDeck"><button class="btn sm pri" style="min-height:50px" data-a="findDeck" data-v="extra" aria-label="${t('Suchen')}">${I('search')}</button></div>
 <div class="err" id="xErr" role="alert"></div>
 <p class="hint">Deck-Codes erhältst du von anderen Spielern (Eigene Karten › Deck teilen). Ein Code kann von vielen verwendet werden.</p>
 <div class="lbl">Installiert (${ds.length})</div>${ds.length ? html`<div class="grp">${ds.map(deckRow)}</div>` : html`<div class="empty" style="padding:20px">Noch keine Zusatzdecks installiert.</div>`}</div>`;
};
S.sdecks = () => {
  const ds = allDecks().filter((d) => d.kind === 'sdeck');
  return html`${top('SDecks')}<div class="body"><p class="hint">SDecks sind geheim und nicht über eine Suche auffindbar. Jeder Code funktioniert genau einmal.</p>
 <div class="lbl">Geheimen Deck-Code eingeben</div>
 <div style="display:flex;gap:8px"><input class="inp" id="xCode" placeholder="SD-XXXX-XXXX" autocapitalize="characters" autocomplete="off" style="text-transform:uppercase" maxlength="20" data-enter="findDeck"><button class="btn sm pri" style="min-height:50px" data-a="findDeck" data-v="sdeck" aria-label="Prüfen">${I('lock')}</button></div>
 <div class="err" id="xErr" role="alert"></div>
 <div class="lbl">Installierte SDecks (${ds.length})</div>${ds.length ? html`<div class="grp">${ds.map(deckRow)}</div>` : html`<div class="empty" style="padding:20px">Keine SDecks installiert.</div>`}</div>`;
};
interface Preview { deckId: string; name: string; creator: string; count: number }
let preview: (Preview & { code: string }) | null = null;
A.findDeck = async (kind) => {
  const k = kind || (cur().n === 'sdecks' ? 'sdeck' : 'extra');
  const code = val('#xCode').toUpperCase().replace(/\s/g, '');
  if (!code) return setErr('#xErr', 'Bitte einen Deck-Code eingeben.');
  needServer();
  setErr('#xErr', '');
  if (k === 'extra') {
    let p: Preview;
    try {
      p = await rpc<Preview>('preview_deck', { p_code: code });
    } catch (e) {
      return setErr('#xErr', errorText(e));
    }
    preview = { ...p, code };
    sheet(() => html`${top('Deck gefunden', { backAct: 'closeSheet' })}<div class="body"><div class="mini"><span><b class="qq">${p.name}</b><span style="display:block;font-size:14px;opacity:.7">von ${p.creator} · ${p.count} Karten</span></span></div>
  <div class="grp"><div class="row">${I('sync')}<span class="tx"><span class="t1">Live-Synchronisation</span><span class="t2" style="display:block">An: Änderungen des Erstellers werden übernommen. Aus: feste Kopie vom heutigen Stand.</span></span><button class="tg on" id="liveTg" data-a="tgSelf" role="switch" aria-checked="true" aria-label="Live-Synchronisation"></button></div></div>
  <button class="btn pri" style="width:100%;margin-top:14px" data-a="install">${t('Installieren')}</button></div>`);
  } else {
    try {
      await libCall('redeem_sdeck', { p_code: code });
    } catch (e) {
      return setErr('#xErr', errorText(e));
    }
    fx('ok');
    toast('SDeck installiert');
    render();
  }
};
A.tgSelf = (_v, el) => {
  el.classList.toggle('on');
  el.setAttribute('aria-checked', String(el.classList.contains('on')));
};
A.install = async () => {
  if (!preview) return;
  const live = !!q('#liveTg')?.classList.contains('on');
  await libCall('install_deck', { p_code: preview.code, p_live: live });
  closeSheet();
  fx('ok');
  toast('«' + preview.name + '» installiert – siehe Meine Decks');
  preview = null;
  render();
};

/* Meine Decks: Suche und Filter */
const F: [string, string][] = [['all', 'Alle'], ['std', 'Standard'], ['own', 'Eigene'], ['extra', 'Zusatz'], ['sdeck', 'SDecks']];
const mineFilter = (f: string, qq: string) => (d: Deck) =>
  (f === 'all' || d.kind === f || (f === 'own' && d.kind === 'sdeckOwn') || (f === 'sdeck' && d.kind === 'sdeckOwn')) &&
  (!qq || d.name.toLowerCase().includes(qq) || (d.creator || '').toLowerCase().includes(qq));
const mineList = (ds: Deck[]) => (ds.length ? html`<div class="grp">${ds.map(deckRow)}</div>` : html`<div class="empty">Keine Decks gefunden.</div>`);
S.mine = (p) => {
  const qq = String(p.q || '').toLowerCase(), f = String(p.f || 'all');
  return html`${top(t('Meine Decks'))}<div class="body"><input class="inp" id="mq" placeholder="Decks durchsuchen" value="${String(p.q || '')}" data-inp="mineQ" type="search" aria-label="Decks durchsuchen">
 <div class="chips" style="margin-top:10px" role="tablist">${F.map(([k, l]) => html`<button class="${f === k ? 'on' : ''}" data-a="mineF" data-v="${k}" role="tab" aria-selected="${f === k}">${l}</button>`)}</div>
 <div id="mineList">${mineList(allDecks().filter(mineFilter(f, qq)))}</div></div>`;
};
A.mineF = (k) => {
  cur().p.f = k;
  render();
};
INPUT.mineQ = (v) => {
  const p = cur().p;
  p.q = v;
  const el = q('.scr:not(.old) #mineList');
  if (el) el.innerHTML = mineList(allDecks().filter(mineFilter(String(p.f || 'all'), v.toLowerCase()))).s;
};
