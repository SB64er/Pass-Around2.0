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
