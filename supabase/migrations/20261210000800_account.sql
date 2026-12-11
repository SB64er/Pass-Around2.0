-- =============================================================================
-- Pass Around 2.0 – Konto löschen
-- Löscht das Konto vollständig (Profil, Decks, Freundschaften, Benachrichtigungen,
-- Mitgliedschaften). Wer ein Deck des Kontos live installiert hat, behält eine feste Kopie.
-- =============================================================================
create or replace function public.delete_account() returns boolean
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid(); d record; me text;
begin
  select name into me from public.profiles where id = u;
  -- Live-Installationen fremder Nutzer werden zu festen Kopien
  for d in select id, name from public.decks where owner_id = u and kind = 'own' loop
    update public.deck_installs set live = false,
      snapshot = jsonb_build_object('name', d.name, 'creator', me, 'cards', public._cards_json(d.id))
      where deck_id = d.id and kind = 'extra' and live;
  end loop;
  -- SDecks des Kontos: alle Zugänge entfallen
  delete from public.deck_installs where kind = 'sdeck' and deck_id in (select id from public.decks where owner_id = u);
  -- aus laufenden Lobbys austreten (Host-Wechsel etc. regelt _leave_others)
  perform public._leave_others(null);
  delete from auth.users where id = u;
  return true;
end $$;

-- In-App-Hinweis zu einem App-Update (Kategorie "upd"): einmal pro Version und Benutzer.
-- Wird von der App beim ersten Start einer neuen Version aufgerufen.
create or replace function public.note_app_version(p_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid(); v text := left(coalesce(p_version, ''), 20);
begin
  if v !~ '^[0-9]+\.[0-9]+\.[0-9]+$' then return; end if;
  if exists (select 1 from public.notifications where user_id = u and cat = 'upd' and data ->> 'version' = v) then return; end if;
  perform public._rate('app_version', 10, interval '1 hour');
  perform public._notify(u, 'upd', format('Pass Around %s ist installiert. Neuerungen findest du unter Einstellungen › Updates.', v),
    jsonb_build_object('version', v, 'open', 'updates'));
end $$;
