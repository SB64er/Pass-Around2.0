-- =============================================================================
-- Pass Around 2.0 – Rechte und Echtzeit
-- Muss die letzte Migration sein: Clients dürfen ausschliesslich die öffentlichen
-- RPCs aufrufen, und nur angemeldete (auch anonyme Supabase-)Sitzungen.
-- Interne Funktionen (Präfix "_") bleiben für alle Client-Rollen gesperrt.
-- =============================================================================
revoke execute on all functions in schema public from public, anon, authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'name_available', 'register', 'get_me', 'update_profile', 'save_settings', 'ping', 'delete_account', 'note_app_version',
    'list_notifications', 'mark_notifications_read', 'delete_notification',
    'get_library', 'save_prefs', 'create_deck', 'rename_deck', 'delete_deck',
    'add_card', 'update_card', 'delete_card', 'duplicate_card', 'move_card', 'share_deck',
    'preview_deck', 'install_deck', 'set_install_live', 'uninstall_deck',
    'sdeck_codes', 'sdeck_generate_codes', 'sdeck_revoke', 'redeem_sdeck',
    'get_social', 'search_players', 'send_friend_request', 'respond_friend_request', 'remove_friend',
    'create_lobby', 'check_lobby', 'join_lobby', 'get_lobby_state', 'lobby_heartbeat', 'my_lobby',
    'leave_lobby', 'start_game', 'next_round', 'submit_answer', 'submit_vote', 'respond_join',
    'kick_player', 'transfer_host', 'end_game', 'dissolve_lobby', 'invite_friend', 'respond_invite',
    'record_local_rounds'
  ] loop
    execute (
      select string_agg(format('grant execute on function %s to authenticated', p.oid::regprocedure), '; ')
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = f
    );
  end loop;
end $$;

-- Nur die Signal-Tabellen sind (über RLS eingeschränkt) lesbar – für Realtime.
grant select on public.user_signals, public.lobby_signals to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'user_signals') then
      alter publication supabase_realtime add table public.user_signals;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'lobby_signals') then
      alter publication supabase_realtime add table public.lobby_signals;
    end if;
  end if;
end $$;

-- Sprachchat-Signalisierung (WebRTC) über private Realtime-Broadcast-Kanäle "voice:<lobby-id>".
-- Nur aktive Mitglieder der Lobby dürfen senden/empfangen. Audio selbst läuft direkt
-- zwischen den Geräten (Peer-to-Peer) und wird nirgends gespeichert.
do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'realtime' and tablename = 'messages') then
    execute 'drop policy if exists "pa voice read" on realtime.messages';
    execute 'drop policy if exists "pa voice write" on realtime.messages';
    execute $p$create policy "pa voice read" on realtime.messages for select to authenticated using (
      realtime.messages.extension in ('broadcast', 'presence')
      and split_part(realtime.topic(), ':', 1) = 'voice'
      and exists (select 1 from public.lobby_members m
                   where m.lobby_id::text = split_part(realtime.topic(), ':', 2)
                     and m.user_id = auth.uid() and m.state in ('active', 'pending')))$p$;
    execute $p$create policy "pa voice write" on realtime.messages for insert to authenticated with check (
      realtime.messages.extension in ('broadcast', 'presence')
      and split_part(realtime.topic(), ':', 1) = 'voice'
      and exists (select 1 from public.lobby_members m
                   where m.lobby_id::text = split_part(realtime.topic(), ':', 2)
                     and m.user_id = auth.uid() and m.state in ('active', 'pending')))$p$;
  end if;
end $$;
