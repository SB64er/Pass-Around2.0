/**
 * Anwendungszustand: Konto, Einstellungen, Deck-Bibliothek, Freunde, Benachrichtigungen.
 *
 * Offline-first: Profil, Bibliothek und Aktivierungen werden lokal zwischengespeichert, damit
 * lokale Spiele ohne Internet funktionieren. Änderungen an Aktivierungen werden lokal sofort
 * übernommen und später mit dem Server abgeglichen (last-write-wins per Zeitstempel).
 * Alles, was andere Benutzer betrifft (eigene Decks, Codes, Freunde, Lobbys), läuft über
 * den Server und benötigt eine Verbindung.
 */
import { localLibCall } from './localLib';
import { STANDARD_DECKS } from '../data/standardDecks';
import type { Card, Deck, DeckKind, PoolCard } from '../game/types';
import { KEYS, VERSION, type NotifCat } from '../config';
import { setLang } from '../core/i18n';
import { setFxPrefs } from '../core/fx';
import { backendConfigured, getSession, isOnline, restoreSession, rpc, sb, signInAnon, signOutLocal } from '../online/client';
import { AppError } from '../online/errors';

// ---------------------------------------------------------------------------
// Typen
// ---------------------------------------------------------------------------
export interface Stats { online: number; rounds: number; baWins: number; points: number }
export interface Profile {
  id: string;
  name: string;
  avatar: number;
  isCreator: boolean;
  settings: Partial<Settings>;
  stats: Stats;
  best: { q: string; a: string; votes: number } | null;
}
export interface Settings {
  lang: 'de' | 'en';
  theme: 'light' | 'dark' | 'system';
  haptic: boolean;
  sound: boolean;
  notif: Record<NotifCat, boolean>;
}
interface OwnDeck { id: string; name: string; sdeck: boolean; color: string; code: string | null; version: number; cards: Card[] }
interface Install { id: string; kind: 'extra' | 'sdeck'; deckId: string | null; live: boolean; orphaned: boolean; name: string; creator: string; color: string; cards: Card[] }
export interface Pref { on: boolean; off: string[]; at: string }
interface Library { own: OwnDeck[]; installs: Install[]; prefs: Record<string, Pref>; isCreator: boolean; sdeckLeaseUntil: string | null }
export interface UserBrief { id: string; name: string; avatar: number; online: boolean; rel?: 'friend' | 'sent' | 'incoming' | 'none' }
export interface Social { friends: UserBrief[]; incoming: UserBrief[]; outgoing: UserBrief[] }
export interface Notif { id: string; cat: NotifCat; text: string; data: Record<string, string>; read: boolean; done: string | null; at: string }
interface DeviceAccount { id: string; name: string; avatar: number; rt?: string; local?: boolean }

export const defSettings = (): Settings => ({ lang: 'de', theme: 'dark', haptic: true, sound: true, notif: { freq: true, facc: true, inv: true, sync: true, upd: true } });

// ---------------------------------------------------------------------------
// Speicher
// ---------------------------------------------------------------------------
const MEM: Record<string, unknown> = {};
export const ls = {
  get<T>(k: string): T | null {
    try {
      const v = localStorage.getItem(k);
      return v ? (JSON.parse(v) as T) : null;
    } catch {
      return (MEM[k] as T) ?? null;
    }
  },
  set(k: string, v: unknown): void {
    MEM[k] = v;
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* Speicher voll/gesperrt: im Speicher behalten */
    }
  },
  del(k: string): void {
    delete MEM[k];
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignorieren */
    }
  },
};

// ---------------------------------------------------------------------------
// Zustand
// ---------------------------------------------------------------------------
export let me: Profile | null = null;
export let settings: Settings = defSettings();
let lib: Library = { own: [], installs: [], prefs: {}, isCreator: false, sdeckLeaseUntil: null };
export let social: Social = { friends: [], incoming: [], outgoing: [] };
export let notifs: Notif[] = [];
let dirtyPrefs = new Set<string>();
let pendingRounds = 0;
let lastSignal = -1;

