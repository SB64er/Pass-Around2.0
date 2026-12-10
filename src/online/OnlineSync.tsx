import { useEffect, useRef } from 'react';
import { toast } from '../store/ui';
import { isOnlineConfigured } from './client';
import { startSync, stopSync, useOnline } from './store';
import type { LobbyState } from './types';

/**
 * Hält die Verbindung zur aktuellen Lobby aktiv (Realtime + Heartbeat) –
 * auch nach einem Reload (Wiederverbindung über das gespeicherte Token) –
 * und meldet Beitritte, Austritte und Hostwechsel.
 */
export function OnlineSync() {
  const { session, state } = useOnline();
  const prev = useRef<LobbyState | null>(null);

  useEffect(() => {
    if (!isOnlineConfigured) return;
    if (session) startSync();
    else stopSync();
  }, [session]);

  useEffect(() => {
    const before = prev.current;
    prev.current = state;
    if (!before || !state || before.lobby.id !== state.lobby.id) return;
    const was = new Map(before.players.map((p) => [p.id, p]));
    const now = new Map(state.players.map((p) => [p.id, p]));
    for (const p of state.players) if (!was.has(p.id)) toast(`${p.name} ist beigetreten`);
    for (const p of before.players) if (!now.has(p.id)) toast(`${p.name} hat die Lobby verlassen`);
    const oldHost = before.players.find((p) => p.isHost)?.id;
    const newHost = state.players.find((p) => p.isHost);
    if (newHost && oldHost && newHost.id !== oldHost) {
      toast(newHost.id === state.me.id ? 'Du bist jetzt Host' : `${newHost.name} ist jetzt Host`);
    }
  }, [state]);

  return null;
}
