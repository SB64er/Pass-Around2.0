/** Wiederverwendbare Bausteine der Bildschirme (Markup wie im Prototyp). */
import { html, type Html } from '../core/html';
import { I, avHTML, markSVG } from '../core/icons';
import { t } from '../core/i18n';
import { kindLabel } from '../state/app';
import type { Deck, PoolCard } from '../game/types';

export function dkIcon(d: Pick<Deck, 'kind' | 'id' | 'name'> & { on?: boolean }): Html {
  const sd = d.kind === 'sdeck' || d.kind === 'sdeckOwn';
  const cls = sd ? 'sd' : d.kind === 'extra' ? 'ex' : '';
  const inner = d.kind === 'std' ? d.id.replace('std', '') : sd ? I('lock') : d.kind === 'extra' ? I('link') : d.name.trim().slice(0, 1).toUpperCase();
  return html`<span class="dkic ${cls} ${d.on === false ? 'off' : ''}">${inner}</span>`;
}

export function deckRow(d: Deck): Html {
  const sd = d.kind === 'sdeck' || d.kind === 'sdeckOwn';
  return html`<div class="row">${dkIcon(d)}<button class="tx" data-a="openDeck" data-v="${d.id}" style="background:none;border:0;text-align:left;cursor:pointer;padding:2px 0;color:var(--ink)">
 <span class="t1" style="display:block">${d.name} ${sd ? html`<span class="pill sd">SDeck</span>` : ''} ${d.kind === 'extra' ? html`<span class="pill ${d.live ? 'ok' : ''}">${d.live ? 'Live' : 'Kopie'}</span>` : ''}</span>
 <span class="t2" style="display:block">${kindLabel(d.kind)} · ${d.enabledCount}/${d.cards.length} Karten aktiv</span></button>
 <button class="tg ${d.on ? 'on' : ''}" data-a="tgDeck" data-v="${d.id}" role="switch" aria-checked="${d.on}" aria-label="${d.name} aktivieren"></button></div>`;
}

export const tgRow = (label: string, on: boolean, act: string, v = '', sub = ''): Html =>
  html`<div class="row"><span class="tx"><span class="t1">${label}</span>${sub ? html`<span class="t2" style="display:block">${sub}</span>` : ''}</span><button class="tg ${on ? 'on' : ''}" data-a="${act}" data-v="${v}" role="switch" aria-checked="${!!on}" aria-label="${label}"></button></div>`;

export const linkRow = (label: string, act: string, v = '', sub = '', ic = ''): Html =>
  html`<button class="row tap" data-a="${act}" data-v="${v}">${ic ? I(ic) : ''}<span class="tx"><span class="t1">${label}</span>${sub ? html`<span class="t2" style="display:block">${sub}</span>` : ''}</span>${I('chev', 'chev')}</button>`;

export const cardFront = (c: PoolCard, foot = ''): Html =>
  html`<div class="ch"><span>${c.deck}</span>${markSVG({ fill: 'currentColor', gap: 'var(--g)' })}</div><div class="q">${c.text}</div><div class="cf"><span class="w">pass around</span><span>${foot}</span></div>`;

export const playCard = (c: PoolCard, o: { anim?: string; who?: string } = {}): Html =>
  html`<div class="cw"><span class="u u2"></span><span class="u u1"></span><div class="pc ${o.anim ?? 'in'}" id="pc" data-a="cardTap" role="button" tabindex="0" aria-label="Karte: ${c.text}"><div class="face">${cardFront(c, o.who ?? '')}</div></div></div>`;

export const noCards = (): Html =>
  html`<div class="empty" style="padding-top:10vh">${I('cards')}<h3 style="color:var(--ink);margin-bottom:8px">Keine spielbaren Karten</h3><p>Alle Decks oder Karten sind deaktiviert. Aktiviere mindestens eine Karte.</p><div class="stack" style="margin-top:16px"><button class="btn pri" data-a="nav" data-v="localDecks">Einstellungen › Kartenauswahl</button><button class="btn" data-a="nav" data-v="cards">Kartenverwaltung</button></div></div>`;

export interface RankEntry {
  id: string;
  name: string;
  av?: number;
  votes: number;
  pts: number;
  place: number;
  note?: string;
}
export function rankRows(list: readonly RankEntry[], o: { click?: boolean } = {}): Html {
  return html`<div class="grp">${list.map((e) => {
    const inner = html`<span class="pl ${e.votes > 0 || e.pts > 0 ? 'p' + e.place : ''}">${e.place}</span>${avHTML(e.name, e.av ?? 0, 'sm')}
 <span class="tx" style="flex:1"><span class="t1" style="font-weight:800">${e.name}</span>${e.note ? html`<span class="t2" style="display:block">${e.note}</span>` : ''}</span>
 <span class="pts">+${e.pts}<small>${e.votes} ${e.votes === 1 ? 'Stimme' : 'Stimmen'}</small></span>${o.click ? I('chev', 'chev') : ''}`;
    return o.click
      ? html`<button class="row tap rk" data-a="showAns" data-v="${e.id}" style="border-left:0;border-right:0;border-top:0;width:100%;text-align:left;">${inner}</button>`
      : html`<div class="rk">${inner}</div>`;
  })}</div>`;
}

export interface FinalEntry {
  id: string;
  name: string;
  pts: number;
  place: number;
}
export function podium(list: readonly FinalEntry[]): Html {
  const top3 = list.filter((e) => e.place <= 3).slice(0, 3);
  const order = [top3[1], top3[0], top3[2]].filter(Boolean);
  const h: Record<number, number> = { 1: 100, 2: 72, 3: 52 };
  return html`<div class="podium">${order.map((e) => html`<div class="pod"><span class="nm">${e.name}</span><span class="pp">${e.pts} Punkte</span><div class="blk b${e.place}" style="height:${h[e.place] ?? 40}%">${e.place}</div></div>`)}</div>`;
}

export const totalsRows = (list: readonly FinalEntry[], meId?: string): Html =>
  html`<div class="grp">${list.map((e) => html`<div class="rk"><span class="pl">${e.place}</span><span class="tx" style="flex:1;font-weight:700">${e.name}${e.id === meId ? ' (du)' : ''}</span><span class="pts">${e.pts} P</span></div>`)}</div>`;

export const finalRows = (list: readonly FinalEntry[], meId?: string): Html =>
  html`<div class="grp">${list.filter((e) => e.place <= 3).map((e) => html`<div class="rk"><span class="pl p${e.place}">${e.place}</span><span class="tx" style="flex:1;font-weight:800">${e.name}${e.id === meId ? ' (du)' : ''}</span><span class="pts">${e.pts} P</span></div>`)}</div>`;

export const winTitle = (list: readonly FinalEntry[], none: string): Html =>
  list[0] && list[0].pts > 0
    ? html`<span>${list.filter((e) => e.place === 1).map((e) => e.name).join(' & ')}</span> gewinnt`
    : html`${none}`;

export { t };