const listeners = new Set<(what: string) => void>();
export const onChange = (fn: (what: string) => void): (() => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const emit = (what: string): void => listeners.forEach((f) => f(what));

export const isLocalOnly = (): boolean => !backendConfigured() || !!me?.id.startsWith('local-');

// ---------------------------------------------------------------------------
// Einstellungen & Darstellung
// ---------------------------------------------------------------------------
export function applySettings(): void {
  setLang(settings.lang);
  document.documentElement.lang = settings.lang;
  let th: string = settings.theme;
  if (th === 'system') th = window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.setAttribute('data-pa', th);
  const m = document.querySelector<HTMLMetaElement>('meta[name=theme-color]');
  if (m) m.content = th === 'light' ? '#f2f2f7' : '#000000';
  setFxPrefs({ haptic: settings.haptic, sound: settings.sound });
  try {
    localStorage.setItem('pa2.theme', th);
  } catch {
    /* ignorieren */
  }
}
export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  settings = { ...settings, ...patch, notif: { ...settings.notif, ...(patch.notif ?? {}) } };
  if (me) ls.set(KEYS.settings(me.id), settings);
  applySettings();
  emit('settings');
  if (me && !isLocalOnly() && isOnline()) {
    try {
      await rpc('save_settings', { p_settings: settings });
    } catch {
      /* wird beim nächsten Start erneut synchronisiert */
    }
  }
}

// ---------------------------------------------------------------------------
// Konten auf diesem Gerät
// ---------------------------------------------------------------------------
export const deviceAccounts = (): DeviceAccount[] => ls.get<DeviceAccount[]>(KEYS.accounts) ?? [];
function rememberAccount(a: DeviceAccount): void {
  const list = deviceAccounts().filter((x) => x.id !== a.id);
  list.push(a);
  ls.set(KEYS.accounts, list.slice(-6));
}
function forgetAccount(id: string): void {
  ls.set(KEYS.accounts, deviceAccounts().filter((x) => x.id !== id));
}

function setMe(p: Profile): void {
  me = p;
  ls.set(KEYS.profile(p.id), p);
  ls.set(KEYS.current, p.id);
  const stored = ls.get<Settings>(KEYS.settings(p.id));
  const server = p.settings as Partial<Settings>;
  const base = defSettings();
  settings = { ...base, ...server, ...(stored ?? {}), notif: { ...base.notif, ...(server?.notif ?? {}), ...(stored?.notif ?? {}) } };
  ls.set(KEYS.settings(p.id), settings);
  const prev = deviceAccounts().find((x) => x.id === p.id);
  rememberAccount({ ...prev, id: p.id, name: p.name, avatar: p.avatar, local: p.id.startsWith('local-') });
  lib = ls.get<Library>(KEYS.library(p.id)) ?? { own: [], installs: [], prefs: {}, isCreator: p.isCreator, sdeckLeaseUntil: null };
  const lp = ls.get<{ prefs: Record<string, Pref>; dirty: string[] }>(KEYS.prefs(p.id));
  if (lp) {
    for (const [k, v] of Object.entries(lp.prefs)) if (!lib.prefs[k] || lib.prefs[k].at < v.at) lib.prefs[k] = v;
    dirtyPrefs = new Set(lp.dirty);
  } else dirtyPrefs = new Set();
  pendingRounds = ls.get<number>(KEYS.pendingRounds(p.id)) ?? 0;
  social = { friends: [], incoming: [], outgoing: [] };
  notifs = [];
  lastSignal = -1;
  applySettings();
}

/** Start: vorhandene Sitzung wiederherstellen (offline-fähig). */
export async function boot(): Promise<boolean> {
  const cid = ls.get<string>(KEYS.current);
  const cached = cid ? ls.get<Profile>(KEYS.profile(cid)) : null;
  if (cached && cached.id.startsWith('local-')) {
    // Server inzwischen eingerichtet: lokales Konto beim nächsten Anmelden übernehmen (siehe login)
    if (backendConfigured()) {
      applySettings();
      return false;
    }
    setMe(cached);
    return true;
  }
  if (!backendConfigured()) {
    applySettings();
    return false;
  }
  try {
    const s = await getSession();
    if (s && cached && s.user.id === cached.id) {
      setMe(cached);
      void syncAll();
      return true;
    }
    if (s && isOnline()) {
      const p = await rpc<Profile | null>('get_me');
      if (p) {
        setMe(p);
        void syncAll();
        return true;
      }
    }
  } catch (e) {
    console.warn('boot', e);
    if (cached) {
      setMe(cached);
      return true;
    }
  }
  applySettings();
  return false;
}

