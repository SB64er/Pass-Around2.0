-- =============================================================================
-- Online-Multiplayer: private Lobbys, One Card / Wild Cards / Best Answer Online.
--
--  * Der Server ist die einzige Instanz, die Spielzustände entscheidet (Phasenwechsel,
--    Kartenziehung, Punkte). Clients senden nur Absichten (Antwort, Stimme, Host-Aktion).
--  * Jede Aktion sperrt die Lobby-Zeile (FOR UPDATE) → keine Wettläufe, keine doppelten
--    Stimmen/Antworten (zusätzlich Primärschlüssel), Punkte werden genau einmal vergeben
--    (round_scores-Primärschlüssel + Phasenwechsel in derselben Transaktion).
--  * Anonymität: Während der Abstimmung liefert _state() Antworten ohne Autor.
--  * Verbindung: Heartbeat alle 4 s. Nach 10 s ohne Lebenszeichen gilt ein Spieler als
--    "Verbindung unterbrochen", nach weiteren 60 s wird er aus der aktiven Liste entfernt.
-- =============================================================================

create table if not exists public.lobbies (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  name          text not null check (char_length(name) between 1 and 30),
  mode          text not null check (mode in ('one', 'wild', 'best')),
  status        text not null default 'waiting' check (status in ('waiting', 'playing', 'closed')),
  phase         text not null default 'lobby' check (phase in ('lobby', 'question', 'vote', 'overview', 'rank', 'blocked', 'final', 'ended')),
  blocked       text,
  round         integer not null default 0,
  rounds_done   integer not null default 0,
  host_id       uuid,
  card_pos      integer,
  closed_reason text,
  version       bigint not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.lobby_cards (
  lobby_id  uuid not null references public.lobbies (id) on delete cascade,
  pos       integer not null,
  card_id   text not null,
  deck_name text not null,
  color     text not null,
  text      text not null,
  played    boolean not null default false,
  primary key (lobby_id, pos)
);

create table if not exists public.lobby_members (
  lobby_id      uuid not null references public.lobbies (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  name          text not null,
  avatar        smallint not null default 0,
  seat          integer not null,
  state         text not null check (state in ('active', 'pending', 'requesting', 'gone', 'declined')),
  gone_reason   text check (gone_reason in ('left', 'kicked', 'timeout')),
  is_returning boolean not null default false,
  score         integer not null default 0,
  rounds_played integer not null default 0,
  stats_done    boolean not null default false,
  last_seen     timestamptz not null default now(),
  req_at        timestamptz,
  joined_at     timestamptz not null default clock_timestamp(),
  primary key (lobby_id, user_id)
);
create index if not exists lobby_members_user on public.lobby_members (user_id);

create table if not exists public.member_history (
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  user_id  uuid not null,
  pos      integer not null,
  primary key (lobby_id, user_id, pos)
);

create table if not exists public.round_cards (
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  round    integer not null,
  user_id  uuid not null,
  pos      integer not null,
  primary key (lobby_id, round, user_id)
);

create table if not exists public.answers (
  id         uuid primary key default gen_random_uuid(),
  lobby_id   uuid not null references public.lobbies (id) on delete cascade,
  round      integer not null,
  user_id    uuid not null,
  text       text not null check (char_length(text) between 1 and 200),
  pos        integer,
  sort_key   double precision not null default random(),
  created_at timestamptz not null default clock_timestamp(),
  unique (lobby_id, round, user_id)
);

create table if not exists public.votes (
  lobby_id  uuid not null references public.lobbies (id) on delete cascade,
  round     integer not null,
  voter_id  uuid not null,
  answer_id uuid not null references public.answers (id) on delete cascade,
  primary key (lobby_id, round, voter_id)
);

create table if not exists public.round_scores (
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  round    integer not null,
  user_id  uuid not null,
  votes    integer not null,
  place    integer not null,
  points   integer not null,
  ord      integer not null,
  voided   boolean not null default false,
  primary key (lobby_id, round, user_id)
);

create table if not exists public.lobby_signals (
  lobby_id   uuid primary key references public.lobbies (id) on delete cascade,
  version    bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.lobbies enable row level security;
alter table public.lobby_cards enable row level security;
alter table public.lobby_members enable row level security;
alter table public.member_history enable row level security;
alter table public.round_cards enable row level security;
alter table public.answers enable row level security;
alter table public.votes enable row level security;
alter table public.round_scores enable row level security;
alter table public.lobby_signals enable row level security;
revoke all on public.lobbies, public.lobby_cards, public.lobby_members, public.member_history, public.round_cards,
  public.answers, public.votes, public.round_scores, public.lobby_signals from anon, authenticated;
grant select on public.lobby_signals to authenticated;
drop policy if exists "member signal" on public.lobby_signals;
create policy "member signal" on public.lobby_signals for select to authenticated
  using (exists (select 1 from public.lobby_members m where m.lobby_id = lobby_signals.lobby_id and m.user_id = auth.uid()));

-- -----------------------------------------------------------------------------
-- Konstanten & Hilfsfunktionen
-- -----------------------------------------------------------------------------
create or replace function public._min_players(p_mode text) returns int
language sql immutable set search_path = '' as $$ select case p_mode when 'best' then 3 else 2 end $$;
create or replace function public._max_players() returns int
language sql immutable set search_path = '' as $$ select 10 $$;
-- Sekunden ohne Lebenszeichen, ab denen "Verbindung unterbrochen" angezeigt wird
create or replace function public._dc_after() returns interval
language sql immutable set search_path = '' as $$ select interval '10 seconds' $$;
-- danach noch 60 s Kulanz, bevor ein Spieler entfernt wird
create or replace function public._drop_after() returns interval
language sql immutable set search_path = '' as $$ select interval '70 seconds' $$;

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

-- Lobby sperren (Pflicht).
create or replace function public._lock_lobby(p_lobby uuid) returns public.lobbies
language plpgsql set search_path = '' as $$
declare l public.lobbies;
begin
  select * into l from public.lobbies where id = p_lobby for update;
  if not found then perform public._err('LOBBY_NOT_FOUND'); end if;
  return l;
end $$;

create or replace function public._member(p_lobby uuid, p_user uuid) returns public.lobby_members
language sql stable set search_path = '' as $$
  select * from public.lobby_members where lobby_id = p_lobby and user_id = p_user;
$$;

-- Punktevergabe Best Answer – identisch mit src/game/scoring.ts (VOID_TIE_SCOPE = 'podium').
-- Eingabe: [{id, votes, name}] → Ausgabe: {voided, scores:[{id, votes, place, points, ord}]}
create or replace function public._score_round(p_entries jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  with e as (
    select x ->> 'id' as id, greatest(0, coalesce((x ->> 'votes')::int, 0)) as votes,
           coalesce(x ->> 'name', '') as name, t.i
      from jsonb_array_elements(coalesce(p_entries, '[]'::jsonb)) with ordinality as t(x, i)
  ), r as (
    -- Wettkampfplätze (1, 1, 3 …); Reihenfolge bei Gleichstand: Name, dann Eingabe
    select e.*, rank() over (order by e.votes desc) as pl,
           row_number() over (order by e.votes desc, e.name collate "C", e.i) as ord
      from e
  ), g as (
    -- Gruppengrösse pro Platz, nur Spieler mit Stimmen
    select pl, count(*) as n from r where votes > 0 group by pl
  ), v as (
    -- Dreier-Gleichstand (oder mehr) auf Platz 1–3 → Runde punktlos
    select exists (select 1 from g where n >= 3 and pl <= 3) as voided
  )
  select jsonb_build_object('voided', v.voided, 'scores', coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'votes', r.votes, 'place', r.pl, 'ord', r.ord,
      'points', case when v.voided or r.votes = 0 then 0
                     else case r.pl + coalesce(g.n, 1) - 1 when 1 then 3 when 2 then 2 when 3 then 1 else 0 end end)
      order by r.ord), '[]'::jsonb))
    from v left join r on true left join g on g.pl = r.pl
   group by v.voided;
$$;

-- Statistik: Teilnahme an einem Online-Spiel abschliessen (beim Beenden, Verlassen, Entfernen).
-- Zählt nur, wenn mindestens eine Runde gespielt wurde, und höchstens einmal pro Spielsitzung.
create or replace function public._finish_member_stats(p_lobby uuid, p_user uuid, p_count_win boolean) returns void
language plpgsql set search_path = '' as $$
declare m public.lobby_members; l public.lobbies; top int;
begin
  select * into m from public.lobby_members where lobby_id = p_lobby and user_id = p_user;
  if not found or m.stats_done or m.rounds_played = 0 then return; end if;
  select * into l from public.lobbies where id = p_lobby;
  update public.profiles set stat_online = stat_online + 1 where id = p_user;
  if p_count_win and l.mode = 'best' and m.score > 0 then
    select max(score) into top from public.lobby_members where lobby_id = p_lobby and state not in ('requesting', 'declined');
    if m.score = top then update public.profiles set stat_ba_wins = stat_ba_wins + 1 where id = p_user; end if;
  end if;
  update public.lobby_members set stats_done = true where lobby_id = p_lobby and user_id = p_user;
end $$;

-- Schaltet ein Mitglied auf "gone".
create or replace function public._drop_member(p_lobby uuid, p_user uuid, p_reason text) returns void
language plpgsql set search_path = '' as $$
begin
  perform public._finish_member_stats(p_lobby, p_user, p_reason = 'left');
  update public.lobby_members set state = 'gone', gone_reason = p_reason
   where lobby_id = p_lobby and user_id = p_user and state in ('active', 'pending');
end $$;

-- Zieht die gemeinsame Karte ohne Wiederholung, bis alle Karten der Lobby gespielt wurden.
create or replace function public._draw_shared(p_lobby uuid) returns integer
language plpgsql set search_path = '' as $$
declare v_pos int; cur int;
begin
  select card_pos into cur from public.lobbies where id = p_lobby;
  select pos into v_pos from public.lobby_cards where lobby_id = p_lobby and not played order by random() limit 1;
  if v_pos is null then
    -- neuer Durchgang, die gerade gezeigte Karte nicht direkt wiederholen
    update public.lobby_cards set played = false where lobby_id = p_lobby and pos is distinct from cur;
    select pos into v_pos from public.lobby_cards where lobby_id = p_lobby and not played order by random() limit 1;
    if v_pos is null then select pos into v_pos from public.lobby_cards where lobby_id = p_lobby order by random() limit 1; end if;
  end if;
  update public.lobby_cards set played = true where lobby_id = p_lobby and pos = v_pos;
  return v_pos;
end $$;

-- Wild Cards: individuelle Karte pro Spieler. Keine Wiederholung pro Spieler, bis er alle Karten
-- gesehen hat; innerhalb einer Runde erhalten Spieler unterschiedliche Karten.
create or replace function public._draw_for(p_lobby uuid, p_round int, p_user uuid) returns integer
language plpgsql set search_path = '' as $$
declare v_pos int;
begin
  select c.pos into v_pos from public.lobby_cards c
   where c.lobby_id = p_lobby
     and not exists (select 1 from public.member_history h where h.lobby_id = p_lobby and h.user_id = p_user and h.pos = c.pos)
     and not exists (select 1 from public.round_cards r where r.lobby_id = p_lobby and r.round = p_round and r.pos = c.pos)
   order by random() limit 1;
  if v_pos is null then
    -- eigener Durchgang beendet → eigene Historie zurücksetzen
    delete from public.member_history where lobby_id = p_lobby and user_id = p_user;
    select c.pos into v_pos from public.lobby_cards c
     where c.lobby_id = p_lobby
       and not exists (select 1 from public.round_cards r where r.lobby_id = p_lobby and r.round = p_round and r.pos = c.pos)
     order by random() limit 1;
  end if;
  if v_pos is null then perform public._err('NOT_ENOUGH_CARDS'); end if;
  insert into public.member_history (lobby_id, user_id, pos) values (p_lobby, p_user, v_pos) on conflict do nothing;
  insert into public.round_cards (lobby_id, round, user_id, pos) values (p_lobby, p_round, p_user, v_pos);
  return v_pos;
end $$;

-- Startet die nächste Runde (Lobby gesperrt).
create or replace function public._start_round(p_lobby uuid) returns void
language plpgsql set search_path = '' as $$
declare l public.lobbies; n int; pool int; mn int; r record; nr int;
begin
  select * into l from public.lobbies where id = p_lobby;
  update public.lobby_members set state = 'active' where lobby_id = p_lobby and state = 'pending';
  select count(*) into n from public.lobby_members where lobby_id = p_lobby and state = 'active';
  select count(*) into pool from public.lobby_cards where lobby_id = p_lobby;
  mn := public._min_players(l.mode);
  if n < mn then
    update public.lobbies set phase = 'blocked',
      blocked = format('Zu wenige Spieler: mindestens %s aktive Spieler nötig. Warte auf weitere Mitspieler oder beende das Spiel.', mn)
     where id = p_lobby;
    return;
  end if;
  if l.mode = 'wild' and pool < n then
    update public.lobbies set phase = 'blocked',
      blocked = format('Zu wenige unterschiedliche Karten: %s Karten für %s Spieler. Der Host muss weitere Decks wählen – beende das Spiel und erstelle eine neue Lobby.', pool, n)
     where id = p_lobby;
    return;
  end if;
  nr := l.round + 1;
  -- Antworten/Stimmen früherer Runden aus dem aktiven Spielablauf entfernen (kein Spielverlauf)
  delete from public.votes where lobby_id = p_lobby;
  delete from public.answers where lobby_id = p_lobby;
  delete from public.round_cards where lobby_id = p_lobby and round < nr;
  delete from public.round_scores where lobby_id = p_lobby and round < nr;
  if l.mode = 'wild' then
    for r in select user_id from public.lobby_members where lobby_id = p_lobby and state = 'active' order by seat loop
      perform public._draw_for(p_lobby, nr, r.user_id);
    end loop;
    update public.lobbies set round = nr, phase = 'question', blocked = null where id = p_lobby;
  else
    update public.lobbies set round = nr, phase = 'question', blocked = null, card_pos = public._draw_shared(p_lobby) where id = p_lobby;
  end if;
end $$;

-- Wertet die Abstimmung aus (genau einmal pro Runde).
create or replace function public._tally(p_lobby uuid) returns void
language plpgsql set search_path = '' as $$
declare l public.lobbies; res jsonb; s jsonb; q text; a public.answers;
begin
  select * into l from public.lobbies where id = p_lobby;
  if l.phase <> 'vote' then return; end if;
  if exists (select 1 from public.round_scores where lobby_id = p_lobby and round = l.round) then return; end if;
  select public._score_round(coalesce(jsonb_agg(jsonb_build_object('id', a2.user_id, 'name', m.name,
      'votes', (select count(*) from public.votes v where v.lobby_id = p_lobby and v.round = l.round and v.answer_id = a2.id))), '[]'::jsonb))
    into res
    from public.answers a2 join public.lobby_members m on m.lobby_id = a2.lobby_id and m.user_id = a2.user_id
   where a2.lobby_id = p_lobby and a2.round = l.round;
  select text into q from public.lobby_cards where lobby_id = p_lobby and pos = l.card_pos;
  for s in select * from jsonb_array_elements(res -> 'scores') loop
    insert into public.round_scores (lobby_id, round, user_id, votes, place, points, ord, voided)
    values (p_lobby, l.round, (s ->> 'id')::uuid, (s ->> 'votes')::int, (s ->> 'place')::int, (s ->> 'points')::int,
            (s ->> 'ord')::int, (res ->> 'voided')::boolean);
    update public.lobby_members set score = score + (s ->> 'points')::int
     where lobby_id = p_lobby and user_id = (s ->> 'id')::uuid;
    update public.profiles set stat_points = stat_points + (s ->> 'points')::int where id = (s ->> 'id')::uuid;
    -- Persönliche beste Antwort: nur gewonnene Runden (Platz 1, auch geteilt), nur bei MEHR Stimmen
    if (s ->> 'place')::int = 1 and (s ->> 'votes')::int > 0 then
      select * into a from public.answers where lobby_id = p_lobby and round = l.round and user_id = (s ->> 'id')::uuid;
      update public.profiles set best_question = q, best_answer = a.text, best_votes = (s ->> 'votes')::int
       where id = (s ->> 'id')::uuid and (best_votes is null or best_votes < (s ->> 'votes')::int);
    end if;
  end loop;
  update public.lobbies set phase = 'rank', rounds_done = rounds_done + 1 where id = p_lobby;
  perform public._count_round(p_lobby, l.round);
end $$;

-- Zählt die abgeschlossene Runde für alle Spieler, die geantwortet haben.
create or replace function public._count_round(p_lobby uuid, p_round int) returns void
language plpgsql set search_path = '' as $$
begin
  update public.lobby_members m set rounds_played = rounds_played + 1
   where m.lobby_id = p_lobby and exists (select 1 from public.answers a where a.lobby_id = p_lobby and a.round = p_round and a.user_id = m.user_id);
  update public.profiles p set stat_rounds = stat_rounds + 1
   where exists (select 1 from public.answers a where a.lobby_id = p_lobby and a.round = p_round and a.user_id = p.id);
end $$;

-- Wartung nach jeder Aktion/jedem Heartbeat (Lobby gesperrt): Zeitüberschreitungen, Host-Wechsel,
-- Phasenübergänge. Gibt true zurück, wenn sich etwas geändert hat.
create or replace function public._maintain(p_lobby uuid) returns boolean
language plpgsql set search_path = '' as $$
declare
  l public.lobbies; changed boolean := false; r record; nh uuid; req int; got int; n int;
begin
  select * into l from public.lobbies where id = p_lobby;
  if l.status = 'closed' then return false; end if;

  -- 1. Zeitüberschreitungen (60 s nach erkanntem Verbindungsabbruch)
  for r in select user_id from public.lobby_members
            where lobby_id = p_lobby and state in ('active', 'pending') and last_seen < now() - public._drop_after() loop
    perform public._drop_member(p_lobby, r.user_id, 'timeout');
    changed := true;
  end loop;
  -- verwaiste Beitrittsanfragen verwerfen
  update public.lobby_members set state = case when is_returning then 'gone' else 'declined' end, req_at = null
   where lobby_id = p_lobby and state = 'requesting' and last_seen < now() - public._drop_after();
  if found then changed := true; end if;

  -- 2. Leere Lobby schliessen
  select count(*) into n from public.lobby_members where lobby_id = p_lobby and state in ('active', 'pending');
  if n = 0 then
    update public.lobbies set status = 'closed', closed_reason = 'empty' where id = p_lobby;
    return true;
  end if;

  -- 3. Host neu bestimmen, falls der Host nicht mehr aktiv ist
  if not exists (select 1 from public.lobby_members where lobby_id = p_lobby and user_id = l.host_id and state in ('active', 'pending')) then
    select user_id into nh from public.lobby_members
     where lobby_id = p_lobby and state in ('active', 'pending')
     order by (state = 'active') desc, (last_seen > now() - public._dc_after()) desc, seat
     limit 1;
    update public.lobbies set host_id = nh where id = p_lobby;
    changed := true;
  end if;

  -- 4. Phasenübergänge
  select * into l from public.lobbies where id = p_lobby;
  if l.status = 'playing' and l.phase = 'question' then
    select count(*) into req from public.lobby_members where lobby_id = p_lobby and state = 'active';
    select count(*) into got from public.lobby_members m where m.lobby_id = p_lobby and m.state = 'active'
      and exists (select 1 from public.answers a where a.lobby_id = p_lobby and a.round = l.round and a.user_id = m.user_id);
    if got = req and exists (select 1 from public.answers where lobby_id = p_lobby and round = l.round) then
      if l.mode = 'best' then
        update public.lobbies set phase = 'vote' where id = p_lobby;
        l.phase := 'vote';
      else
        update public.lobbies set phase = 'overview', rounds_done = rounds_done + 1 where id = p_lobby;
        perform public._count_round(p_lobby, l.round);
      end if;
      changed := true;
    end if;
  end if;
  if l.status = 'playing' and l.phase = 'vote' then
    -- abstimmen muss, wer aktiv ist und für mindestens eine fremde Antwort stimmen kann
    select count(*) into req from public.lobby_members m where m.lobby_id = p_lobby and m.state = 'active'
      and exists (select 1 from public.answers a where a.lobby_id = p_lobby and a.round = l.round and a.user_id <> m.user_id);
    select count(*) into got from public.lobby_members m where m.lobby_id = p_lobby and m.state = 'active'
      and exists (select 1 from public.answers a where a.lobby_id = p_lobby and a.round = l.round and a.user_id <> m.user_id)
      and exists (select 1 from public.votes v where v.lobby_id = p_lobby and v.round = l.round and v.voter_id = m.user_id);
    if got = req then
      perform public._tally(p_lobby);
      changed := true;
    end if;
  end if;
  return changed;
end $$;

-- Persönliche Sicht auf die Lobby.
create or replace function public._state(p_lobby uuid, p_user uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  l public.lobbies; me public.lobby_members; card jsonb; answers jsonb := '[]'::jsonb; results jsonb := null;
  progress jsonb := null; reqs jsonb := '[]'::jsonb; my_answer text; my_vote uuid; voided boolean; req int; got int;
  is_host boolean;
begin
  select * into l from public.lobbies where id = p_lobby;
  select * into me from public.lobby_members where lobby_id = p_lobby and user_id = p_user;
  is_host := l.host_id = p_user;

  if l.mode = 'wild' then
    select jsonb_build_object('deck', c.deck_name, 'color', c.color, 'text', c.text) into card
      from public.round_cards rc join public.lobby_cards c on c.lobby_id = rc.lobby_id and c.pos = rc.pos
     where rc.lobby_id = p_lobby and rc.round = l.round and rc.user_id = p_user;
  elsif l.card_pos is not null then
    select jsonb_build_object('deck', c.deck_name, 'color', c.color, 'text', c.text) into card
      from public.lobby_cards c where c.lobby_id = p_lobby and c.pos = l.card_pos;
  end if;

  select text into my_answer from public.answers where lobby_id = p_lobby and round = l.round and user_id = p_user;
  select answer_id into my_vote from public.votes where lobby_id = p_lobby and round = l.round and voter_id = p_user;

  if l.phase = 'question' then
    select count(*) into req from public.lobby_members where lobby_id = p_lobby and state = 'active';
    select count(*) into got from public.lobby_members m where m.lobby_id = p_lobby and m.state = 'active'
      and exists (select 1 from public.answers a where a.lobby_id = p_lobby and a.round = l.round and a.user_id = m.user_id);
    progress := jsonb_build_object('done', got, 'total', req);
  elsif l.phase = 'vote' then
    select count(*) into req from public.lobby_members m where m.lobby_id = p_lobby and m.state = 'active'
      and exists (select 1 from public.answers a where a.lobby_id = p_lobby and a.round = l.round and a.user_id <> m.user_id);
    select count(*) into got from public.lobby_members m where m.lobby_id = p_lobby and m.state = 'active'
      and exists (select 1 from public.answers a where a.lobby_id = p_lobby and a.round = l.round and a.user_id <> m.user_id)
      and exists (select 1 from public.votes v where v.lobby_id = p_lobby and v.round = l.round and v.voter_id = m.user_id);
    progress := jsonb_build_object('done', got, 'total', req);
    -- anonym: keine Autoren, nur "mine"
    select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'text', a.text, 'mine', a.user_id = p_user) order by a.sort_key), '[]'::jsonb)
      into answers from public.answers a where a.lobby_id = p_lobby and a.round = l.round;
  elsif l.phase = 'overview' then
    select coalesce(jsonb_agg(jsonb_build_object('userId', a.user_id, 'name', m.name, 'avatar', m.avatar, 'text', a.text,
        'present', m.state in ('active', 'pending'),
        'question', (select c.text from public.lobby_cards c where c.lobby_id = p_lobby and c.pos = a.pos)) order by a.created_at), '[]'::jsonb)
      into answers from public.answers a join public.lobby_members m on m.lobby_id = a.lobby_id and m.user_id = a.user_id
     where a.lobby_id = p_lobby and a.round = l.round;
  elsif l.phase = 'rank' then
    select coalesce(jsonb_agg(jsonb_build_object('userId', s.user_id, 'name', m.name, 'avatar', m.avatar, 'votes', s.votes,
        'place', s.place, 'points', s.points, 'present', m.state in ('active', 'pending'),
        'answer', (select a.text from public.answers a where a.lobby_id = p_lobby and a.round = l.round and a.user_id = s.user_id)) order by s.ord), '[]'::jsonb),
        bool_or(s.voided)
      into results, voided
      from public.round_scores s join public.lobby_members m on m.lobby_id = s.lobby_id and m.user_id = s.user_id
     where s.lobby_id = p_lobby and s.round = l.round;
  end if;

  if is_host then
    select coalesce(jsonb_agg(jsonb_build_object('userId', user_id, 'name', name, 'avatar', avatar, 'returning', is_returning, 'score', score) order by req_at), '[]'::jsonb)
      into reqs from public.lobby_members where lobby_id = p_lobby and state = 'requesting';
  end if;

  return jsonb_build_object(
    'lobby', jsonb_build_object('id', l.id, 'code', l.code, 'name', l.name, 'mode', l.mode, 'status', l.status, 'phase', l.phase,
      'round', l.round, 'roundsDone', l.rounds_done, 'hostId', l.host_id, 'version', l.version, 'blocked', l.blocked,
      'closedReason', l.closed_reason, 'minPlayers', public._min_players(l.mode), 'maxPlayers', public._max_players(),
      'deckSize', (select count(*) from public.lobby_cards where lobby_id = p_lobby)),
    'me', jsonb_build_object('id', p_user, 'state', me.state, 'goneReason', me.gone_reason, 'isHost', is_host,
      'answer', my_answer, 'vote', my_vote, 'score', me.score),
    'players', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.user_id, 'name', m.name, 'avatar', m.avatar, 'seat', m.seat, 'score', m.score, 'state', m.state,
        'isHost', m.user_id = l.host_id,
        'conn', case when m.last_seen > now() - public._dc_after() then 'on' else 'dc' end,
        'dcLeft', greatest(0, ceil(extract(epoch from (m.last_seen + public._drop_after() - now()))))::int,
        'answered', exists (select 1 from public.answers a where a.lobby_id = p_lobby and a.round = l.round and a.user_id = m.user_id),
        'voted', exists (select 1 from public.votes v where v.lobby_id = p_lobby and v.round = l.round and v.voter_id = m.user_id))
        order by m.seat)
      from public.lobby_members m where m.lobby_id = p_lobby and m.state in ('active', 'pending')), '[]'::jsonb),
    'scores', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', m.name, 'avatar', m.avatar, 'pts', m.score,
        'present', m.state in ('active', 'pending')) order by m.seat)
      from public.lobby_members m where m.lobby_id = p_lobby
        and (m.state in ('active', 'pending')
             or (m.state = 'gone' and (m.rounds_played > 0 or m.score > 0))
             or (m.state = 'requesting' and m.is_returning))), '[]'::jsonb),
    'card', card,
    'answers', answers,
    'results', results,
    'voided', coalesce(voided, false),
    'progress', progress,
    'requests', reqs,
    'serverTime', now());
