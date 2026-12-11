-- =============================================================================
-- Freundesystem: Suche, Anfragen, Freundesliste, Online-Status.
-- Eine Zeile pro Benutzerpaar (user_a < user_b).
-- =============================================================================

create table if not exists public.friendships (
  user_a       uuid not null references public.profiles (id) on delete cascade,
  user_b       uuid not null references public.profiles (id) on delete cascade,
  status       text not null check (status in ('pending', 'accepted')),
  requested_by uuid not null,
  created_at   timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index if not exists friendships_b on public.friendships (user_b);
alter table public.friendships enable row level security;
revoke all on public.friendships from anon, authenticated;

-- Online = App in den letzten 75 Sekunden geöffnet (ping alle 30 s).
create or replace function public._is_online(p public.profiles) returns boolean
language sql stable set search_path = '' as $$
  select p.last_seen > now() - interval '75 seconds';
$$;

create or replace function public._user_brief(p public.profiles) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'avatar', p.avatar, 'online', public._is_online(p));
$$;

create or replace function public.get_social() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid();
begin
  perform public._me();
  return jsonb_build_object(
    'friends', coalesce((select jsonb_agg(public._user_brief(p) order by p.name_key)
      from public.friendships f join public.profiles p on p.id = case when f.user_a = u then f.user_b else f.user_a end
      where (f.user_a = u or f.user_b = u) and f.status = 'accepted'), '[]'::jsonb),
    'incoming', coalesce((select jsonb_agg(public._user_brief(p) order by f.created_at)
      from public.friendships f join public.profiles p on p.id = f.requested_by
      where (f.user_a = u or f.user_b = u) and f.status = 'pending' and f.requested_by <> u), '[]'::jsonb),
    'outgoing', coalesce((select jsonb_agg(public._user_brief(p) order by f.created_at)
      from public.friendships f join public.profiles p on p.id = case when f.user_a = u then f.user_b else f.user_a end
      where (f.user_a = u or f.user_b = u) and f.status = 'pending' and f.requested_by = u), '[]'::jsonb));
end $$;

-- Sucht Spieler nach Namen (Präfix oder enthalten), max. 8 Treffer, ohne sich selbst.
create or replace function public.search_players(p_query text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid(); q text := lower(public._clean(p_query));
begin
  perform public._me();
  if char_length(q) < 1 then return '[]'::jsonb; end if;
  if char_length(q) > 20 then q := left(q, 20); end if;
  perform public._rate('search', 120, interval '10 minutes');
  q := replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_');
  return coalesce((select jsonb_agg(public._user_brief(p) || jsonb_build_object('rel',
      case when f.status = 'accepted' then 'friend'
           when f.status = 'pending' and f.requested_by = u then 'sent'
           when f.status = 'pending' then 'incoming' else 'none' end)
      order by (p.name_key like q || '%') desc, p.name_key)
    from (select * from public.profiles where id <> u and name_key like '%' || q || '%' order by (name_key like q || '%') desc, name_key limit 8) p
    left join public.friendships f on f.user_a = least(u, p.id) and f.user_b = greatest(u, p.id)), '[]'::jsonb);
end $$;

create or replace function public.send_friend_request(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := public._me(); other public.profiles; f public.friendships; cnt int;
begin
  if p_user = me.id then perform public._err('INVALID_INPUT'); end if;
  select * into other from public.profiles where id = p_user;
  if not found then perform public._err('USER_NOT_FOUND'); end if;
  select * into f from public.friendships where user_a = least(me.id, p_user) and user_b = greatest(me.id, p_user) for update;
  if found then
    if f.status = 'accepted' then perform public._err('ALREADY_FRIENDS'); end if;
    if f.requested_by = me.id then perform public._err('REQUEST_PENDING'); end if;
    -- Gegenseitige Anfrage → direkt annehmen
    return public.respond_friend_request(p_user, true);
  end if;
  select count(*) into cnt from public.friendships where (user_a = me.id or user_b = me.id);
  if cnt >= 500 then perform public._err('LIMIT_REACHED'); end if;
  perform public._rate('friend_request', 30, interval '1 hour');
  insert into public.friendships (user_a, user_b, status, requested_by)
  values (least(me.id, p_user), greatest(me.id, p_user), 'pending', me.id);
  perform public._notify(p_user, 'freq', format('%s möchte mit dir befreundet sein.', me.name),
    jsonb_build_object('fr', me.id, 'name', me.name));
  perform public._bump_user(p_user);
  return public.get_social();
end $$;

create or replace function public.respond_friend_request(p_user uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := public._me(); f public.friendships;
begin
  select * into f from public.friendships where user_a = least(me.id, p_user) and user_b = greatest(me.id, p_user) for update;
  if not found or f.status <> 'pending' or f.requested_by = me.id then perform public._err('REQUEST_NOT_FOUND'); end if;
  if p_accept then
    update public.friendships set status = 'accepted' where user_a = f.user_a and user_b = f.user_b;
    perform public._notify(p_user, 'facc', format('%s hat deine Freundschaftsanfrage angenommen.', me.name),
      jsonb_build_object('user', me.id));
  else
    delete from public.friendships where user_a = f.user_a and user_b = f.user_b;
  end if;
  update public.notifications set read = true, done = case when p_accept then 'angenommen' else 'abgelehnt' end
    where user_id = me.id and cat = 'freq' and data ->> 'fr' = p_user::text and done is null;
  perform public._bump_user(p_user);
  perform public._bump_user(me.id);
  return public.get_social();
end $$;

create or replace function public.remove_friend(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._uid();
begin
  delete from public.friendships where user_a = least(u, p_user) and user_b = greatest(u, p_user);
  perform public._bump_user(p_user);
  return public.get_social();
end $$;