/** Anmelden bzw. Konto anlegen mit Spielernamen. */
export async function login(name: string): Promise<void> {
  const n = name.trim().replace(/\s+/g, ' ');
  if (!backendConfigured()) {
    // Ohne Server (Entwicklung/Test): rein lokales Konto, nur lokale Spiele
    const ex = deviceAccounts().find((a) => a.local && a.name.toLowerCase() === n.toLowerCase());
    const p: Profile = (ex && ls.get<Profile>(KEYS.profile(ex.id))) || {
      id: 'local-' + Math.random().toString(36).slice(2, 10), name: n, avatar: Math.floor(Math.random() * 12), isCreator: false,
      settings: {}, stats: { online: 0, rounds: 0, baWins: 0, points: 0 }, best: null,
    };
    setMe(p);
    return;
  }
  const ex = deviceAccounts().find((a) => !a.local && a.name.toLowerCase() === n.toLowerCase() && a.rt);
  if (ex) return switchAccount(ex.id);
  await stashCurrent();
  let s = await getSession();
  if (s) {
    // vorhandene, noch nicht registrierte Sitzung wiederverwenden – sonst neue anlegen
    const existing = await rpc<Profile | null>('get_me').catch(() => null);
    if (existing) {
      await signOutLocal();
      s = null;
    }
  }
  if (!s) await signInAnon();
  // gleichnamiges lokales Konto (aus der Version ohne Server) übernehmen: Avatar, Einstellungen, eigene Decks
  const old = deviceAccounts().find((a) => a.local && a.name.toLowerCase() === n.toLowerCase());
  const oldP = old ? ls.get<Profile>(KEYS.profile(old.id)) : null;
  const p = await rpc<Profile>('register', { p_name: n, p_avatar: oldP?.avatar ?? Math.floor(Math.random() * 12) });
  if (old) {
    const oldSettings = ls.get<Settings>(KEYS.settings(old.id));
    if (oldSettings) ls.set(KEYS.settings(p.id), oldSettings);
  }
  setMe(p);
  if (old) await adoptLocalAccount(old.id);
  await syncAll();
}

/** Lädt eigene Decks eines lokalen Kontos auf den Server und entfernt das lokale Konto. */
async function adoptLocalAccount(localId: string): Promise<void> {
  const oldLib = ls.get<Library>(KEYS.library(localId));
  for (const d of oldLib?.own ?? []) {
    try {
      const r = await rpc<{ id: string }>('create_deck', { p_name: d.name });
      for (const c of d.cards) await rpc('add_card', { p_deck: r.id, p_text: c.text });
    } catch (e) {
      console.warn('adopt', e);
    }
  }
  if (me && settings) void rpc('save_settings', { p_settings: settings }).catch(() => {});
  for (const k of [KEYS.profile(localId), KEYS.settings(localId), KEYS.library(localId), KEYS.prefs(localId), KEYS.pendingRounds(localId)]) ls.del(k);
  forgetAccount(localId);
}

/** Speichert die Sitzung des aktuellen Kontos, damit es später wieder gewählt werden kann. */
async function stashCurrent(): Promise<void> {
  if (!me || isLocalOnly()) return;
  const s = await getSession().catch(() => null);
  if (s && s.user.id === me.id) rememberAccount({ id: me.id, name: me.name, avatar: me.avatar, rt: s.refresh_token });
}

export async function switchAccount(id: string): Promise<void> {
  const a = deviceAccounts().find((x) => x.id === id);
  if (!a) throw new AppError('USER_NOT_FOUND');
  if (a.local && backendConfigured()) return login(a.name); // lokales Konto auf den Server übernehmen
  if (a.local) {
    const p = ls.get<Profile>(KEYS.profile(id));
    if (!p) throw new AppError('USER_NOT_FOUND');
    setMe(p);
    return;
  }
  if (!a.rt) throw new AppError('SESSION_EXPIRED');
  await stashCurrent();
  await signOutLocal().catch(() => {});
  await restoreSession(a.rt);
  const p = await rpc<Profile | null>('get_me');
  if (!p) throw new AppError('NO_PROFILE');
  setMe(p);
  await syncAll();
}

export async function logout(): Promise<void> {
  await flushPending().catch(() => {});
  await stashCurrent();
  if (!isLocalOnly()) await signOutLocal().catch(() => {});
  ls.del(KEYS.current);
  me = null;
  stopSignals();
  settings = defSettings();
  applySettings();
}