end $$;

-- Mitglied der Lobby (für Aktionen), Lobby wird gesperrt.
create or replace function public._enter(p_lobby uuid) returns public.lobby_members
language plpgsql set search_path = '' as $$
declare u uuid := public._uid(); l public.lobbies; m public.lobby_members;
begin
  l := public._lock_lobby(p_lobby);
  select * into m from public.lobby_members where lobby_id = p_lobby and user_id = u;
  if not found then perform public._err('NOT_IN_LOBBY'); end if;
  if m.state in ('active', 'pending', 'requesting') then
    update public.lobby_members set last_seen = now() where lobby_id = p_lobby and user_id = u returning * into m;
  end if;
  return m;
end $$;

create or replace function public._require_host(p_lobby uuid) returns public.lobbies
language plpgsql set search_path = '' as $$
declare m public.lobby_members := public._enter(p_lobby); l public.lobbies;
begin
  select * into l from public.lobbies where id = p_lobby;
  if l.status = 'closed' then perform public._err('LOBBY_CLOSED'); end if;
  if l.host_id <> m.user_id or m.state not in ('active', 'pending') then perform public._err('NOT_HOST'); end if;
  return l;
end $$;

-- Verlässt alle anderen Lobbys (ein Benutzer spielt immer nur in einer Lobby).
create or replace function public._leave_others(p_keep uuid) returns void
language plpgsql set search_path = '' as $$
declare u uuid := public._uid(); r record;
begin
  for r in select m.lobby_id, m.state from public.lobby_members m join public.lobbies l on l.id = m.lobby_id
            where m.user_id = u and m.lobby_id is distinct from p_keep and m.state in ('active', 'pending', 'requesting') and l.status <> 'closed' loop
    perform public._lock_lobby(r.lobby_id);
    if r.state = 'requesting' then
      update public.lobby_members set state = case when is_returning then 'gone' else 'declined' end, req_at = null
       where lobby_id = r.lobby_id and user_id = u;
    else
      perform public._drop_member(r.lobby_id, u, 'left');
    end if;
    perform public._maintain(r.lobby_id);
    perform public._touch(r.lobby_id);
  end loop;
