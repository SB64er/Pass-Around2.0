-- =============================================================================
-- Pass Around – Online-Multiplayer
--
-- Architektur
--  * Alle Spielzustände liegen in Tabellen OHNE direkten Zugriff für Clients
--    (RLS aktiviert, keine Policies, keine Grants).
--  * Clients ändern den Zustand ausschliesslich über SECURITY-DEFINER-Funktionen
--    (RPC). Jede Funktion prüft Spieler-ID + geheimes Token, Rolle (Host) und
--    Spielphase. Punkte werden nur serverseitig vergeben.
--  * Echtzeit: Jede Änderung erhöht lobby_signals.version. Clients abonnieren diese
--    Zeile über Supabase Realtime (postgres_changes) und laden danach ihren
--    persönlichen Zustand per get_state(). Zusätzlich sendet jeder Client alle
--    paar Sekunden heartbeat() (Lebenszeichen + Fallback-Synchronisierung).
-- =============================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Tabellen
-- -----------------------------------------------------------------------------
create table if not exists public.lobbies (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique check (code ~ '^[0-9]{6}$'),
  mode             text not null check (mode in ('one', 'wild', 'best')),
  status           text not null default 'waiting' check (status in ('waiting', 'playing')),
  phase            text not null default 'lobby' check (phase in ('lobby', 'card', 'answering', 'voting', 'results')),
  round            integer not null default 0,
  host_id          uuid,
  current_card_pos integer,
  version          bigint not null default 1,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists public.lobby_cards (
  lobby_id       uuid not null references public.lobbies (id) on delete cascade,
  pos            integer not null,
  card_id        text not null,
  category       text not null,
  category_name  text not null,
  category_color text not null,
  text           text not null,
  played         boolean not null default false,
  primary key (lobby_id, pos)
);

create table if not exists public.players (
  id         uuid primary key default gen_random_uuid(),
  lobby_id   uuid not null references public.lobbies (id) on delete cascade,
  name       text not null,
  token_hash text not null,
  seat       integer not null,
  score      integer not null default 0 check (score >= 0),
  ready      boolean not null default false,
  card_pos   integer,
  joined_at  timestamptz not null default clock_timestamp(),
  last_seen  timestamptz not null default now(),
  left_at    timestamptz
);
create unique index if not exists players_unique_name
  on public.players (lobby_id, lower(name)) where left_at is null;
create index if not exists players_lobby on public.players (lobby_id);

alter table public.lobbies
  drop constraint if exists lobbies_host_fk,
  add constraint lobbies_host_fk foreign key (host_id) references public.players (id) on delete set null
  deferrable initially deferred;

create table if not exists public.answers (
  id         uuid primary key default gen_random_uuid(),
  lobby_id   uuid not null references public.lobbies (id) on delete cascade,
  round      integer not null,
  player_id  uuid not null references public.players (id) on delete cascade,
  text       text not null,
  sort_key   double precision not null default random(),
  created_at timestamptz not null default now(),
  unique (lobby_id, round, player_id)
);

create table if not exists public.votes (
  lobby_id  uuid not null references public.lobbies (id) on delete cascade,
  round     integer not null,
  voter_id  uuid not null references public.players (id) on delete cascade,
  answer_id uuid not null references public.answers (id) on delete cascade,
  primary key (lobby_id, round, voter_id)
);

create table if not exists public.round_results (
  lobby_id   uuid not null references public.lobbies (id) on delete cascade,
  round      integer not null,
  winners    jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  primary key (lobby_id, round)
);

-- Einzige für Clients lesbare Tabelle: enthält nur Lobby-ID + Versionszähler.
create table if not exists public.lobby_signals (
  lobby_id   uuid primary key references public.lobbies (id) on delete cascade,
  version    bigint not null default 1,
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Zugriffsregeln: Clients dürfen nichts direkt lesen oder schreiben,
-- ausser lobby_signals lesen (für Realtime-Benachrichtigungen).
-- -----------------------------------------------------------------------------
alter table public.lobbies enable row level security;
alter table public.lobby_cards enable row level security;
alter table public.players enable row level security;
alter table public.answers enable row level security;
alter table public.votes enable row level security;
alter table public.round_results enable row level security;
alter table public.lobby_signals enable row level security;

revoke all on public.lobbies, public.lobby_cards, public.players, public.answers,
  public.votes, public.round_results, public.lobby_signals from anon, authenticated;
grant select on public.lobby_signals to anon, authenticated;

drop policy if exists "signals readable" on public.lobby_signals;
create policy "signals readable" on public.lobby_signals for select to anon, authenticated using (true);

-- Realtime für lobby_signals aktivieren (nur wenn die Supabase-Publikation existiert).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'lobby_signals'
     ) then
    alter publication supabase_realtime add table public.lobby_signals;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- Interne Hilfsfunktionen (nicht von Clients aufrufbar)
-- -----------------------------------------------------------------------------
create or replace function public._err(code text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = code;
end $$;

create or replace function public._hash(token text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(token, 'sha256'), 'hex');
$$;

-- Aktiv = nicht verlassen und Lebenszeichen innerhalb der letzten 20 Sekunden.
create or replace function public._is_active(p public.players) returns boolean
language sql stable set search_path = '' as $$
  select p.left_at is null and p.last_seen > now() - interval '20 seconds';
$$;

create or replace function public._touch(p_lobby uuid) returns void
language plpgsql set search_path = '' as $$
declare v bigint;
begin
  update public.lobbies set version = version + 1, updated_at = now() where id = p_lobby returning version into v;
  if v is not null then
    insert into public.lobby_signals (lobby_id, version, updated_at) values (p_lobby, v, now())
    on conflict (lobby_id) do update set version = excluded.version, updated_at = excluded.updated_at;
  end if;
end $$;

-- Prüft Spieler + Token und sperrt die Lobby für die Dauer der Transaktion.
create or replace function public._auth(p_player uuid, p_token text) returns public.players
language plpgsql set search_path = '' as $$
declare me public.players;
begin
  if p_player is null or p_token is null then perform public._err('INVALID_SESSION'); end if;
  select * into me from public.players where id = p_player;
  if not found or me.left_at is not null or me.token_hash <> public._hash(p_token) then
    perform public._err('INVALID_SESSION');
  end if;
  perform 1 from public.lobbies where id = me.lobby_id for update;
  if not found then perform public._err('LOBBY_NOT_FOUND'); end if;
  -- erneut lesen (nach Sperre) und Lebenszeichen setzen
  update public.players set last_seen = now() where id = p_player returning * into me;
  return me;
end $$;

-- Zieht eine Karte ohne Wiederholung, bis alle Karten der Lobby gespielt wurden.
create or replace function public._draw(p_lobby uuid) returns integer
language plpgsql set search_path = '' as $$
declare v_pos integer;
begin
  select pos into v_pos from public.lobby_cards
   where lobby_id = p_lobby and not played order by random() limit 1;
  if v_pos is null then
    -- Neuer Durchgang: alles zurücksetzen ausser den gerade angezeigten Karten.
    update public.lobby_cards c set played = false
     where c.lobby_id = p_lobby
       and c.pos is distinct from (select current_card_pos from public.lobbies where id = p_lobby)
       and not exists (select 1 from public.players p where p.lobby_id = p_lobby and p.left_at is null and p.card_pos = c.pos);
    select pos into v_pos from public.lobby_cards
     where lobby_id = p_lobby and not played order by random() limit 1;
    if v_pos is null then
      update public.lobby_cards set played = false where lobby_id = p_lobby;
      select pos into v_pos from public.lobby_cards where lobby_id = p_lobby order by random() limit 1;
    end if;
  end if;
  if v_pos is not null then
    update public.lobby_cards set played = true where lobby_id = p_lobby and pos = v_pos;
  end if;
  return v_pos;
end $$;

-- Startet eine neue Runde gemäss Spielmodus.
create or replace function public._deal_round(p_lobby uuid) returns void
language plpgsql set search_path = '' as $$
declare l public.lobbies; p record;
begin
  select * into l from public.lobbies where id = p_lobby;
  update public.players set ready = false where lobby_id = p_lobby;
  if l.mode = 'wild' then
    update public.lobbies set round = round + 1, phase = 'card', current_card_pos = null where id = p_lobby;
    update public.players set card_pos = null where lobby_id = p_lobby;
    for p in select id from public.players where lobby_id = p_lobby and left_at is null order by joined_at loop
      update public.players set card_pos = public._draw(p_lobby) where id = p.id;
    end loop;
  else
    update public.lobbies
       set round = round + 1,
           phase = case when l.mode = 'best' then 'answering' else 'card' end,
           current_card_pos = public._draw(p_lobby)
     where id = p_lobby;
  end if;
end $$;

-- Wertet die Abstimmung aus. Alle Erstplatzierten erhalten einen Punkt.
create or replace function public._tally(p_lobby uuid) returns void
language plpgsql set search_path = '' as $$
declare l public.lobbies; v_max integer; v_winners jsonb;
begin
  select * into l from public.lobbies where id = p_lobby;
  select coalesce(max(cnt), 0) into v_max from (
    select a.id, count(v.voter_id) as cnt
      from public.answers a left join public.votes v on v.answer_id = a.id
     where a.lobby_id = p_lobby and a.round = l.round group by a.id) s;

  if v_max = 0 and (select count(*) from public.answers where lobby_id = p_lobby and round = l.round) = 1 then
    v_max := -1; -- einzige Antwort gewinnt automatisch
  end if;

  with counts as (
    select a.id, a.player_id, a.text, count(v.voter_id)::integer as cnt
      from public.answers a left join public.votes v on v.answer_id = a.id
     where a.lobby_id = p_lobby and a.round = l.round
     group by a.id, a.player_id, a.text
  ), w as (
    select c.* from counts c where (v_max > 0 and c.cnt = v_max) or v_max = -1
  ), upd as (
    update public.players p set score = p.score + 1 from w where p.id = w.player_id returning p.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'answerId', w.id, 'playerId', w.player_id, 'name', pl.name, 'text', w.text, 'votes', w.cnt)), '[]'::jsonb)
    into v_winners
    from w join public.players pl on pl.id = w.player_id;

  insert into public.round_results (lobby_id, round, winners) values (p_lobby, l.round, v_winners)
  on conflict (lobby_id, round) do update set winners = excluded.winners;
  update public.lobbies set phase = 'results' where id = p_lobby;