export async function deleteAccount(): Promise<void> {
  if (!me) return;
  const id = me.id;
  if (!isLocalOnly()) {
    await rpc('delete_account');
    await signOutLocal().catch(() => {});
  }
  for (const k of [KEYS.profile(id), KEYS.settings(id), KEYS.library(id), KEYS.prefs(id), KEYS.pendingRounds(id)]) ls.del(k);
  forgetAccount(id);
  ls.del(KEYS.current);
  me = null;
  stopSignals();
  settings = defSettings();
  applySettings();
}

export async function updateProfile(name: string | null, avatar: number | null): Promise<void> {
  if (!me) return;
  if (isLocalOnly()) {
    setMe({ ...me, name: name ?? me.name, avatar: avatar ?? me.avatar });
  } else {
    setMe(await rpc<Profile>('update_profile', { p_name: name, p_avatar: avatar }));
  }
  emit('profile');
}

/** Lokale Datenrücksetzung: Einstellungen, Aktivierungen, laufendes lokales Spiel – nicht das Konto. */
export async function resetLocalData(): Promise<void> {
  if (!me) return;
  const at = new Date().toISOString();
  for (const k of new Set([...Object.keys(lib.prefs), ...allDecks().map((d) => d.id)])) {
    lib.prefs[k] = { on: true, off: [], at };
    dirtyPrefs.add(k);
  }
  persistPrefs();
  ls.del(KEYS.localGame);
  ls.del(KEYS.setup);
  try {
    sessionStorage.removeItem(KEYS.localGame);
  } catch {
    /* ignorieren */
  }
  await saveSettings(defSettings());
  void flushPrefs();
}

// ---------------------------------------------------------------------------
// Synchronisation mit dem Server
// ---------------------------------------------------------------------------
export async function syncAll(): Promise<void> {
  if (!me || isLocalOnly() || !isOnline()) return;
  try {
    const p = await rpc<Profile | null>('get_me');
    if (!p) return;
    me = { ...p };
    ls.set(KEYS.profile(p.id), p);
    // Benachrichtigungs-Einstellungen müssen serverseitig stimmen (Filter beim Erzeugen)
    if (JSON.stringify((p.settings as Settings)?.notif ?? {}) !== JSON.stringify(settings.notif)) {
      void rpc('save_settings', { p_settings: settings }).catch(() => {});
    }
    await Promise.all([loadLibrary(), loadSocial(), loadNotifs(), flushPending()]);
    void noteVersion();
    startSignals();
  } catch (e) {
    console.warn('sync', e);
  }
  emit('all');
}

async function noteVersion(): Promise<void> {
  const key = 'pa2.seenVersion.' + me?.id;
  if (ls.get<string>(key) === VERSION) return;
  const first = ls.get<string>(key) === null;
  ls.set(key, VERSION);
  if (!first) await rpc('note_app_version', { p_version: VERSION.split(/[^0-9.]/)[0] }).catch(() => {});
}

async function flushPending(): Promise<void> {
  await flushPrefs();
  if (pendingRounds > 0 && me && !isLocalOnly() && isOnline()) {
    const n = pendingRounds;
    await rpc('record_local_rounds', { p_count: n });
    pendingRounds = Math.max(0, pendingRounds - n);
    ls.set(KEYS.pendingRounds(me.id), pendingRounds);
  }
}

interface LibResp { own: OwnDeck[]; installs: Install[]; prefs: Record<string, Pref>; isCreator: boolean; sdeckLeaseUntil: string; serverTime: string }
function takeLibrary(r: LibResp): void {
  if (!me) return;
  const prefs = { ...r.prefs };
  // lokale, noch nicht synchronisierte Änderungen behalten (last-write-wins)
  for (const k of dirtyPrefs) {
    const l = lib.prefs[k];
    if (l && (!prefs[k] || prefs[k].at < l.at)) prefs[k] = l;
  }
  lib = { own: r.own, installs: r.installs, prefs, isCreator: r.isCreator, sdeckLeaseUntil: r.sdeckLeaseUntil };
  me = { ...me, isCreator: r.isCreator };
  ls.set(KEYS.library(me.id), lib);
  emit('library');
}
export async function loadLibrary(): Promise<void> {
  takeLibrary(await rpc<LibResp>('get_library'));
}
/** Führt eine Bibliotheks-RPC aus und übernimmt die zurückgegebene Bibliothek. */
export async function libCall(fn: string, args: Record<string, unknown>): Promise<void> {
  if (isLocalOnly()) return void localCall(fn, args);
  takeLibrary(await rpc<LibResp>(fn, args));
}
export async function libCallWith<T extends object>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (isLocalOnly()) return { id: localCall(fn, args) } as unknown as T;
  const r = await rpc<T & { library: LibResp }>(fn, args);
  takeLibrary(r.library);
  return r;
}

