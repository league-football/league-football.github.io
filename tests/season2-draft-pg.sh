#!/usr/bin/env bash
set -euo pipefail
export PGPASSWORD=synthetic-local-only
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGDATABASE=postgres
psql -v ON_ERROR_STOP=1 <<'SQL'
do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if; if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if; end $$;
begin;
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$ select '00000000-0000-0000-0000-000000000001'::uuid $$;
create schema if not exists league_seasons;
create schema if not exists league_private;
create table if not exists league_seasons.archives(season_id text primary key);
create table if not exists league_seasons.drafts(season_id text primary key);
create table if not exists league_private.snapshot(id integer primary key,state jsonb);
insert into league_private.snapshot values(1,'{"league":{"meta":{"seasonId":"s1"}}}') on conflict(id) do nothing;
create or replace function league_seasons.is_admin() returns boolean language sql stable as $$ select true $$;
commit;
SQL
psql -v ON_ERROR_STOP=1 -f migrations/005-season2-draft-config-proposal.sql
psql -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare r jsonb; sid text:='qa-season-2'; players jsonb;
begin
 r:=public.league_season_draft_config_action('create',jsonb_build_object('id',sid,'title','Synthetic season','teams',jsonb_build_array(
  jsonb_build_object('id','a','playerIds',jsonb_build_array('p1'),'captainId','p1'),
  jsonb_build_object('id','b','playerIds',jsonb_build_array('p2'),'captainId','p2'))));
 if r->>'status'<>'draft' or (r->>'revision')::int<>0 then raise exception 'Create failed'; end if;
 begin
  perform public.league_season_draft_config_action('ready',jsonb_build_object('id',sid,'expectedRevision',99));
  raise exception 'Stale revision incorrectly accepted';
 exception when sqlstate '40001' then null; end;
 r:=public.league_season_draft_config_action('ready',jsonb_build_object('id',sid,'expectedRevision',0));
 if r->>'status'<>'ready' or (r->>'revision')::int<>1 then raise exception 'Ready failed'; end if;
 begin
  perform public.league_season_draft_config_action('activate',jsonb_build_object('id',sid));
  raise exception 'Activation incorrectly allowed';
 exception when raise_exception then
  if sqlerrm='Activation incorrectly allowed' then raise; end if;
 end;
end $$;
SQL
psql -v ON_ERROR_STOP=1 <<'SQL'
create or replace function league_seasons.is_admin() returns boolean language sql stable as $$ select false $$;
do $$ begin
 begin
  perform public.league_season_draft_config_action('create','{"id":"blocked","title":"No access","teams":[{},{}]}'::jsonb);
  raise exception 'Unauthorized manager accepted';
 exception when sqlstate '42501' then null; end;
end $$;
SQL
echo 'PASS isolated PostgreSQL draft RPC lifecycle and unauthorized manager denial'