end $$;

-- Hostwechsel, Phasenwechsel und Rundenstart nach Abschluss aller Aktionen.
-- Gibt true zurück, wenn sich etwas geändert hat.
create or replace function public._maintain(p_lobby uuid) returns boolean
language plpgsql set search_path = '' as $$
declare
  l public.lobbies;
  host public.players;
  v_new uuid;
  v_changed boolean := false;
  v_active integer;
  v_pending integer;
  v_answers integer;
begin
  select * into l from public.lobbies where id = p_lobby;
  if not found then return false; end if;

  -- 1) Hostwechsel: Host hat verlassen oder ist seit >30 s ohne Lebenszeichen.
  select * into host from public.players where id = l.host_id;
  if host.id is null or host.left_at is not null or host.last_seen < now() - interval '30 seconds' then
    select p.id into v_new from public.players p
     where p.lobby_id = p_lobby and p.left_at is null and p.id is distinct from host.id
       and p.last_seen > now() - interval '20 seconds'
     order by p.joined_at limit 1;
    if v_new is null and (host.id is null or host.left_at is not null) then
      select p.id into v_new from public.players p
       where p.lobby_id = p_lobby and p.left_at is null order by p.last_seen desc limit 1;
    end if;
    if v_new is not null and v_new is distinct from l.host_id then
      update public.lobbies set host_id = v_new where id = p_lobby;
      v_changed := true;
    end if;
  end if;

  if l.status <> 'playing' then return v_changed; end if;

  select count(*) into v_active from public.players p where p.lobby_id = p_lobby and public._is_active(p);
  if v_active = 0 then return v_changed; end if;

  -- 2) Wild Cards: alle aktiven Spieler bereit → nächste Runde synchron starten.
  if l.mode = 'wild' and l.phase = 'card' then
    select count(*) into v_pending from public.players p
     where p.lobby_id = p_lobby and public._is_active(p) and not p.ready;
    if v_pending = 0 then
      perform public._deal_round(p_lobby);
      v_changed := true;
    end if;
  end if;

  -- 3) Best Answer: alle aktiven Spieler haben geantwortet → Abstimmung.
  if l.mode = 'best' and l.phase = 'answering' then
    select count(*) into v_pending from public.players p
     where p.lobby_id = p_lobby and public._is_active(p)
       and not exists (select 1 from public.answers a where a.lobby_id = p_lobby and a.round = l.round and a.player_id = p.id);
    select count(*) into v_answers from public.answers a
     where a.lobby_id = p_lobby and a.round = l.round
       and exists (select 1 from public.players p where p.id = a.player_id and p.left_at is null);
    if v_pending = 0 and v_answers >= 2 then
      update public.lobbies set phase = 'voting' where id = p_lobby;
      l.phase := 'voting';
      v_changed := true;
    elsif v_pending = 0 and v_answers = 1 then
      perform public._tally(p_lobby);
      return true;
    end if;
  end if;

  -- 4) Abstimmung: alle stimmberechtigten aktiven Spieler haben abgestimmt → Auswertung.
  if l.mode = 'best' and l.phase = 'voting' then
    select count(*) into v_pending from public.players p
     where p.lobby_id = p_lobby and public._is_active(p)
       and exists (select 1 from public.answers a where a.lobby_id = p_lobby and a.round = l.round and a.player_id <> p.id)
       and not exists (select 1 from public.votes v where v.lobby_id = p_lobby and v.round = l.round and v.voter_id = p.id);
    if v_pending = 0 then
      perform public._tally(p_lobby);
      v_changed := true;
    end if;
  end if;

  return v_changed;