/** Ohne Server: eigene Decks nur auf diesem Gerät (siehe localLib.ts). */
function localCall(fn: string, args: Record<string, unknown>): string | undefined {
  if (!me) return undefined;
  const r = localLibCall(lib.own, fn, args);
  lib = { ...lib, own: r.own };
  ls.set(KEYS.library(me.id), lib);
  emit('library');
  return r.id;
}

function persistPrefs(): void {
  if (!me) return;
  ls.set(KEYS.prefs(me.id), { prefs: lib.prefs, dirty: [...dirtyPrefs] });
  ls.set(KEYS.library(me.id), lib);
  emit('prefs');
}
let prefTimer: ReturnType<typeof setTimeout> | undefined;
function schedulePrefs(): void {
  clearTimeout(prefTimer);
  prefTimer = setTimeout(() => void flushPrefs(), 700);
}
async function flushPrefs(): Promise<void> {
  if (!me || isLocalOnly() || !isOnline() || !dirtyPrefs.size) return;
  const keys = [...dirtyPrefs];
  const payload = Object.fromEntries(keys.filter((k) => lib.prefs[k]).map((k) => [k, lib.prefs[k]]));
  try {
    const server = await rpc<Record<string, Pref>>('save_prefs', { p_prefs: payload });
    keys.forEach((k) => {
      if (lib.prefs[k] && server[k] && server[k].at >= lib.prefs[k].at) dirtyPrefs.delete(k);
    });
    for (const [k, v] of Object.entries(server)) if (!dirtyPrefs.has(k)) lib.prefs[k] = v;
    persistPrefs();
  } catch (e) {
    console.warn('prefs', e);
  }
}
window.addEventListener('online', () => {
  emit('net');
  void syncAll();
});
window.addEventListener('offline', () => emit('net'));

// ---------------------------------------------------------------------------
// Decks
// ---------------------------------------------------------------------------
const pref = (id: string): Pref => lib.prefs[id] ?? { on: true, off: [], at: '1970-01-01T00:00:00.000Z' };
function sdeckLeaseValid(): boolean {
  if (isOnline()) return true;
  return !!lib.sdeckLeaseUntil && Date.parse(lib.sdeckLeaseUntil) > Date.now();
}

export function allDecks(): Deck[] {
  const out: Omit<Deck, 'on' | 'off' | 'enabledCount'>[] = [];
  STANDARD_DECKS.forEach((d) => out.push({ id: d.id, kind: 'std', name: d.name, color: d.color, cards: d.cards, editable: false }));
  lib.own.forEach((d) => out.push({ id: d.id, kind: d.sdeck ? 'sdeckOwn' : 'own', name: d.name, color: d.color, cards: d.cards, editable: true, code: d.code }));
  const lease = sdeckLeaseValid();
  lib.installs.forEach((x) => {
    if (x.kind === 'sdeck' && !lease) return;
    out.push({ id: x.id, kind: x.kind, name: x.name, creator: x.creator, color: x.color, cards: x.cards, live: x.kind === 'sdeck' ? true : x.live, orphaned: x.orphaned, editable: false });
  });
  return out.map((d) => {
    const a = pref(d.id);
    const off = new Set(a.off);
    return { ...d, on: a.on !== false, off, enabledCount: d.cards.filter((c) => !off.has(c.id)).length };
  });
}
export const deckById = (id: string): Deck | undefined => allDecks().find((d) => d.id === id);
export const ownDeck = (id: string): OwnDeck | undefined => lib.own.find((d) => d.id === id);
export const installIdForDeck = (deckId: string): string | undefined => lib.installs.find((i) => i.deckId === deckId)?.id;
export const ownDecks = (): readonly OwnDeck[] => lib.own;
export const isCreator = (): boolean => !!me?.isCreator || lib.isCreator;
export const kindLabel = (k: DeckKind): string => ({ std: 'Standarddeck', own: 'Eigenes Deck', sdeckOwn: 'Eigenes SDeck', extra: 'Zusatzdeck', sdeck: 'SDeck' })[k];