end $$;

-- Räumt alte Lobbys auf (auch per pg_cron, falls verfügbar).
create or replace function public.cleanup_lobbies() returns void
language sql security definer set search_path = '' as $$
  delete from public.lobbies
   where (status = 'closed' and updated_at < now() - interval '1 hour')
      or updated_at < now() - interval '12 hours';
$$;

-- -----------------------------------------------------------------------------
-- Lobby-RPCs
-- -----------------------------------------------------------------------------
create or replace function public.create_lobby(p_name text, p_host_name text, p_mode text, p_decks text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public._me(); n text := public._clean(p_name); hn text := public._clean(p_host_name);
  c text; lid uuid; lib text; cnt int;
begin
  if n = '' then perform public._err('LOBBY_NAME_EMPTY'); end if;
  if char_length(n) > 30 then perform public._err('INVALID_INPUT'); end if;
  if hn = '' then perform public._err('PLAYER_NAME_EMPTY'); end if;
  if char_length(hn) > 20 then perform public._err('INVALID_NAME'); end if;
  if p_mode not in ('one', 'wild', 'best') then perform public._err('INVALID_MODE'); end if;
  if p_decks is null or cardinality(p_decks) = 0 then perform public._err('NO_DECKS'); end if;
  if cardinality(p_decks) > 300 then perform public._err('INVALID_INPUT'); end if;
  perform public._rate('create_lobby', 30, interval '1 hour');
  if random() < 0.1 then perform public.cleanup_lobbies(); end if;
  perform public._leave_others(null);
  loop
    c := public._random_code(6);
    exit when not exists (select 1 from public.lobbies where code = c);
  end loop;
  insert into public.lobbies (code, name, mode, host_id) values (c, n, p_mode, p.id) returning id into lid;
  cnt := 0;
  foreach lib in array p_decks loop
    insert into public.lobby_cards (lobby_id, pos, card_id, deck_name, color, text)
    select lid, cnt + row_number() over (), x.card_id, x.deck_name, x.color, x.text
      from public._lib_cards(p.id, lib) x where btrim(x.text) <> '';
    select count(*) into cnt from public.lobby_cards where lobby_id = lid;
  end loop;
  if cnt = 0 then perform public._err('NO_CARDS'); end if;
  insert into public.lobby_members (lobby_id, user_id, name, avatar, seat, state)
  values (lid, p.id, hn, p.avatar, 1, 'active');
  insert into public.lobby_signals (lobby_id) values (lid);
  return public._state(lid, p.id);
end $$;

-- Prüft einen Raumcode, ohne beizutreten.
create or replace function public.check_lobby(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c text := public._norm_code(p_code); l public.lobbies;
begin
  perform public._me();
  if c !~ '^[A-Z0-9]{6}$' then perform public._err('INVALID_CODE'); end if;
  perform public._rate('check_lobby', 60, interval '10 minutes');
  select * into l from public.lobbies where code = c and status <> 'closed';
  if not found then return public._soft_err('LOBBY_NOT_FOUND'); end if;
  return jsonb_build_object('name', l.name, 'mode', l.mode, 'status', l.status,
    'players', (select count(*) from public.lobby_members where lobby_id = l.id and state in ('active', 'pending')));
end $$;

create or replace function public.join_lobby(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles := public._me(); c text := public._norm_code(p_code); n text := public._clean(p_name);
  l public.lobbies; m public.lobby_members; cnt int; seat int; is_ret boolean;
begin
  if c !~ '^[A-Z0-9]{6}$' then perform public._err('INVALID_CODE'); end if;
  if n = '' then perform public._err('PLAYER_NAME_EMPTY'); end if;
  if char_length(n) > 20 then perform public._err('INVALID_NAME'); end if;
  perform public._rate('join_lobby', 40, interval '10 minutes');
  select id into l.id from public.lobbies where code = c;
  if l.id is null then return public._soft_err('LOBBY_NOT_FOUND'); end if;
  l := public._lock_lobby(l.id);
  if l.status = 'closed' then return public._soft_err('LOBBY_NOT_FOUND'); end if;
  if l.phase in ('final', 'ended') then perform public._err('GAME_OVER'); end if;
  perform public._maintain(l.id);
  select * into l from public.lobbies where id = l.id;
  if l.status = 'closed' then return public._soft_err('LOBBY_NOT_FOUND'); end if;

  select * into m from public.lobby_members where lobby_id = l.id and user_id = p.id;
  if found and m.state in ('active', 'pending', 'requesting') then
    update public.lobby_members set last_seen = now() where lobby_id = l.id and user_id = p.id;
    perform public._leave_others(l.id);
    return public._state(l.id, p.id);
  end if;
  perform public._leave_others(l.id);
  if exists (select 1 from public.lobby_members where lobby_id = l.id and user_id <> p.id
             and state in ('active', 'pending', 'requesting') and lower(name) = lower(n)) then
    perform public._err('NAME_TAKEN');
  end if;
  select count(*) into cnt from public.lobby_members where lobby_id = l.id and state in ('active', 'pending');
  if cnt >= public._max_players() then perform public._err('LOBBY_FULL'); end if;
  is_ret := m.user_id is not null and (m.rounds_played > 0 or m.score > 0);
  select coalesce(max(lm.seat), 0) + 1 into seat from public.lobby_members lm where lm.lobby_id = l.id;

  if l.status = 'waiting' then
    insert into public.lobby_members (lobby_id, user_id, name, avatar, seat, state)
    values (l.id, p.id, n, p.avatar, seat, 'active')
    on conflict (lobby_id, user_id) do update set name = excluded.name, avatar = excluded.avatar, state = 'active',
      gone_reason = null, last_seen = now(), req_at = null;
  else
    -- laufendes Spiel → Beitrittsanfrage an den Host
    insert into public.lobby_members (lobby_id, user_id, name, avatar, seat, state, req_at, is_returning)
    values (l.id, p.id, n, p.avatar, seat, 'requesting', now(), false)
    on conflict (lobby_id, user_id) do update set name = excluded.name, avatar = excluded.avatar, state = 'requesting',
      gone_reason = null, last_seen = now(), req_at = now(), is_returning = is_ret;
  end if;
  perform public._touch(l.id);
  return public._state(l.id, p.id);
end $$;

create or replace function public.get_lobby_state(p_lobby uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.lobby_members := public._enter(p_lobby);
begin
  if m.state = 'gone' and m.gone_reason = 'left' then perform public._err('NOT_IN_LOBBY'); end if;
  if public._maintain(p_lobby) then perform public._touch(p_lobby); end if;
  return public._state(p_lobby, m.user_id);
end $$;

-- Lebenszeichen (alle 4 s) – liefert gleichzeitig den aktuellen Zustand (Fallback zu Realtime).
create or replace function public.lobby_heartbeat(p_lobby uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return public.get_lobby_state(p_lobby);
end $$;

-- Aktuelle Lobby des Benutzers (zum Wiederaufnehmen nach einem Neustart der App).
create or replace function public.my_lobby() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid(); lid uuid;
begin
  select m.lobby_id into lid from public.lobby_members m join public.lobbies l on l.id = m.lobby_id
   where m.user_id = u and l.status <> 'closed'
     and (m.state in ('active', 'pending', 'requesting') or (m.state = 'gone' and m.gone_reason in ('timeout', 'kicked')))
   order by l.updated_at desc limit 1;
  return case when lid is null then null else jsonb_build_object('lobbyId', lid) end;
end $$;

create or replace function public.leave_lobby(p_lobby uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid(); m public.lobby_members;
begin
  perform public._lock_lobby(p_lobby);
  select * into m from public.lobby_members where lobby_id = p_lobby and user_id = u;
  if not found then return; end if;
  if m.state = 'requesting' then
    update public.lobby_members set state = case when is_returning then 'gone' else 'declined' end, req_at = null
     where lobby_id = p_lobby and user_id = u;
  elsif m.state in ('active', 'pending') then
    perform public._drop_member(p_lobby, u, 'left');
  else
    update public.lobby_members set gone_reason = 'left' where lobby_id = p_lobby and user_id = u and state = 'gone';
  end if;
  perform public._maintain(p_lobby);
  perform public._touch(p_lobby);
end $$;

create or replace function public.start_game(p_lobby uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.lobbies := public._require_host(p_lobby); n int;
begin
  if l.status <> 'waiting' then perform public._err('ALREADY_STARTED'); end if;
  select count(*) into n from public.lobby_members where lobby_id = p_lobby and state = 'active';
  if n < public._min_players(l.mode) then perform public._err('NOT_ENOUGH_PLAYERS'); end if;
  update public.lobbies set status = 'playing' where id = p_lobby;
  perform public._start_round(p_lobby);
  perform public._touch(p_lobby);
  return public._state(p_lobby, l.host_id);
end $$;

create or replace function public.next_round(p_lobby uuid, p_round int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.lobbies := public._require_host(p_lobby);
begin
  if l.status <> 'playing' then perform public._err('NOT_PLAYING'); end if;
  -- Doppeltipp-Schutz: nur die Runde weiterschalten, die der Host gesehen hat
  if p_round is not null and p_round <> l.round then return public._state(p_lobby, l.host_id); end if;
  if l.phase not in ('overview', 'rank', 'blocked') then perform public._err('WRONG_PHASE'); end if;
  perform public._start_round(p_lobby);
  perform public._touch(p_lobby);
  return public._state(p_lobby, l.host_id);
end $$;

create or replace function public.submit_answer(p_lobby uuid, p_text text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.lobby_members := public._enter(p_lobby); l public.lobbies; t text := btrim(coalesce(p_text, '')); cp int;
begin
  select * into l from public.lobbies where id = p_lobby;
  if l.status <> 'playing' or l.phase <> 'question' then perform public._err('WRONG_PHASE'); end if;
  if m.state <> 'active' then perform public._err('NOT_ACTIVE'); end if;
  if t = '' then perform public._err('ANSWER_EMPTY'); end if;
  if char_length(t) > 200 then perform public._err('ANSWER_TOO_LONG'); end if;
  if exists (select 1 from public.answers where lobby_id = p_lobby and round = l.round and user_id = m.user_id) then
    perform public._err('ALREADY_ANSWERED');
  end if;
  if l.mode = 'wild' then
    select pos into cp from public.round_cards where lobby_id = p_lobby and round = l.round and user_id = m.user_id;
  else
    cp := l.card_pos;
  end if;
  insert into public.answers (lobby_id, round, user_id, text, pos) values (p_lobby, l.round, m.user_id, t, cp);
  perform public._maintain(p_lobby);
  perform public._touch(p_lobby);
  return public._state(p_lobby, m.user_id);
end $$;

create or replace function public.submit_vote(p_lobby uuid, p_answer uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.lobby_members := public._enter(p_lobby); l public.lobbies; a public.answers;
begin
  select * into l from public.lobbies where id = p_lobby;
  if l.status <> 'playing' or l.phase <> 'vote' then perform public._err('WRONG_PHASE'); end if;
  if m.state <> 'active' then perform public._err('NOT_ACTIVE'); end if;
  select * into a from public.answers where id = p_answer and lobby_id = p_lobby and round = l.round;
  if not found then perform public._err('ANSWER_NOT_FOUND'); end if;
  if a.user_id = m.user_id then perform public._err('OWN_ANSWER'); end if;
  insert into public.votes (lobby_id, round, voter_id, answer_id) values (p_lobby, l.round, m.user_id, a.id);
  perform public._maintain(p_lobby);
  perform public._touch(p_lobby);
  return public._state(p_lobby, m.user_id);
exception when unique_violation then
  perform public._err('ALREADY_VOTED');
  return null;
end $$;

create or replace function public.respond_join(p_lobby uuid, p_user uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.lobbies := public._require_host(p_lobby); t public.lobby_members; cnt int;
begin
  select * into t from public.lobby_members where lobby_id = p_lobby and user_id = p_user for update;
  if not found or t.state <> 'requesting' then perform public._err('REQUEST_NOT_FOUND'); end if;
  if p_accept then
    select count(*) into cnt from public.lobby_members where lobby_id = p_lobby and state in ('active', 'pending');
    if cnt >= public._max_players() then perform public._err('LOBBY_FULL'); end if;
    update public.lobby_members set state = case when l.status = 'waiting' then 'active' else 'pending' end,
      req_at = null, gone_reason = null, last_seen = now()
     where lobby_id = p_lobby and user_id = p_user;
  else
    update public.lobby_members set state = 'declined', req_at = null where lobby_id = p_lobby and user_id = p_user;
  end if;
  perform public._touch(p_lobby);
  return public._state(p_lobby, l.host_id);
end $$;

create or replace function public.kick_player(p_lobby uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.lobbies := public._require_host(p_lobby);
begin
  if p_user = l.host_id then perform public._err('INVALID_INPUT'); end if;
  if not exists (select 1 from public.lobby_members where lobby_id = p_lobby and user_id = p_user and state in ('active', 'pending')) then
    perform public._err('PLAYER_NOT_FOUND');
  end if;
  perform public._drop_member(p_lobby, p_user, 'kicked');
  perform public._maintain(p_lobby);
  perform public._touch(p_lobby);
  return public._state(p_lobby, l.host_id);
end $$;

create or replace function public.transfer_host(p_lobby uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.lobbies := public._require_host(p_lobby);
begin
  if not exists (select 1 from public.lobby_members where lobby_id = p_lobby and user_id = p_user and state = 'active') then
    perform public._err('PLAYER_NOT_FOUND');
  end if;
  update public.lobbies set host_id = p_user where id = p_lobby;
  perform public._touch(p_lobby);
  return public._state(p_lobby, l.host_id);
end $$;

-- Host beendet das Spiel für alle: Best Answer → Spielrangliste, sonst "Spiel beendet".
create or replace function public.end_game(p_lobby uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.lobbies := public._require_host(p_lobby); r record;
begin
  if l.status <> 'playing' or l.phase in ('final', 'ended') then perform public._err('NOT_PLAYING'); end if;
  update public.lobbies set phase = case when l.mode = 'best' and l.rounds_done > 0 then 'final' else 'ended' end where id = p_lobby;
  for r in select user_id from public.lobby_members where lobby_id = p_lobby and state in ('active', 'pending') loop
    perform public._finish_member_stats(p_lobby, r.user_id, true);
  end loop;
  update public.lobby_members set state = case when is_returning then 'gone' else 'declined' end, req_at = null
   where lobby_id = p_lobby and state = 'requesting';
  perform public._touch(p_lobby);
  return public._state(p_lobby, l.host_id);
end $$;

create or replace function public.dissolve_lobby(p_lobby uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.lobbies := public._require_host(p_lobby); r record;
begin
  for r in select user_id from public.lobby_members where lobby_id = p_lobby and state in ('active', 'pending') loop
    perform public._finish_member_stats(p_lobby, r.user_id, false);
  end loop;
  update public.lobbies set status = 'closed', closed_reason = 'dissolved' where id = p_lobby;
  perform public._touch(p_lobby);
end $$;

-- Lädt einen Freund ein (nur Host). Der Freund erhält eine In-App-Benachrichtigung.
create or replace function public.invite_friend(p_lobby uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.lobbies := public._require_host(p_lobby); me public.profiles := public._me();
begin
  if not exists (select 1 from public.friendships where user_a = least(me.id, p_user) and user_b = greatest(me.id, p_user) and status = 'accepted') then
    perform public._err('NOT_FRIENDS');
  end if;
  perform public._rate('invite', 60, interval '1 hour');
  perform public._notify(p_user, 'inv',
    format('%s lädt dich zur Lobby «%s» ein (%s).', me.name, l.name,
      case l.mode when 'one' then 'One Card Online' when 'wild' then 'Wild Cards Online' else 'Best Answer Online' end),
    jsonb_build_object('inv', l.id, 'code', l.code, 'host', me.name), 'inv:' || l.id);
end $$;

-- Antwort auf eine Einladung. Bei Annahme wird der Raumcode zurückgegeben (Beitritt über join_lobby).
create or replace function public.respond_invite(p_notification uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid(); n public.notifications;
begin
  select * into n from public.notifications where id = p_notification and user_id = u and cat = 'inv' for update;
  if not found then perform public._err('INVITE_NOT_FOUND'); end if;
  update public.notifications set read = true, done = case when p_accept then 'angenommen' else 'abgelehnt' end where id = n.id;
  return jsonb_build_object('code', case when p_accept then n.data ->> 'code' end);
end $$;

-- Lokale Runden (One Card/Wild Cards/Best Answer auf einem Gerät) für die Statistik.
-- Vertrauensbasiert, da lokale Spiele offline ohne Server laufen; begrenzt gegen Missbrauch.
create or replace function public.record_local_rounds(p_count int) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid();
begin
  if p_count is null or p_count < 1 then return; end if;
  perform public._rate('local_rounds', 120, interval '1 hour');
  update public.profiles set stat_rounds = stat_rounds + least(p_count, 200) where id = u;
end $$;

-- Automatische Bereinigung per pg_cron (falls die Erweiterung aktiviert ist).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('pass-around-cleanup', '*/15 * * * *', 'select public.cleanup_lobbies()');
  end if;
exception when others then null;
end $$;
