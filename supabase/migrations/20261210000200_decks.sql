-- =============================================================================
-- Karten- und Deck-System: Standarddecks, eigene Decks, Zusatzdecks (Deck-Codes,
-- Live-Synchronisation oder feste Kopie), SDecks (geheim, Einmal-Codes, widerrufbar),
-- persönliche Deck-/Kartenaktivierungen.
--
-- Bibliotheks-IDs ("lib id"), unter denen Aktivierungen gespeichert werden:
--   Standarddeck → decks.id (std1 …), eigenes Deck → decks.id, installiertes Deck → deck_installs.id
-- =============================================================================

create or replace function public._new_id(prefix text) returns text
language sql volatile set search_path = '' as $$
  select prefix || replace(gen_random_uuid()::text, '-', '');
$$;

create table if not exists public.decks (
  id          text primary key default public._new_id('d'),
  owner_id    uuid references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('std', 'own', 'sdeck')),
  name        text not null check (char_length(name) between 1 and 40),
  color       text not null default '#9fe870',
  share_code  text unique,
  version     integer not null default 1,
  -- SDecks: wird beim Entziehen des Zugriffs erhöht; Installationen mit älterer Epoche sind ungültig.
  epoch       integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((kind = 'std') = (owner_id is null))
);
create index if not exists decks_owner on public.decks (owner_id);

create table if not exists public.deck_cards (
  id         text primary key default public._new_id('c'),
  deck_id    text not null references public.decks (id) on delete cascade,
  text       text not null check (char_length(text) between 1 and 160),
  pos        double precision not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists deck_cards_deck on public.deck_cards (deck_id, pos);

create table if not exists public.deck_installs (
  id           text primary key default public._new_id('i'),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  deck_id      text references public.decks (id) on delete set null,
  kind         text not null check (kind in ('extra', 'sdeck')),
  live         boolean not null default true,
  -- Feste Kopie bzw. letzter Stand, falls das Original gelöscht wurde: {name, creator, cards:[{id,text}]}
  snapshot     jsonb,
  epoch        integer not null default 0,
  installed_at timestamptz not null default now(),
  check (kind = 'extra' or live)
);
create unique index if not exists deck_installs_unique on public.deck_installs (user_id, deck_id);

create table if not exists public.deck_prefs (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  lib_id     text not null,
  enabled    boolean not null default true,
  off        text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (user_id, lib_id)
);

create table if not exists public.sdeck_codes (
  code       text primary key,
  deck_id    text not null references public.decks (id) on delete cascade,
  used_by    uuid,
  used_at    timestamptz,
  revoked    boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists sdeck_codes_deck on public.sdeck_codes (deck_id);

alter table public.decks enable row level security;
alter table public.deck_cards enable row level security;
alter table public.deck_installs enable row level security;
alter table public.deck_prefs enable row level security;
alter table public.sdeck_codes enable row level security;
revoke all on public.decks, public.deck_cards, public.deck_installs, public.deck_prefs, public.sdeck_codes
  from anon, authenticated;

create or replace function public._hue(i int) returns text
language sql immutable set search_path = '' as $$
  select (array['#9fe870','#b7a6ff','#ffb86b','#ff8fa3','#7fd8ff','#ffd866','#c3f5a0','#f7a8ff','#8ef0d0','#ffcf9e','#a8c8ff','#e2f56b'])[(i % 12) + 1];
$$;

create or replace function public._cards_json(p_deck text) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'text', c.text) order by c.pos, c.created_at), '[]'::jsonb)
  from public.deck_cards c where c.deck_id = p_deck;
$$;

-- Eigenes Deck des aktuellen Benutzers (gesperrt für Änderungen).
create or replace function public._own_deck(p_deck text) returns public.decks
language plpgsql set search_path = '' as $$
declare d public.decks;
begin
  select * into d from public.decks where id = p_deck and owner_id = public._uid() for update;
  if not found then perform public._err('DECK_NOT_FOUND'); end if;
  return d;
end $$;

