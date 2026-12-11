-- =============================================================================
-- Pass Around 2.0 – Grundlage: Benutzerprofile, Einstellungen, Statistiken,
-- Rate-Limits, Echtzeit-Signale.
--
-- Sicherheitsmodell (gilt für alle Migrationen):
--  * Benutzer melden sich über Supabase Auth an (anonyme, gerätegebundene Sitzung).
--    Identität = auth.uid() aus dem signierten JWT – nie ein vom Client gesendeter Name/ID.
--  * Alle Tabellen haben RLS aktiviert und KEINE Rechte für anon/authenticated.
--    Lesen und Schreiben ausschliesslich über SECURITY-DEFINER-Funktionen (RPC),
--    die Identität, Rolle und Spielphase prüfen.
--  * Einzige direkt lesbare Tabellen: *_signals (nur Versionszähler) für Realtime,
--    per RLS auf den eigenen Benutzer bzw. auf Lobby-Mitglieder beschränkt.
--  * Interne Funktionen beginnen mit "_" und sind für Clients gesperrt.
-- =============================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- Standardrechte: neue Funktionen sind NICHT automatisch für alle ausführbar.
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Hilfsfunktionen
-- -----------------------------------------------------------------------------
create or replace function public._err(code text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = code;
end $$;

-- "Weicher" Fehler für Code-Eingaben: wird als {"__error": code} zurückgegeben statt geworfen,
-- damit der Rate-Limit-Eintrag des Fehlversuchs erhalten bleibt (ein geworfener Fehler würde
-- die ganze Transaktion inkl. Zähler zurückrollen → Codes wären unbegrenzt erratbar).
-- Der Client behandelt __error genau wie einen geworfenen Fehler.
create or replace function public._soft_err(code text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('__error', code);
$$;

-- Aktueller Benutzer (Pflicht). Wirft NOT_AUTHENTICATED, wenn keine Sitzung vorliegt.
create or replace function public._uid() returns uuid
language plpgsql stable set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then perform public._err('NOT_AUTHENTICATED'); end if;
  return u;
end $$;

-- Normalisiert Text (Leerraum zusammenfassen, trimmen).
create or replace function public._clean(t text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g'));
$$;

-- Gültiger Spielername: 2–20 Zeichen, Buchstaben, Zahlen, Leerzeichen, _ . -
create or replace function public._valid_player_name(n text) returns boolean
language sql immutable set search_path = '' as $$
  select char_length(n) between 2 and 20 and n ~ '^[[:alnum:] _.-]+$';
$$;

-- Zufallscode aus einem Alphabet ohne verwechselbare Zeichen (kein 0/O, 1/I).
create or replace function public._random_code(len int) returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea := extensions.gen_random_bytes(len);
  r text := '';
begin
  for i in 0 .. len - 1 loop
    r := r || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
  end loop;
  return r;
end $$;

-- -----------------------------------------------------------------------------
-- Benutzerprofile
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  name          text not null,
  name_key      text generated always as (lower(name)) stored,
  avatar        smallint not null default 0 check (avatar between 0 and 11),
  -- Berechtigung zum Erstellen von SDecks. Wird NUR per SQL durch den Betreiber gesetzt
  -- (siehe docs/BACKEND.md), nie durch eine Client-Funktion.
  is_creator    boolean not null default false,
  settings      jsonb not null default '{}'::jsonb,
  last_seen     timestamptz not null default now(),
  stat_online   integer not null default 0,
  stat_rounds   integer not null default 0,
  stat_ba_wins  integer not null default 0,
  stat_points   integer not null default 0,
  best_question text,
  best_answer   text,
  best_votes    integer,
  created_at    timestamptz not null default now()
);
create unique index if not exists profiles_name_key on public.profiles (name_key);

-- Rate-Limits (Missbrauchsschutz)
create table if not exists public.rate_events (
  user_id uuid not null,
  action  text not null,
  at      timestamptz not null default now()
);
create index if not exists rate_events_idx on public.rate_events (user_id, action, at);

-- Echtzeit-Signal pro Benutzer: wird bei neuen Benachrichtigungen, Freundschafts- und
-- Bibliotheksänderungen erhöht. Clients abonnieren ihre eigene Zeile.
create table if not exists public.user_signals (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  version    bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.rate_events enable row level security;
alter table public.user_signals enable row level security;
revoke all on public.profiles, public.rate_events, public.user_signals from anon, authenticated;
grant select on public.user_signals to authenticated;
drop policy if exists "own signal" on public.user_signals;
create policy "own signal" on public.user_signals for select to authenticated using (user_id = auth.uid());

-- Zählt eine Aktion und wirft RATE_LIMITED, wenn das Limit im Zeitfenster überschritten ist.
create or replace function public._rate(p_action text, p_max int, p_window interval) returns void
language plpgsql set search_path = '' as $$
declare u uuid := public._uid(); n int;
begin
  select count(*) into n from public.rate_events where user_id = u and action = p_action and at > now() - p_window;
  if n >= p_max then perform public._err('RATE_LIMITED'); end if;
  insert into public.rate_events (user_id, action) values (u, p_action);
  -- gelegentlich aufräumen
  if random() < 0.02 then delete from public.rate_events where at < now() - interval '1 day'; end if;
end $$;

create or replace function public._bump_user(p_user uuid) returns void
language sql set search_path = '' as $$
  insert into public.user_signals (user_id) values (p_user)
  on conflict (user_id) do update set version = public.user_signals.version + 1, updated_at = now();
$$;

-- Profil des aktuellen Benutzers (Pflicht).
create or replace function public._me() returns public.profiles
language plpgsql set search_path = '' as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = public._uid();
  if not found then perform public._err('NO_PROFILE'); end if;
  return p;
end $$;

create or replace function public._profile_json(p public.profiles) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'name', p.name, 'avatar', p.avatar, 'isCreator', p.is_creator,
    'settings', p.settings,
    'stats', jsonb_build_object('online', p.stat_online, 'rounds', p.stat_rounds,
      'baWins', p.stat_ba_wins, 'points', p.stat_points),
    'best', case when p.best_answer is null then null else
      jsonb_build_object('q', p.best_question, 'a', p.best_answer, 'votes', p.best_votes) end,
    'createdAt', p.created_at);
$$;

-- -----------------------------------------------------------------------------
-- Konto-RPCs
-- -----------------------------------------------------------------------------

-- Prüft, ob ein Spielername frei ist (für die Login-Eingabe).
create or replace function public.name_available(p_name text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n text := public._clean(p_name);
begin
  perform public._uid();
  if not public._valid_player_name(n) then return false; end if;
  return not exists (select 1 from public.profiles where name_key = lower(n) and id <> auth.uid());
end $$;

-- Legt das Profil für die aktuelle (anonyme) Sitzung an.
create or replace function public.register(p_name text, p_avatar int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid(); n text := public._clean(p_name); p public.profiles;
begin
  select * into p from public.profiles where id = u;
  if found then return public._profile_json(p); end if;
  if not public._valid_player_name(n) then perform public._err('INVALID_NAME'); end if;
  if exists (select 1 from public.profiles where name_key = lower(n)) then perform public._err('NAME_TAKEN'); end if;
  insert into public.profiles (id, name, avatar)
  values (u, n, coalesce(p_avatar, floor(random() * 12)::int))
  returning * into p;
  insert into public.user_signals (user_id) values (u) on conflict do nothing;
  return public._profile_json(p);
exception when unique_violation then
  perform public._err('NAME_TAKEN');
  return null;
end $$;

create or replace function public.get_me() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  update public.profiles set last_seen = now() where id = public._uid() returning * into p;
  if not found then return null; end if;
  return public._profile_json(p);
end $$;

create or replace function public.update_profile(p_name text default null, p_avatar int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := public._me(); n text;
begin
  if p_name is not null then
    n := public._clean(p_name);
    if not public._valid_player_name(n) then perform public._err('INVALID_NAME'); end if;
    if exists (select 1 from public.profiles where name_key = lower(n) and id <> p.id) then perform public._err('NAME_TAKEN'); end if;
    perform public._rate('rename', 10, interval '1 hour');
    update public.profiles set name = n where id = p.id;
  end if;
  if p_avatar is not null then
    if p_avatar < 0 or p_avatar > 11 then perform public._err('INVALID_AVATAR'); end if;
    update public.profiles set avatar = p_avatar where id = p.id;
  end if;
  select * into p from public.profiles where id = p.id;
  return public._profile_json(p);
exception when unique_violation then
  perform public._err('NAME_TAKEN');
  return null;
end $$;

-- Speichert synchronisierte Einstellungen (Benachrichtigungskategorien, Theme, Sprache …).
create or replace function public.save_settings(p_settings jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := public._me();
begin
  if jsonb_typeof(p_settings) <> 'object' or length(p_settings::text) > 4000 then
    perform public._err('INVALID_INPUT');
  end if;
  update public.profiles set settings = p_settings where id = p.id returning * into p;
  return public._profile_json(p);
end $$;

-- Lebenszeichen der App (Online-Status für Freunde) + Signalversion + ungelesene Benachrichtigungen.
create or replace function public.ping() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid(); v bigint;
begin
  update public.profiles set last_seen = now() where id = u;
  if not found then perform public._err('NO_PROFILE'); end if;
  select version into v from public.user_signals where user_id = u;
  return jsonb_build_object('signal', coalesce(v, 0), 'serverTime', now());
end $$;
