-- =============================================================================
-- Sprachchat: Zugriffsregel für den privaten Realtime-Kanal «voice:<lobby-id>» korrigiert.
--
-- Die Policies auf realtime.messages laufen mit den Rechten des angemeldeten Benutzers.
-- Die Tabelle lobby_members ist für Clients gesperrt (RLS, keine Rechte) – die bisherige
-- Unterabfrage durfte sie daher nicht lesen, und das Abonnieren des Kanals schlug fehl.
-- Neu prüft eine SECURITY-DEFINER-Funktion nur die Mitgliedschaft des Aufrufers selbst.
-- =============================================================================

create or replace function public.voice_allowed(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(coalesce(p_topic, ''), ':', 1) = 'voice'
     and exists (
       select 1 from public.lobby_members m
        where m.lobby_id::text = split_part(p_topic, ':', 2)
          and m.user_id = auth.uid()
          and m.state in ('active', 'pending'));
$$;
revoke all on function public.voice_allowed(text) from public, anon;
grant execute on function public.voice_allowed(text) to authenticated;

do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'realtime' and tablename = 'messages') then
    execute 'drop policy if exists "pa voice read" on realtime.messages';
    execute 'drop policy if exists "pa voice write" on realtime.messages';
    execute $p$create policy "pa voice read" on realtime.messages for select to authenticated using (
      realtime.messages.extension in ('broadcast', 'presence') and public.voice_allowed(realtime.topic()))$p$;
    execute $p$create policy "pa voice write" on realtime.messages for insert to authenticated with check (
      realtime.messages.extension in ('broadcast', 'presence') and public.voice_allowed(realtime.topic()))$p$;
  end if;
end $$;