-- Nach einer Änderung an einem Deck: Version erhöhen, Live-Installationen benachrichtigen.
create or replace function public._deck_changed(p_deck text, p_what text) returns void
language plpgsql set search_path = '' as $$
declare d public.decks; r record;
begin
  update public.decks set version = version + 1, updated_at = now() where id = p_deck returning * into d;
  if d.owner_id is not null then perform public._bump_user(d.owner_id); end if;
  if p_what is null then return; end if;
  for r in select user_id from public.deck_installs where deck_id = p_deck and live and (kind = 'extra' or epoch = d.epoch) loop
    perform public._notify(r.user_id, 'sync',
      format('«%s» wurde vom Ersteller aktualisiert (%s).', d.name, p_what),
      jsonb_build_object('deck', p_deck), 'sync:' || p_deck);
  end loop;
end $$;

-- Aktuelle Karten eines Bibliothekseintrags für einen Benutzer (Grundlage für Lobby-Kartenpools).
-- Liefert nur Inhalte, auf die der Benutzer Zugriff hat. Deaktivierte Einzelkarten des Benutzers
-- werden entfernt; leere Karten nie.
create or replace function public._lib_cards(p_user uuid, p_lib text)
returns table (card_id text, deck_name text, color text, text text)
language plpgsql stable set search_path = '' as $$
declare d public.decks; i public.deck_installs; offs text[];
begin
  select coalesce(off, '{}') into offs from public.deck_prefs where user_id = p_user and lib_id = p_lib;
  offs := coalesce(offs, '{}');
  select * into d from public.decks where id = p_lib and (kind = 'std' or owner_id = p_user);
  if found then
    return query select c.id, d.name, d.color, c.text from public.deck_cards c
      where c.deck_id = d.id and not (c.id = any (offs)) order by c.pos;
    return;
  end if;
  select * into i from public.deck_installs where id = p_lib and user_id = p_user;
  if not found then return; end if;
  if i.kind = 'sdeck' then
    select * into d from public.decks where id = i.deck_id;
    if not found or d.epoch <> i.epoch then return; end if;
    return query select c.id, d.name, '#1a1622'::text, c.text from public.deck_cards c
      where c.deck_id = d.id and not (c.id = any (offs)) order by c.pos;
  elsif i.live and i.deck_id is not null then
    select * into d from public.decks where id = i.deck_id;
    return query select c.id, d.name, '#ffd866'::text, c.text from public.deck_cards c
      where c.deck_id = d.id and not (c.id = any (offs)) order by c.pos;
  else
    return query select x ->> 'id', i.snapshot ->> 'name', '#ffd866'::text, x ->> 'text'
      from jsonb_array_elements(coalesce(i.snapshot -> 'cards', '[]'::jsonb)) x
      where not ((x ->> 'id') = any (offs));
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- Bibliothek lesen
-- -----------------------------------------------------------------------------
create or replace function public.get_library() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := public._me();
begin
  return jsonb_build_object(
    'own', coalesce((select jsonb_agg(jsonb_build_object(
        'id', d.id, 'name', d.name, 'sdeck', d.kind = 'sdeck', 'color', d.color, 'code', d.share_code,
        'version', d.version, 'cards', public._cards_json(d.id)) order by d.created_at)
      from public.decks d where d.owner_id = p.id), '[]'::jsonb),
    'installs', coalesce((select jsonb_agg(x order by x ->> 'installedAt') from (
      select jsonb_build_object(
        'id', i.id, 'kind', i.kind, 'deckId', i.deck_id,
        'live', i.live and d.id is not null,
        'orphaned', d.id is null,
        'name', coalesce(d.name, i.snapshot ->> 'name'),
        'creator', coalesce(o.name, i.snapshot ->> 'creator', 'Unbekannt'),
        'color', case when i.kind = 'sdeck' then '#1a1622' else '#ffd866' end,
        'cards', case when i.live and d.id is not null then public._cards_json(d.id)
                      else coalesce(i.snapshot -> 'cards', '[]'::jsonb) end,
        'installedAt', i.installed_at) x
      from public.deck_installs i
      left join public.decks d on d.id = i.deck_id
      left join public.profiles o on o.id = d.owner_id
      where i.user_id = p.id and (i.kind = 'extra' or (d.id is not null and d.epoch = i.epoch))) s), '[]'::jsonb),
    'prefs', coalesce((select jsonb_object_agg(lib_id, jsonb_build_object('on', enabled, 'off', to_jsonb(off), 'at', updated_at))
      from public.deck_prefs where user_id = p.id), '{}'::jsonb),
    'isCreator', p.is_creator,
    -- SDeck-Inhalte dürfen offline höchstens bis zu diesem Zeitpunkt verwendet werden.
    'sdeckLeaseUntil', now() + interval '24 hours',
    'serverTime', now());