export function setDeckOn(id: string, on: boolean): void {
  lib.prefs[id] = { ...pref(id), on, at: new Date().toISOString() };
  dirtyPrefs.add(id);
  persistPrefs();
  schedulePrefs();
}
export function setCardOn(did: string, cid: string, on: boolean): void {
  const p = pref(did);
  const off = new Set(p.off);
  if (on) off.delete(cid);
  else off.add(cid);
  lib.prefs[did] = { ...p, off: [...off], at: new Date().toISOString() };
  dirtyPrefs.add(did);
  persistPrefs();
  schedulePrefs();
}
export function setAllDecks(on: boolean): void {
  const at = new Date().toISOString();
  allDecks().forEach((d) => {
    lib.prefs[d.id] = { ...pref(d.id), on, at };
    dirtyPrefs.add(d.id);
  });
  persistPrefs();
  schedulePrefs();
}

const toPool = (d: Deck): PoolCard[] => d.cards.filter((c) => !d.off.has(c.id) && c.text.trim()).map((c) => ({ ...c, deck: d.name, color: d.color }));
/** Pool für lokale Spiele: aktivierte Decks + aktivierte Einzelkarten. */
export const localPool = (): PoolCard[] => allDecks().filter((d) => d.on).flatMap(toPool);
/** Kartenzahl für die vom Host gewählten Decks (Online). */
export const poolFor = (ids: readonly string[]): PoolCard[] => allDecks().filter((d) => ids.includes(d.id)).flatMap(toPool);

// ---------------------------------------------------------------------------
// Statistik (lokale Runden)
// ---------------------------------------------------------------------------
export function countLocalRound(): void {
  if (!me) return;
  if (isLocalOnly()) {
    me = { ...me, stats: { ...me.stats, rounds: me.stats.rounds + 1 } };
    ls.set(KEYS.profile(me.id), me);
    return;
  }
  pendingRounds++;
  ls.set(KEYS.pendingRounds(me.id), pendingRounds);
  clearTimeout(roundTimer);
  roundTimer = setTimeout(() => void flushPending().catch(() => {}), 5000);
}
let roundTimer: ReturnType<typeof setTimeout> | undefined;
export const statsView = (): Stats => {
  const s = me?.stats ?? { online: 0, rounds: 0, baWins: 0, points: 0 };
  return { ...s, rounds: s.rounds + pendingRounds };
};

// ---------------------------------------------------------------------------
// Freunde & Benachrichtigungen
// ---------------------------------------------------------------------------
export async function loadSocial(): Promise<void> {
  social = await rpc<Social>('get_social');
  emit('social');
}
export async function socialCall(fn: string, args: Record<string, unknown>): Promise<void> {
  social = await rpc<Social>(fn, args);
  emit('social');
}
export async function loadNotifs(): Promise<void> {
  notifs = await rpc<Notif[]>('list_notifications');
  emit('notifs');
}
export async function notifCall(fn: string, args: Record<string, unknown>): Promise<void> {
  notifs = await rpc<Notif[]>(fn, args);
  emit('notifs');
}
export const unread = (): number => notifs.filter((n) => !n.read).length;

// ---------------------------------------------------------------------------
// Echtzeit-Signal pro Benutzer (+ Ping als Fallback und Online-Status)
// ---------------------------------------------------------------------------
let channel: { unsubscribe: () => unknown } | null = null;
let pingTimer: ReturnType<typeof setInterval> | undefined;
let signalTimer: ReturnType<typeof setTimeout> | undefined;
function onSignal(): void {
  clearTimeout(signalTimer);
  signalTimer = setTimeout(() => {
    void Promise.all([loadNotifs(), loadSocial(), loadLibrary()]).catch(() => {});
  }, 250);
}
async function startSignals(): Promise<void> {
  if (!me || isLocalOnly()) return;
  stopSignals();
  const uid = me.id;
  try {
    const c = await sb();
    const ch = c
      .channel('user-' + uid)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_signals', filter: `user_id=eq.${uid}` }, () => onSignal())
      .subscribe();
    channel = ch;
  } catch {
    /* Realtime nicht verfügbar → Ping */
  }
  pingTimer = setInterval(() => void ping(), 30000);
}
function stopSignals(): void {
  clearInterval(pingTimer);
  if (channel) {
    void channel.unsubscribe();
    channel = null;
  }
}
async function ping(): Promise<void> {
  if (!me || isLocalOnly() || !isOnline() || document.hidden) return;
  try {
    const r = await rpc<{ signal: number }>('ping');
    if (lastSignal !== -1 && r.signal !== lastSignal) onSignal();
    lastSignal = r.signal;
  } catch {
    /* nächster Versuch */
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && me && !isLocalOnly()) void ping();
});