end $$;

-- Persönliche Sicht auf den Lobby-Zustand (Antworten bleiben bis zur Auswertung anonym).
create or replace function public._state(p_lobby uuid, p_player uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare l public.lobbies; me public.players; v_card jsonb; v_answers jsonb; v_players jsonb; v_result jsonb; v_my_vote uuid; v_deck integer;
begin
  select * into l from public.lobbies where id = p_lobby;
  select * into me from public.players where id = p_player;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'seat', p.seat, 'score', p.score,
      'isHost', p.id = l.host_id, 'active', public._is_active(p), 'ready', p.ready,
      'answered', exists (select 1 from public.answers a where a.lobby_id = l.id and a.round = l.round and a.player_id = p.id),
      'voted', exists (select 1 from public.votes v where v.lobby_id = l.id and v.round = l.round and v.voter_id = p.id)
    ) order by p.joined_at), '[]'::jsonb)
    into v_players from public.players p where p.lobby_id = l.id and p.left_at is null;

  select jsonb_build_object('id', c.card_id, 'category', c.category, 'categoryName', c.category_name,
                            'color', c.category_color, 'text', c.text)
    into v_card from public.lobby_cards c
   where c.lobby_id = l.id and c.pos = case when l.mode = 'wild' then me.card_pos else l.current_card_pos end;

  if l.mode = 'best' and l.phase in ('voting', 'results') then
    select coalesce(jsonb_agg(
             jsonb_build_object('id', a.id, 'text', a.text, 'mine', a.player_id = p_player)
             || case when l.phase = 'results' then jsonb_build_object(
                  'author', pl.name,
                  'votes', (select count(*) from public.votes v where v.answer_id = a.id))
                else '{}'::jsonb end
             order by a.sort_key), '[]'::jsonb)
      into v_answers
      from public.answers a join public.players pl on pl.id = a.player_id
     where a.lobby_id = l.id and a.round = l.round and pl.left_at is null;
  end if;

  select answer_id into v_my_vote from public.votes where lobby_id = l.id and round = l.round and voter_id = p_player;
  select winners into v_result from public.round_results where lobby_id = l.id and round = l.round;
  select count(*) into v_deck from public.lobby_cards where lobby_id = l.id;

  return jsonb_build_object(
    'lobby', jsonb_build_object('id', l.id, 'code', l.code, 'mode', l.mode, 'status', l.status, 'phase', l.phase,
                                'round', l.round, 'hostId', l.host_id, 'version', l.version, 'deckSize', v_deck),
    'me', jsonb_build_object('id', me.id, 'name', me.name, 'isHost', me.id = l.host_id, 'ready', me.ready,
                             'answered', exists (select 1 from public.answers a where a.lobby_id = l.id and a.round = l.round and a.player_id = me.id)),
    'players', v_players,
    'card', v_card,
    'answers', coalesce(v_answers, '[]'::jsonb),
    'myVote', v_my_vote,
    'winners', case when l.phase = 'results' then coalesce(v_result, '[]'::jsonb) else null end,
    'serverTime', now()
  );