end $$;

-- Speichert Aktivierungen (Bulk). p_prefs: {libId: {on: bool, off: [cardId], at: timestamp}}.
-- Last-write-wins anhand des Client-Zeitstempels, damit Offline-Änderungen sauber nachgezogen werden.
create or replace function public.save_prefs(p_prefs jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid(); k text; v jsonb; ts timestamptz;
begin
  if jsonb_typeof(p_prefs) <> 'object' then perform public._err('INVALID_INPUT'); end if;
  if (select count(*) from jsonb_object_keys(p_prefs)) > 300 then perform public._err('INVALID_INPUT'); end if;
  for k, v in select * from jsonb_each(p_prefs) loop
    if char_length(k) > 64 or jsonb_typeof(v -> 'off') is distinct from 'array' or jsonb_array_length(v -> 'off') > 1000 then
      perform public._err('INVALID_INPUT');
    end if;
    ts := least(coalesce((v ->> 'at')::timestamptz, now()), now());
    insert into public.deck_prefs (user_id, lib_id, enabled, off, updated_at)
    values (u, k, coalesce((v ->> 'on')::boolean, true),
            array(select jsonb_array_elements_text(v -> 'off')), ts)
    on conflict (user_id, lib_id) do update
      set enabled = excluded.enabled, off = excluded.off, updated_at = excluded.updated_at
      where public.deck_prefs.updated_at <= excluded.updated_at;
  end loop;
  return coalesce((select jsonb_object_agg(lib_id, jsonb_build_object('on', enabled, 'off', to_jsonb(off), 'at', updated_at))
    from public.deck_prefs where user_id = u), '{}'::jsonb);
end $$;

-- -----------------------------------------------------------------------------
-- Eigene Decks
-- -----------------------------------------------------------------------------
create or replace function public.create_deck(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := public._me(); n text := public._clean(p_name); k text := 'own'; cnt int; d public.decks;
begin
  if n ~* '\.sdeck$' then
    if not p.is_creator then perform public._err('SDECK_NOT_ALLOWED'); end if;
    k := 'sdeck';
    n := public._clean(regexp_replace(n, '\.sdeck$', '', 'i'));
    if n = '' then perform public._err('SDECK_NAME_EMPTY'); end if;
  end if;
  if n = '' then perform public._err('DECK_NAME_EMPTY'); end if;
  if char_length(n) > 40 then perform public._err('INVALID_INPUT'); end if;
  select count(*) into cnt from public.decks where owner_id = p.id;
  if cnt >= 100 then perform public._err('LIMIT_REACHED'); end if;
  perform public._rate('create_deck', 60, interval '1 hour');
  insert into public.decks (owner_id, kind, name, color) values (p.id, k, n, public._hue(cnt))
  returning * into d;
  perform public._bump_user(p.id);
  return jsonb_build_object('id', d.id, 'library', public.get_library());
end $$;

create or replace function public.rename_deck(p_deck text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.decks := public._own_deck(p_deck); n text := public._clean(regexp_replace(coalesce(p_name, ''), '\.sdeck\s*$', '', 'i'));
begin
  if n = '' then perform public._err('DECK_NAME_EMPTY'); end if;
  if char_length(n) > 40 then perform public._err('INVALID_INPUT'); end if;
  update public.decks set name = n where id = d.id;
  perform public._deck_changed(d.id, null);
  return public.get_library();
end $$;

-- Löscht ein eigenes Deck. Live-Installationen anderer Benutzer werden in feste Kopien
-- umgewandelt (Zusatzdecks) bzw. entfernt (SDecks).
create or replace function public.delete_deck(p_deck text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.decks := public._own_deck(p_deck); me text;
begin
  select name into me from public.profiles where id = d.owner_id;
  update public.deck_installs set live = false,
    snapshot = jsonb_build_object('name', d.name, 'creator', me, 'cards', public._cards_json(d.id))
    where deck_id = d.id and kind = 'extra' and live;
  delete from public.deck_installs where deck_id = d.id and kind = 'sdeck';
  delete from public.deck_prefs where lib_id = d.id and user_id = d.owner_id;
  delete from public.decks where id = d.id;
  perform public._bump_user(d.owner_id);
  return public.get_library();
end $$;

create or replace function public.add_card(p_deck text, p_text text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.decks := public._own_deck(p_deck); t text := btrim(coalesce(p_text, '')); cnt int;
begin
  if t = '' then perform public._err('CARD_EMPTY'); end if;
  if char_length(t) > 160 then perform public._err('INVALID_INPUT'); end if;
  select count(*) into cnt from public.deck_cards where deck_id = d.id;
  if cnt >= 500 then perform public._err('LIMIT_REACHED'); end if;
  perform public._rate('card_write', 600, interval '1 hour');
  insert into public.deck_cards (deck_id, text, pos)
  values (d.id, t, coalesce((select max(pos) from public.deck_cards where deck_id = d.id), 0) + 1);
  perform public._deck_changed(d.id, 'neue Karte');
  return public.get_library();
end $$;

create or replace function public._own_card(p_card text) returns public.deck_cards
language plpgsql set search_path = '' as $$
declare c public.deck_cards;
begin
  select c2.* into c from public.deck_cards c2 join public.decks d on d.id = c2.deck_id
   where c2.id = p_card and d.owner_id = public._uid() for update of c2;
  if not found then perform public._err('CARD_NOT_FOUND'); end if;
  return c;
end $$;

create or replace function public.update_card(p_card text, p_text text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.deck_cards := public._own_card(p_card); t text := btrim(coalesce(p_text, ''));
begin
  if t = '' then perform public._err('CARD_EMPTY'); end if;
  if char_length(t) > 160 then perform public._err('INVALID_INPUT'); end if;
  perform public._rate('card_write', 600, interval '1 hour');
  update public.deck_cards set text = t, updated_at = now() where id = c.id;
  perform public._deck_changed(c.deck_id, 'Karte bearbeitet');
  return public.get_library();
end $$;

create or replace function public.delete_card(p_card text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.deck_cards := public._own_card(p_card);
begin
  delete from public.deck_cards where id = c.id;
  perform public._deck_changed(c.deck_id, 'Karte gelöscht');
  return public.get_library();
end $$;

create or replace function public.duplicate_card(p_card text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.deck_cards := public._own_card(p_card); nxt double precision; cnt int;
begin
  select count(*) into cnt from public.deck_cards where deck_id = c.deck_id;
  if cnt >= 500 then perform public._err('LIMIT_REACHED'); end if;
  select min(pos) into nxt from public.deck_cards where deck_id = c.deck_id and pos > c.pos;
  insert into public.deck_cards (deck_id, text, pos) values (c.deck_id, c.text, coalesce((c.pos + nxt) / 2, c.pos + 1));
  perform public._deck_changed(c.deck_id, 'neue Karte');
  return public.get_library();
end $$;

-- Verschiebt eine Karte in ein anderes eigenes Deck (gleiche Art: normal ↔ normal, SDeck ↔ SDeck).
-- Der Aktivierungsstatus der Karte bleibt erhalten.
create or replace function public.move_card(p_card text, p_to text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.deck_cards := public._own_card(p_card); src public.decks; dst public.decks; was_off boolean;
begin
  select * into src from public.decks where id = c.deck_id;
  dst := public._own_deck(p_to);
  if dst.id = src.id then return public.get_library(); end if;
  if (dst.kind = 'sdeck') <> (src.kind = 'sdeck') then perform public._err('MOVE_NOT_ALLOWED'); end if;
  update public.deck_cards set deck_id = dst.id, updated_at = now(),
    pos = coalesce((select max(pos) from public.deck_cards where deck_id = dst.id), 0) + 1
    where id = c.id;
  select c.id = any (off) into was_off from public.deck_prefs where user_id = src.owner_id and lib_id = src.id;
  if coalesce(was_off, false) then
    update public.deck_prefs set off = array_remove(off, c.id), updated_at = now() where user_id = src.owner_id and lib_id = src.id;
    insert into public.deck_prefs (user_id, lib_id, off) values (src.owner_id, dst.id, array[c.id])
      on conflict (user_id, lib_id) do update set off = array_append(array_remove(public.deck_prefs.off, c.id), c.id), updated_at = now();
  end if;
  perform public._deck_changed(src.id, 'Karte gelöscht');
  perform public._deck_changed(dst.id, 'neue Karte');
  return public.get_library();
end $$;

-- Erzeugt (einmalig) einen mehrfach verwendbaren Deck-Code für ein eigenes, normales Deck.
create or replace function public.share_deck(p_deck text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.decks := public._own_deck(p_deck); c text;
begin
  if d.kind <> 'own' then perform public._err('SHARE_NOT_ALLOWED'); end if;
  if d.share_code is null then
    loop
      c := 'PA-' || public._random_code(6);
      exit when not exists (select 1 from public.decks where share_code = c);
    end loop;
    update public.decks set share_code = c where id = d.id;
    perform public._bump_user(d.owner_id);
  end if;
  return jsonb_build_object('code', coalesce(d.share_code, c), 'library', public.get_library());
end $$;

-- -----------------------------------------------------------------------------
-- Zusatzdecks installieren
-- -----------------------------------------------------------------------------
create or replace function public._norm_code(p text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(p, ''), '\s', '', 'g'));
$$;

create or replace function public.preview_deck(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid(); c text := public._norm_code(p_code); d public.decks; o text;
begin
  if c = '' then perform public._err('CODE_EMPTY'); end if;
  perform public._rate('deck_code', 30, interval '10 minutes');
  select * into d from public.decks where share_code = c and kind = 'own';
  if not found then
    if c like 'SD-%' then return public._soft_err('IS_SDECK_CODE'); end if;
    return public._soft_err('DECK_CODE_INVALID');
  end if;
  if d.owner_id = u then perform public._err('OWN_DECK'); end if;
  if exists (select 1 from public.deck_installs where user_id = u and deck_id = d.id) then perform public._err('ALREADY_INSTALLED'); end if;
  select name into o from public.profiles where id = d.owner_id;
  return jsonb_build_object('deckId', d.id, 'name', d.name, 'creator', o,
    'count', (select count(*) from public.deck_cards where deck_id = d.id));
end $$;

create or replace function public.install_deck(p_code text, p_live boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid(); c text := public._norm_code(p_code); d public.decks; o text; cnt int;
begin
  perform public._me();
  if c = '' then perform public._err('CODE_EMPTY'); end if;
  perform public._rate('deck_code', 30, interval '10 minutes');
  select * into d from public.decks where share_code = c and kind = 'own';
  if not found then
    if c like 'SD-%' then return public._soft_err('IS_SDECK_CODE'); end if;
    return public._soft_err('DECK_CODE_INVALID');
  end if;
  if d.owner_id = u then perform public._err('OWN_DECK'); end if;
  select count(*) into cnt from public.deck_installs where user_id = u;
  if cnt >= 200 then perform public._err('LIMIT_REACHED'); end if;
  select name into o from public.profiles where id = d.owner_id;
  insert into public.deck_installs (user_id, deck_id, kind, live, snapshot)
  values (u, d.id, 'extra', coalesce(p_live, true),
          case when coalesce(p_live, true) then null
               else jsonb_build_object('name', d.name, 'creator', o, 'cards', public._cards_json(d.id)) end);
  perform public._bump_user(u);
  return public.get_library();
exception when unique_violation then
  perform public._err('ALREADY_INSTALLED');
  return null;
end $$;

-- Live an: auf aktuellen Stand bringen. Live aus: aktuellen Stand als feste Kopie behalten.
create or replace function public.set_install_live(p_install text, p_live boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid(); i public.deck_installs; d public.decks; o text;
begin
  select * into i from public.deck_installs where id = p_install and user_id = u for update;
  if not found then perform public._err('DECK_NOT_FOUND'); end if;
  if i.kind = 'sdeck' then perform public._err('SDECK_ALWAYS_LIVE'); end if;
  select * into d from public.decks where id = i.deck_id;
  if p_live then
    if not found then perform public._err('DECK_ORIGINAL_DELETED'); end if;
    update public.deck_installs set live = true, snapshot = null where id = i.id;
  elsif i.live then
    select name into o from public.profiles where id = d.owner_id;
    update public.deck_installs set live = false,
      snapshot = jsonb_build_object('name', d.name, 'creator', o, 'cards', public._cards_json(d.id))
      where id = i.id;
  end if;
  perform public._bump_user(u);
  return public.get_library();
end $$;

create or replace function public.uninstall_deck(p_install text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid();
begin
  delete from public.deck_installs where id = p_install and user_id = u;
  if not found then perform public._err('DECK_NOT_FOUND'); end if;
  delete from public.deck_prefs where user_id = u and lib_id = p_install;
  perform public._bump_user(u);
  return public.get_library();
end $$;

-- -----------------------------------------------------------------------------
-- SDecks
-- -----------------------------------------------------------------------------
create or replace function public._own_sdeck(p_deck text) returns public.decks
language plpgsql set search_path = '' as $$
declare d public.decks := public._own_deck(p_deck); creator boolean;
begin
  select is_creator into creator from public.profiles where id = d.owner_id;
  if d.kind <> 'sdeck' or not creator then perform public._err('SDECK_NOT_ALLOWED'); end if;
  return d;
end $$;

create or replace function public._sdeck_codes_json(p_deck text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'revoked', d.epoch > 0 and not exists (select 1 from public.sdeck_codes c where c.deck_id = d.id and c.used_by is null and not c.revoked),
    'codes', coalesce((select jsonb_agg(jsonb_build_object('code', c.code,
        'status', case when c.revoked then 'revoked' when c.used_by is not null then 'used' else 'valid' end)
        order by c.created_at desc, c.code)
      from public.sdeck_codes c where c.deck_id = d.id), '[]'::jsonb))
  from public.decks d where d.id = p_deck;
$$;

create or replace function public.sdeck_codes(p_deck text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.decks := public._own_sdeck(p_deck);
begin
  return public._sdeck_codes_json(d.id);
end $$;

-- Erzeugt n neue Einmal-Codes (Format SD-XXXX-XXXX, 40 Bit Zufall aus einem CSPRNG).
create or replace function public.sdeck_generate_codes(p_deck text, p_count int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.decks := public._own_sdeck(p_deck); n int := greatest(1, least(coalesce(p_count, 1), 20)); c text;
begin
  perform public._rate('sdeck_codes', 200, interval '1 hour');
  for k in 1 .. n loop
    loop
      c := 'SD-' || public._random_code(4) || '-' || public._random_code(4);
      exit when not exists (select 1 from public.sdeck_codes where code = c);
    end loop;
    insert into public.sdeck_codes (code, deck_id) values (c, d.id);
  end loop;
  return public._sdeck_codes_json(d.id);
end $$;

-- Entzieht ALLEN Benutzern den Zugriff: Installationen werden gelöscht, ungenutzte Codes ungültig.
create or replace function public.sdeck_revoke(p_deck text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.decks := public._own_sdeck(p_deck); r record;
begin
  update public.decks set epoch = epoch + 1, updated_at = now() where id = d.id;
  for r in delete from public.deck_installs where deck_id = d.id returning id, user_id loop
    delete from public.deck_prefs where user_id = r.user_id and lib_id = r.id;
    perform public._bump_user(r.user_id);
  end loop;
  update public.sdeck_codes set revoked = true where deck_id = d.id and used_by is null;
  return public._sdeck_codes_json(d.id);
end $$;

-- Löst einen SDeck-Code ein. Der Code wird gesperrt (FOR UPDATE), damit gleichzeitige
-- Einlöseversuche serialisiert werden: genau einer gewinnt, alle weiteren erhalten CODE_USED.
-- Ein Code wird nur bei erfolgreicher Installation verbraucht.
create or replace function public.redeem_sdeck(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid(); c text := public._norm_code(p_code); sc public.sdeck_codes; d public.decks;
begin
  perform public._me();
  if c = '' then perform public._err('CODE_EMPTY'); end if;
  perform public._rate('sdeck_redeem', 10, interval '10 minutes');
  select * into sc from public.sdeck_codes where code = c for update;
  if not found then return public._soft_err('SDECK_CODE_INVALID'); end if;
  if sc.revoked then return public._soft_err('SDECK_CODE_REVOKED'); end if;
  if sc.used_by is not null then return public._soft_err('SDECK_CODE_USED'); end if;
  select * into d from public.decks where id = sc.deck_id;
  if d.owner_id = u then perform public._err('OWN_SDECK'); end if;
  if exists (select 1 from public.deck_installs where user_id = u and deck_id = d.id and epoch = d.epoch) then
    perform public._err('SDECK_ALREADY_INSTALLED');
  end if;
  delete from public.deck_installs where user_id = u and deck_id = d.id;
  insert into public.deck_installs (user_id, deck_id, kind, live, epoch) values (u, d.id, 'sdeck', true, d.epoch);
  update public.sdeck_codes set used_by = u, used_at = now() where code = c;
  perform public._bump_user(u);
  return public.get_library();
end $$;
