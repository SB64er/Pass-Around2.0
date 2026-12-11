/**
 * Sprachchat (nur Audio) für Online-Lobbys.
 *
 * Audio läuft direkt zwischen den Geräten (WebRTC, Mesh – bei höchstens 10 Spielern
 * ausreichend). Der Server vermittelt nur den Verbindungsaufbau über einen privaten
 * Supabase-Realtime-Kanal «voice:<lobby-id>», den nur Lobby-Mitglieder nutzen dürfen
 * (Policy in supabase/migrations/…_grants.sql). Es wird nichts aufgezeichnet oder gespeichert.
 *
 * NAT-Traversal: öffentliche STUN-Server; optional TURN über die Edge Function
 * «turn-credentials» (kurzlebige Zugangsdaten, siehe docs/BACKEND.md).
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { sb } from './client';

type Status = 'off' | 'connecting' | 'on' | 'denied' | 'error';
interface Peer {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  makingOffer: boolean;
  ignoreOffer: boolean;
}

const state = {
  status: 'off' as Status,
  lobbyId: '',
  myId: '',
  mic: true,
  muted: new Set<string>(),
  remoteMicOff: new Set<string>(),
  speaking: new Set<string>(),
};
export const voiceState = (): Readonly<typeof state> => state;

let channel: RealtimeChannel | null = null;
let local: MediaStream | null = null;
let localAnalyser: AnalyserNode | null = null;
let ac: AudioContext | null = null;
const peers = new Map<string, Peer>();
let members: { id: string; name: string }[] = [];
let iceServers: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
let meter: ReturnType<typeof setInterval> | undefined;
let joining = false;

const listeners = new Set<() => void>();
export const onVoice = (fn: () => void): void => void listeners.add(fn);
const emit = (): void => listeners.forEach((f) => f());

/** Wird bei jedem Lobby-Zustand aufgerufen. */
export function sync(lobbyId: string, list: { id: string; name: string }[], myId: string, active: boolean): void {
  members = list;
  if (!active) {
    if (state.status !== 'off') leave();
    return;
  }
  if (state.lobbyId !== lobbyId || state.myId !== myId) {
    leave();
    void join(lobbyId, myId);
    return;
  }
  // Verbindungen zu Spielern, die nicht mehr da sind, schliessen
  for (const id of [...peers.keys()]) if (!list.some((p) => p.id === id)) closePeer(id);
  // fehlende Verbindungen aufbauen (der Spieler mit der kleineren ID bietet an)
  if (channel && state.status !== 'off') for (const p of list) if (p.id !== myId && !peers.has(p.id) && myId < p.id) void connect(p.id);
}

async function join(lobbyId: string, myId: string): Promise<void> {
  if (joining) return;
  joining = true;
  state.lobbyId = lobbyId;
  state.myId = myId;
  state.status = 'connecting';
  emit();
  try {
    const c = await sb();
    try {
      const { data } = await c.functions.invoke('turn-credentials', { body: { lobby: lobbyId } });
      if (data && Array.isArray(data.iceServers)) iceServers = data.iceServers;
    } catch {
      /* ohne TURN weiter (STUN reicht in den meisten Netzen) */
    }
    await getMic();
    if (state.lobbyId !== lobbyId) return;
    await c.realtime.setAuth();
    const ch = c.channel('voice:' + lobbyId, { config: { private: true, broadcast: { self: false } } });
    ch.on('broadcast', { event: 'sig' }, ({ payload }) => void onSignal(payload as Sig));
    ch.on('broadcast', { event: 'hello' }, ({ payload }) => onHello(payload as { from: string }));
    ch.on('broadcast', { event: 'mic' }, ({ payload }) => {
      const p = payload as { from: string; on: boolean };
      if (p.on) state.remoteMicOff.delete(p.from);
      else state.remoteMicOff.add(p.from);
      emit();
    });
    ch.subscribe((s) => {
      if (s === 'SUBSCRIBED') {
        if (state.status === 'connecting' || state.status === 'error') state.status = local ? 'on' : 'denied';
        void ch.send({ type: 'broadcast', event: 'hello', payload: { from: myId } });
        sendMic();
        for (const p of members) if (p.id !== myId && myId < p.id && !peers.has(p.id)) void connect(p.id);
        emit();
      } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') {
        state.status = 'error';
        emit();
      }
    });
    channel = ch;
    meter = setInterval(measure, 160);
  } catch {
    state.status = 'error';
    emit();
  } finally {
    joining = false;
  }
}

