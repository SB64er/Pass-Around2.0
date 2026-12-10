-- Nur für lokale Tests mit einem reinen PostgreSQL (ohne Supabase):
-- legt die Rollen und die Realtime-Publikation an, die Supabase standardmässig mitbringt.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
end $$;
grant usage on schema public to anon, authenticated;
