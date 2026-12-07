\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema league_market;
create schema league_private;
create schema league_player_v1;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,invited_at timestamptz,deleted_at timestamptz,banned_until timestamptz,raw_app_meta_data jsonb default '{}');
create table auth.sessions(id uuid primary key,user_id uuid references auth.users,not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
grant usage on schema auth to anon,authenticated;
grant execute on function auth.uid(),auth.jwt() to anon,authenticated;
create table league_market.captain_accounts(user_id uuid primary key,team text);
create table league_player_v1.bindings(uid uuid primary key references auth.users,player_id text unique not null);
create function league_player_v1.active_uid() returns uuid language sql stable security definer set search_path=pg_catalog as $$
 select u.id from auth.users u join auth.sessions s on s.user_id=u.id where u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())
$$;
create table league_private.snapshot(id int primary key,state jsonb,revision int);
create function public.save_league(n jsonb,r int) returns void language sql as $$ update league_private.snapshot set state=n,revision=revision+1 where id=1 and revision=r $$;
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
select ('00000000-0000-0000-0000-00000000000'||i)::uuid,'test'||i||'@example.invalid',now(),case when i=1 then '{"league_admin":true}'::jsonb else '{}'::jsonb end from generate_series(1,6)i;
insert into auth.sessions(id,user_id) select ('10000000-0000-0000-0000-00000000000'||i)::uuid,('00000000-0000-0000-0000-00000000000'||i)::uuid from generate_series(1,6)i;
insert into league_player_v1.bindings values('00000000-0000-0000-0000-000000000002','p2'),('00000000-0000-0000-0000-000000000003','p3'),('00000000-0000-0000-0000-000000000004','p4');
insert into league_market.captain_accounts values('00000000-0000-0000-0000-000000000003','A');
insert into league_private.snapshot values(1,jsonb_build_object('league',jsonb_build_object('players','[{"id":"p2","name":"Test Player","team":"B"},{"id":"p3","name":"Test Captain","team":"A"},{"id":"p4","name":"Other Player","team":"C"}]'::jsonb,'weeklyFixtures',jsonb_build_array(
jsonb_build_object('id','own','home','A','away','B','date',(current_date-1)::text,'slot','1','status','scheduled'),
jsonb_build_object('id','neutral','home','B','away','C','date',(current_date-1)::text,'slot','2','status','scheduled'),
jsonb_build_object('id','future','home','A','away','C','date',(current_date+1)::text,'slot','3','status','scheduled'))),'profiles','{}'::jsonb),1);
