-- =============================================================================
-- App-interne Benachrichtigungen (keine Push-Benachrichtigungen).
-- Kategorien: freq (neue Freundschaftsanfrage), facc (angenommen), inv (Spiel-Einladung),
--             sync (Live-Deck aktualisiert), upd (App-Update; wird clientseitig erzeugt).
-- Deaktivierte Kategorien (profiles.settings.notif.<cat> = false) werden nicht gespeichert.
-- =============================================================================

create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  cat        text not null check (cat in ('freq', 'facc', 'inv', 'sync', 'upd')),
  text       text not null,
  data       jsonb not null default '{}'::jsonb,
  read       boolean not null default false,
  done       text,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;

-- Erstellt eine Benachrichtigung, sofern die Kategorie beim Empfänger aktiviert ist.
-- p_dedupe: vorhandene ungelesene Benachrichtigung mit gleichem Schlüssel wird ersetzt
-- (z. B. mehrere Änderungen am selben Live-Deck → eine Meldung).
create or replace function public._notify(p_user uuid, p_cat text, p_text text, p_data jsonb default '{}'::jsonb, p_dedupe text default null)
returns void language plpgsql set search_path = '' as $$
declare s jsonb;
begin
  select settings into s from public.profiles where id = p_user;
  if not found then return; end if;
  if coalesce(s -> 'notif' ->> p_cat, 'true') = 'false' then return; end if;
  if p_dedupe is not null then
    delete from public.notifications where user_id = p_user and not read and data ->> 'dedupe' = p_dedupe;
    p_data := p_data || jsonb_build_object('dedupe', p_dedupe);
  end if;
  insert into public.notifications (user_id, cat, text, data) values (p_user, p_cat, p_text, p_data);
  -- höchstens 60 Benachrichtigungen pro Benutzer behalten
  delete from public.notifications where id in (
    select id from public.notifications where user_id = p_user order by created_at desc offset 60);
  perform public._bump_user(p_user);
end $$;

create or replace function public.list_notifications() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid();
begin
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', n.id, 'cat', n.cat, 'text', n.text, 'data', n.data - 'dedupe', 'read', n.read, 'done', n.done,
      'at', n.created_at) order by n.created_at desc)
    from public.notifications n where n.user_id = u), '[]'::jsonb);
end $$;

-- p_id null = alle als gelesen markieren
create or replace function public.mark_notifications_read(p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid();
begin
  update public.notifications set read = true where user_id = u and (p_id is null or id = p_id);
  return public.list_notifications();
end $$;

create or replace function public.delete_notification(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid();
begin
  delete from public.notifications where user_id = u and id = p_id;
  return public.list_notifications();
end $$;