end $$;

create or replace function public._clean_name(p_name text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if char_length(v) < 1 or char_length(v) > 16 then perform public._err('INVALID_NAME'); end if;
  return v;
end $$;

-- Lädt die Karten des Hosts in die Lobby (max. 1000 Karten).
create or replace function public._load_cards(p_lobby uuid, p_cards jsonb) returns void
language plpgsql set search_path = '' as $$
declare v_count integer;
begin
  if p_cards is null or jsonb_typeof(p_cards) <> 'array' then perform public._err('NO_CARDS'); end if;
  v_count := jsonb_array_length(p_cards);
  if v_count = 0 then perform public._err('NO_CARDS'); end if;
  if v_count > 1000 then perform public._err('TOO_MANY_CARDS'); end if;
  insert into public.lobby_cards (lobby_id, pos, card_id, category, category_name, category_color, text)
  select p_lobby, (e.ord - 1)::integer,
         left(coalesce(e.v ->> 'id', 'card-' || e.ord), 80),
         left(coalesce(e.v ->> 'category', ''), 80),
         left(coalesce(e.v ->> 'categoryName', ''), 80),
         case when (e.v ->> 'color') ~ '^#[0-9A-Fa-f]{6}$' then e.v ->> 'color' else '#30D158' end,
         left(btrim(e.v ->> 'text'), 200)
    from jsonb_array_elements(p_cards) with ordinality as e(v, ord)
   where coalesce(btrim(e.v ->> 'text'), '') <> '';
  if not exists (select 1 from public.lobby_cards where lobby_id = p_lobby) then perform public._err('NO_CARDS'); end if;
end $$;

-- -----------------------------------------------------------------------------
-- Öffentliche API (RPC)
-- -----------------------------------------------------------------------------

-- Entfernt abgelaufene und leere Lobbys.
create or replace function public.cleanup_lobbies() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  with dead as (
    select l.id from public.lobbies l
     where l.updated_at < now() - interval '12 hours'
        or not exists (select 1 from public.players p where p.lobby_id = l.id and p.left_at is null)
        or not exists (select 1 from public.players p where p.lobby_id = l.id and p.left_at is null
                         and p.last_seen > now() - interval '30 minutes')
  )
  delete from public.lobbies l using dead where l.id = dead.id and l.created_at < now() - interval '1 minute';
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.create_lobby(p_name text, p_mode text, p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_name text; v_code text; v_lobby uuid; v_player uuid; v_token text; i integer := 0;
begin
  v_name := public._clean_name(p_name);
  if p_mode not in ('one', 'wild', 'best') then perform public._err('INVALID_MODE'); end if;
  perform public.cleanup_lobbies();

  loop
    i := i + 1;
    v_code := lpad((floor(random() * 1000000))::integer::text, 6, '0');
    exit when not exists (select 1 from public.lobbies where code = v_code);
    if i > 50 then perform public._err('NO_CODE_AVAILABLE'); end if;
  end loop;

  insert into public.lobbies (code, mode) values (v_code, p_mode) returning id into v_lobby;
  perform public._load_cards(v_lobby, p_cards);

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.players (lobby_id, name, token_hash, seat)
  values (v_lobby, v_name, public._hash(v_token), 0) returning id into v_player;
  update public.lobbies set host_id = v_player where id = v_lobby;
  perform public._touch(v_lobby);

  return jsonb_build_object('lobbyId', v_lobby, 'playerId', v_player, 'token', v_token, 'code', v_code,
                            'state', public._state(v_lobby, v_player));
end $$;

-- Prüft einen Lobby-Code (ohne beizutreten).
create or replace function public.check_lobby(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.lobbies; n integer;
begin
  if p_code !~ '^[0-9]{6}$' then perform public._err('INVALID_CODE'); end if;
  select * into l from public.lobbies where code = p_code;
  if not found then perform public._err('LOBBY_NOT_FOUND'); end if;
  select count(*) into n from public.players where lobby_id = l.id and left_at is null;
  if n = 0 then perform public._err('LOBBY_NOT_FOUND'); end if;
  return jsonb_build_object('mode', l.mode, 'status', l.status, 'players', n);
end $$;

create or replace function public.join_lobby(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.lobbies; v_name text; v_player uuid; v_token text; v_seat integer; other public.players;
begin
  v_name := public._clean_name(p_name);
  if p_code !~ '^[0-9]{6}$' then perform public._err('INVALID_CODE'); end if;
  select * into l from public.lobbies where code = p_code for update;
  if not found then perform public._err('LOBBY_NOT_FOUND'); end if;
  if not exists (select 1 from public.players where lobby_id = l.id and left_at is null) then
    perform public._err('LOBBY_NOT_FOUND');
  end if;

  -- Doppelte Namen vermeiden. Ein seit >2 Min. getrennter Spieler gibt seinen Namen frei.
  select * into other from public.players
   where lobby_id = l.id and left_at is null and lower(name) = lower(v_name);
  if found then
    if other.last_seen > now() - interval '2 minutes' then perform public._err('NAME_TAKEN'); end if;
    update public.players set left_at = now() where id = other.id;
  end if;

  if (select count(*) from public.players where lobby_id = l.id and left_at is null) >= 12 then
    perform public._err('LOBBY_FULL');
  end if;

  select coalesce(max(seat) + 1, 0) into v_seat from public.players where lobby_id = l.id;
  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.players (lobby_id, name, token_hash, seat)
  values (l.id, v_name, public._hash(v_token), v_seat) returning id into v_player;

  -- Später Beitritt in Wild Cards: eigene Karte sofort zuteilen.
  if l.status = 'playing' and l.mode = 'wild' then
    update public.players set card_pos = public._draw(l.id) where id = v_player;
  end if;

  perform public._maintain(l.id);
  perform public._touch(l.id);
  return jsonb_build_object('lobbyId', l.id, 'playerId', v_player, 'token', v_token, 'code', l.code,
                            'state', public._state(l.id, v_player));
end $$;

create or replace function public.get_state(p_player uuid, p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.players;
begin
  me := public._auth(p_player, p_token);
  if public._maintain(me.lobby_id) then perform public._touch(me.lobby_id); end if;
  return public._state(me.lobby_id, me.id);
end $$;

-- Lebenszeichen + aktueller Zustand (Fallback, falls Realtime nicht verbunden ist).
create or replace function public.heartbeat(p_player uuid, p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return public.get_state(p_player, p_token);
end $$;

create or replace function public.leave_lobby(p_player uuid, p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.players;
begin
  me := public._auth(p_player, p_token);
  update public.players set left_at = now(), ready = false where id = me.id;
  if not exists (select 1 from public.players where lobby_id = me.lobby_id and left_at is null) then
    delete from public.lobbies where id = me.lobby_id;
    return;
  end if;
  perform public._maintain(me.lobby_id);
  perform public._touch(me.lobby_id);
end $$;

create or replace function public.start_game(p_player uuid, p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.players; l public.lobbies; n integer;
begin
  me := public._auth(p_player, p_token);
  perform public._maintain(me.lobby_id);
  select * into l from public.lobbies where id = me.lobby_id;
  if l.host_id <> me.id then perform public._err('NOT_HOST'); end if;
  if l.status <> 'waiting' then perform public._err('ALREADY_STARTED'); end if;
  select count(*) into n from public.players p where p.lobby_id = l.id and public._is_active(p);
  if n < 2 then perform public._err('NOT_ENOUGH_PLAYERS'); end if;
  update public.players set score = 0, ready = false where lobby_id = l.id;
  update public.lobbies set status = 'playing', round = 0 where id = l.id;
  perform public._deal_round(l.id);
  perform public._touch(l.id);
  return public._state(l.id, me.id);
end $$;

-- Host: nächste Karte (One Card), nächste Runde (Wild Cards / Best Answer nach Auswertung).
create or replace function public.next_round(p_player uuid, p_token text, p_round integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.players; l public.lobbies;
begin
  me := public._auth(p_player, p_token);
  perform public._maintain(me.lobby_id);
  select * into l from public.lobbies where id = me.lobby_id;
  if l.host_id <> me.id then perform public._err('NOT_HOST'); end if;
  if l.status <> 'playing' then perform public._err('NOT_STARTED'); end if;
  -- Schutz vor Doppelklicks / veralteten Clients.
  if p_round is not null and p_round <> l.round then return public._state(l.id, me.id); end if;
  if l.mode = 'best' and l.phase <> 'results' then perform public._err('ROUND_NOT_FINISHED'); end if;
  perform public._deal_round(l.id);
  perform public._touch(l.id);
  return public._state(l.id, me.id);
end $$;

-- Wild Cards: Spieler meldet sich bereit (oder nimmt es zurück).
create or replace function public.set_ready(p_player uuid, p_token text, p_ready boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.players; l public.lobbies;
begin
  me := public._auth(p_player, p_token);
  select * into l from public.lobbies where id = me.lobby_id;
  if l.status <> 'playing' or l.mode <> 'wild' then perform public._err('INVALID_PHASE'); end if;
  update public.players set ready = coalesce(p_ready, true) where id = me.id;
  perform public._maintain(l.id);
  perform public._touch(l.id);
  return public._state(l.id, me.id);
end $$;

create or replace function public.submit_answer(p_player uuid, p_token text, p_text text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.players; l public.lobbies; v_text text;
begin
  me := public._auth(p_player, p_token);
  select * into l from public.lobbies where id = me.lobby_id;
  if l.mode <> 'best' or l.status <> 'playing' or l.phase <> 'answering' then perform public._err('INVALID_PHASE'); end if;
  v_text := btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
  if char_length(v_text) < 1 or char_length(v_text) > 120 then perform public._err('INVALID_ANSWER'); end if;
  insert into public.answers (lobby_id, round, player_id, text) values (l.id, l.round, me.id, v_text)
  on conflict (lobby_id, round, player_id) do nothing;
  if not found then perform public._err('ALREADY_ANSWERED'); end if;
  perform public._maintain(l.id);
  perform public._touch(l.id);
  return public._state(l.id, me.id);
end $$;

create or replace function public.submit_vote(p_player uuid, p_token text, p_answer uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.players; l public.lobbies; a public.answers;
begin
  me := public._auth(p_player, p_token);
  select * into l from public.lobbies where id = me.lobby_id;
  if l.mode <> 'best' or l.status <> 'playing' or l.phase <> 'voting' then perform public._err('INVALID_PHASE'); end if;
  select * into a from public.answers where id = p_answer and lobby_id = l.id and round = l.round;
  if not found then perform public._err('INVALID_VOTE'); end if;
  if a.player_id = me.id then perform public._err('OWN_ANSWER'); end if;
  insert into public.votes (lobby_id, round, voter_id, answer_id) values (l.id, l.round, me.id, a.id)
  on conflict (lobby_id, round, voter_id) do nothing;
  if not found then perform public._err('ALREADY_VOTED'); end if;
  perform public._maintain(l.id);
  perform public._touch(l.id);
  return public._state(l.id, me.id);
end $$;

-- Host: Phase vorzeitig beenden, wenn jemand nicht reagiert
-- (Antworten → Abstimmung ab 2 Antworten; Abstimmung → Auswertung ab 1 Stimme).
create or replace function public.force_advance(p_player uuid, p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.players; l public.lobbies; n integer;
begin
  me := public._auth(p_player, p_token);
  perform public._maintain(me.lobby_id);
  select * into l from public.lobbies where id = me.lobby_id;
  if l.host_id <> me.id then perform public._err('NOT_HOST'); end if;
  if l.mode <> 'best' or l.status <> 'playing' then perform public._err('INVALID_PHASE'); end if;
  if l.phase = 'answering' then
    select count(*) into n from public.answers a join public.players p on p.id = a.player_id
     where a.lobby_id = l.id and a.round = l.round and p.left_at is null;
    if n < 2 then perform public._err('NOT_ENOUGH_ANSWERS'); end if;
    update public.lobbies set phase = 'voting' where id = l.id;
  elsif l.phase = 'voting' then
    select count(*) into n from public.votes where lobby_id = l.id and round = l.round;
    if n < 1 then perform public._err('NOT_ENOUGH_VOTES'); end if;
    perform public._tally(l.id);
  else
    perform public._err('INVALID_PHASE');
  end if;
  perform public._touch(l.id);
  return public._state(l.id, me.id);
end $$;

-- -----------------------------------------------------------------------------
-- Rechte: interne Funktionen sperren, öffentliche API freigeben
-- -----------------------------------------------------------------------------
revoke execute on function
  public._err(text), public._hash(text), public._is_active(public.players), public._touch(uuid),
  public._auth(uuid, text), public._draw(uuid), public._deal_round(uuid), public._tally(uuid),
  public._maintain(uuid), public._state(uuid, uuid), public._clean_name(text), public._load_cards(uuid, jsonb),
  public.cleanup_lobbies()
from public, anon, authenticated;

revoke execute on function
  public.create_lobby(text, text, jsonb), public.check_lobby(text), public.join_lobby(text, text),
  public.get_state(uuid, text), public.heartbeat(uuid, text), public.leave_lobby(uuid, text),
  public.start_game(uuid, text), public.next_round(uuid, text, integer), public.set_ready(uuid, text, boolean),
  public.submit_answer(uuid, text, text), public.submit_vote(uuid, text, uuid), public.force_advance(uuid, text)
from public;

grant execute on function
  public.create_lobby(text, text, jsonb), public.check_lobby(text), public.join_lobby(text, text),
  public.get_state(uuid, text), public.heartbeat(uuid, text), public.leave_lobby(uuid, text),
  public.start_game(uuid, text), public.next_round(uuid, text, integer), public.set_ready(uuid, text, boolean),
  public.submit_answer(uuid, text, text), public.submit_vote(uuid, text, uuid), public.force_advance(uuid, text)
to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Automatische Bereinigung (pg_cron, falls verfügbar). Zusätzlich räumt
-- create_lobby() bei jeder neuen Lobby auf, daher funktioniert es auch ohne pg_cron.
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
      perform cron.schedule('pass-around-cleanup', '*/15 * * * *', 'select public.cleanup_lobbies()');
    exception when others then
      raise notice 'pg_cron nicht verfügbar – Bereinigung läuft über create_lobby()';
    end;
  end if;
end $$;