export function leave(): void {
  clearInterval(meter);
  for (const id of [...peers.keys()]) closePeer(id);
  if (channel) {
    void channel.unsubscribe();
    channel = null;
  }
  local?.getTracks().forEach((t) => t.stop());
  local = null;
  localAnalyser = null;
  state.status = 'off';
  state.lobbyId = '';
  state.myId = '';
  state.speaking.clear();
  state.remoteMicOff.clear();
  emit();
}

const MIC: MediaStreamConstraints = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false };
/** Mikrofon anfordern. iPhone-Web-Apps erlauben das oft nur direkt nach einem Tippen – daher wiederholbar. */
async function getMic(): Promise<boolean> {
  if (local) return true;
  try {
    local = await navigator.mediaDevices.getUserMedia(MIC);
  } catch {
    local = null;
    state.mic = false;
    if (state.status !== 'off') state.status = 'denied';
    emit();
    return false;
  }
  state.mic = true;
  local.getAudioTracks().forEach((t) => (t.enabled = true));
  localAnalyser = analyse(local) ?? null;
  // bestehende Verbindungen: Spur nachreichen (löst Neuverhandlung aus)
  for (const p of peers.values()) local.getTracks().forEach((t) => p.pc.addTrack(t, local!));
  if (state.status === 'denied') state.status = channel ? 'on' : 'connecting';
  sendMic();
  emit();
  return true;
}
/** Vom Mikrofon-Button (Tippen = Benutzergeste): Berechtigung erneut anfragen und Wiedergabe freischalten. */
export async function requestMic(): Promise<boolean> {
  unlockAudio();
  return getMic();
}

/** iOS: Wiedergabe startet erst nach einer Benutzergeste – bei jedem Tippen pausierte Audios fortsetzen. */
export function unlockAudio(): void {
  if (ac && ac.state === 'suspended') void ac.resume().catch(() => {});
  for (const p of peers.values()) if (p.audio.paused && p.audio.srcObject) void p.audio.play().catch(() => {});
}
document.addEventListener('pointerdown', () => {
  if (peers.size) unlockAudio();
}, { capture: true, passive: true });

let audioBox: HTMLElement | null = null;
function audioEl(): HTMLAudioElement {
  // iOS spielt WebRTC-Audio zuverlässiger aus Elementen im Dokument
  if (!audioBox) {
    audioBox = document.createElement('div');
    audioBox.setAttribute('aria-hidden', 'true');
    audioBox.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none';
    document.body.appendChild(audioBox);
  }
  const a = document.createElement('audio');
  a.autoplay = true;
  a.setAttribute('playsinline', '');
  audioBox.appendChild(a);
  return a;
}

export function setMic(on: boolean): boolean {
  if (on && !local) return false; // keine Mikrofon-Berechtigung
  state.mic = on;
  local?.getAudioTracks().forEach((t) => (t.enabled = on));
  sendMic();
  emit();
  return true;
}
export function toggleMute(id: string): boolean {
  if (state.muted.has(id)) state.muted.delete(id);
  else state.muted.add(id);
  const p = peers.get(id);
  if (p) p.audio.muted = state.muted.has(id);
  emit();
  return state.muted.has(id);
}
function sendMic(): void {
  void channel?.send({ type: 'broadcast', event: 'mic', payload: { from: state.myId, on: state.mic && !!local } });
}

interface Sig {
  from: string;
  to: string;
  desc?: RTCSessionDescriptionInit;
  ice?: RTCIceCandidateInit;
}
const send = (to: string, body: Omit<Sig, 'from' | 'to'>): void => {
  void channel?.send({ type: 'broadcast', event: 'sig', payload: { from: state.myId, to, ...body } });
};

function onHello(p: { from: string }): void {
  if (p.from === state.myId) return;
  // Gegenüber ist (neu) verbunden → alte Verbindung verwerfen und neu aufbauen
  closePeer(p.from);
  if (state.myId < p.from) void connect(p.from);
  sendMic();
}

