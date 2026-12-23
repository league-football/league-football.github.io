-- Disposable test fixture, never point at a real database.
create role anon;create role authenticated;
create schema auth;create schema league_player_v1;create schema league_seasons;create schema league_private;create schema league_market;
grant usage on schema league_seasons to anon,authenticated;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
create table auth.users(id uuid primary key, admin boolean);
insert into auth.users values ('00000000-0000-0000-0000-000000000001',true),('00000000-0000-0000-0000-000000000002',true),('00000000-0000-0000-0000-000000000003',false);
create function league_seasons.is_admin() returns boolean language sql stable security definer set search_path=pg_catalog as $$ select exists(select 1 from auth.users where id=auth.uid() and admin) and coalesce(current_setting('app.admin',true),'')='true' $$;
create function league_player_v1.active_uid() returns uuid language sql stable security definer set search_path=pg_catalog as $$ select case when current_setting('app.session',true)='active' then auth.uid() else null end $$;
select set_config('app.admin','true',false);select set_config('app.session','active',false);
create table league_seasons.archives(season_id text primary key,title text,archived_at timestamptz not null default now());
insert into league_seasons.archives(season_id,title) values('old','Historical season');
create table league_seasons.drafts(season_id text primary key);
create table league_seasons.draft_config(season_id text primary key);
create table league_market.requests(status text);
create table league_private.snapshot(id integer primary key,state jsonb not null,revision bigint not null,updated_at timestamptz not null default now());
insert into league_private.snapshot values(1,jsonb_build_object('league',jsonb_build_object('meta',jsonb_build_object('seasonId','old','seasonTitle','Old season'),'teams',jsonb_build_array(jsonb_build_object('name','Old team')),'weeklyFixtures','[]'::jsonb,'players',(select jsonb_agg(jsonb_build_object('id','p'||i,'name','Synthetic Player '||i,'team','Old team')) from generate_series(1,14)i)),'profiles','{}'::jsonb),7,now());