function peer(id: string): Peer {
  let p = peers.get(id);
  if (p) return p;
  const pc = new RTCPeerConnection({ iceServers });
  const audio = audioEl();
  audio.muted = state.muted.has(id);
  p = { pc, audio, makingOffer: false, ignoreOffer: false };
  peers.set(id, p);
  if (local) local.getTracks().forEach((t) => pc.addTrack(t, local!));
  else pc.addTransceiver('audio', { direction: 'recvonly' });
  pc.ontrack = (ev) => {
    const stream = ev.streams[0] ?? new MediaStream([ev.track]);
    audio.srcObject = stream;
    void audio.play().catch(() => {});
  };
  pc.onicecandidate = (ev) => {
    if (ev.candidate) send(id, { ice: ev.candidate.toJSON() });
  };
  pc.onnegotiationneeded = async () => {
    const pp = peers.get(id);
    if (!pp) return;
    try {
      pp.makingOffer = true;
      await pc.setLocalDescription();
      if (pc.localDescription) send(id, { desc: pc.localDescription.toJSON() });
    } catch {
      /* nächster Versuch bei neuer Verhandlung */
    } finally {
      pp.makingOffer = false;
    }
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') {
      closePeer(id);
      if (state.myId < id) setTimeout(() => void connect(id), 1500);
    }
  };
  return p;
}

async function connect(id: string): Promise<void> {
  if (!channel) return;
  peer(id); // onnegotiationneeded erzeugt das Angebot
}

/** "Perfect negotiation" (W3C-Muster): höflich ist, wer die grössere ID hat. */
async function onSignal(s: Sig): Promise<void> {
  if (s.to !== state.myId || !members.some((m) => m.id === s.from)) return;
  const p = peer(s.from);
  const polite = state.myId > s.from;
  try {
    if (s.desc) {
      const collision = s.desc.type === 'offer' && (p.makingOffer || p.pc.signalingState !== 'stable');
      p.ignoreOffer = !polite && collision;
      if (p.ignoreOffer) return;
      await p.pc.setRemoteDescription(s.desc);
      if (s.desc.type === 'offer') {
        await p.pc.setLocalDescription();
        if (p.pc.localDescription) send(s.from, { desc: p.pc.localDescription.toJSON() });
      }
    } else if (s.ice) {
      try {
        await p.pc.addIceCandidate(s.ice);
      } catch (e) {
        if (!p.ignoreOffer) throw e;
      }
    }
  } catch {
    /* Verbindung wird bei Bedarf neu aufgebaut */
  }
}

function closePeer(id: string): void {
  const p = peers.get(id);
  if (!p) return;
  p.pc.close();
  p.audio.srcObject = null;
  p.audio.remove();
  peers.delete(id);
  state.speaking.delete(id);
}

function analyse(stream: MediaStream): AnalyserNode | undefined {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    ac = ac || new Ctx();
    const src = ac.createMediaStreamSource(stream);
    const an = ac.createAnalyser();
    an.fftSize = 512;
    src.connect(an); // nicht mit dem Ausgang verbinden: nur messen
    return an;
  } catch {
    return undefined;
  }
}
const buf = new Uint8Array(512);
function level(an?: AnalyserNode | null): number {
  if (!an) return 0;
  an.getByteTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = (buf[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / buf.length);
}
/** Pegel der Gegenstelle aus WebRTC selbst (ohne AudioContext). */
function remoteLevel(p: Peer): number {
  let max = 0;
  for (const r of p.pc.getReceivers()) {
    if (r.track?.kind !== 'audio' || typeof r.getSynchronizationSources !== 'function') continue;
    for (const src of r.getSynchronizationSources()) if (Date.now() - src.timestamp < 1000) max = Math.max(max, src.audioLevel ?? 0);
  }
  return max;
}
function measure(): void {
  if (ac && ac.state === 'suspended') void ac.resume().catch(() => {});
  const next = new Set<string>();
  if (state.mic && level(localAnalyser) > 0.04) next.add(state.myId);
  for (const [id, p] of peers) if (!state.muted.has(id) && remoteLevel(p) > 0.02) next.add(id);
  const changed = next.size !== state.speaking.size || [...next].some((x) => !state.speaking.has(x));
  if (!changed) return;
  state.speaking = next;
  // nur die Sprech-Ringe aktualisieren, ohne Neuaufbau des Bildschirms
  document.querySelectorAll<HTMLElement>('.vav[data-sp]').forEach((el) => el.classList.toggle('spk', next.has(el.dataset.sp ?? '')));
}
export const hasMic = (): boolean => !!local;
