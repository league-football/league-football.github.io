-- Staged migration: independent immutable season archives and account-scoped voting.
create schema if not exists league_seasons;
create schema if not exists league_votes;
revoke all on schema league_seasons,league_votes from public,anon,authenticated;
grant usage on schema league_seasons,league_votes to anon,authenticated;
create table if not exists league_seasons.drafts(season_id text primary key,title text not null,start_date date not null,created_at timestamptz not null default now(),actor uuid not null);
create table if not exists league_seasons.archives(season_id text primary key,title text not null,source_revision bigint not null,archived_at timestamptz not null default now(),actor uuid not null,payload jsonb not null);
alter table league_seasons.drafts enable row level security;
alter table league_seasons.archives enable row level security;
revoke all on all tables in schema league_seasons from public,anon,authenticated;
create or replace function league_seasons.is_admin() returns boolean language sql stable security definer set search_path=pg_catalog,league_seasons as $$
 select auth.uid() is not null and exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and u.raw_app_meta_data->>'league_admin'='true') and coalesce(auth.jwt()->'app_metadata'->>'league_admin','false')='true'
$$;
create or replace function league_seasons.arr(v jsonb) returns jsonb language sql immutable set search_path=pg_catalog as $$ select case when jsonb_typeof(v)='array' then v else '[]'::jsonb end $$;
create or replace function league_seasons.season_list() returns jsonb language plpgsql stable security definer set search_path=pg_catalog,league_seasons as $$
declare s jsonb;
begin
 select state into s from league_private.snapshot where id=1;
 return jsonb_build_object('current',jsonb_build_object('id',coalesce(s#>>'{league,meta,seasonId}','1405'),'title',coalesce(s#>>'{league,meta,seasonTitle}','فصل ۱۴۰۵')),
 'archives',(select coalesce(jsonb_agg(jsonb_build_object('id',season_id,'title',title,'revision',source_revision,'date',archived_at) order by archived_at desc),'[]') from league_seasons.archives),
 'drafts',case when league_seasons.is_admin() then (select coalesce(jsonb_agg(jsonb_build_object('id',season_id,'title',title,'start_date',start_date) order by created_at desc),'[]') from league_seasons.drafts) else '[]'::jsonb end);
end $$;
create or replace function league_seasons.season_view(id_arg text) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,league_seasons as $$
declare a league_seasons.archives%rowtype;s jsonb;
begin
 select * into a from league_seasons.archives where season_id=id_arg;
 if not found then return null;end if;s:=a.payload->'state';
 -- Public archive is intentionally a sporting projection; contacts, free-text notes and old personal profiles never leave this function.
 return jsonb_build_object('id',a.season_id,'title',a.title,'date',a.archived_at,
 'teams',(select coalesce(jsonb_agg(jsonb_build_object('name',t->'name','points',t->'points','cups',t->'cups')),'[]') from jsonb_array_elements(league_seasons.arr(s#>'{league,teams}')) t),
 'fixtures',(select coalesce(jsonb_agg(jsonb_build_object('id',m->'id','date',m->'date','slot',m->'slot','home',m->'home','away',m->'away','type',m->'type','stage',m->'stage','status',m->'status','homeScore',m->'homeScore','awayScore',m->'awayScore','homePenalties',m->'homePenalties','awayPenalties',m->'awayPenalties','cupLegs',m->'cupLegs','cupLeg',m->'cupLeg','cupTie',m->'cupTie','cupPenaltyFinal',m->'cupPenaltyFinal')),'[]') from jsonb_array_elements(league_seasons.arr(s#>'{league,weeklyFixtures}')) m),
 'honors',(select coalesce(jsonb_agg(jsonb_build_object('week',w.value->'week','team',w.value->'team')),'[]') from jsonb_each(case when jsonb_typeof(s#>'{league,weeklyAwards}')='object' then s#>'{league,weeklyAwards}' else '{}'::jsonb end) w));
end $$;
create or replace function league_seasons.season_private(id_arg text) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,league_seasons as $$
declare output jsonb;
begin
 if not league_seasons.is_admin() then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
 select payload into output from league_seasons.archives where season_id=id_arg;return output;
end $$;
create or replace function league_seasons.season_action(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,league_seasons as $$
declare s league_private.snapshot%rowtype; sid text;title text;dt date;
begin
 if not league_seasons.is_admin() then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
 select * into s from league_private.snapshot where id=1 for update;
 sid:=btrim(coalesce(payload->>'id',''));title:=btrim(coalesce(payload->>'title',''));
 if action='draft' then
  if sid!~'^[A-Za-z0-9_-]{1,40}$' or char_length(title) not between 2 and 80 or sid=coalesce(s.state#>>'{league,meta,seasonId}','1405') or exists(select 1 from league_seasons.archives where season_id=sid) then raise exception 'شناسه یا عنوان فصل معتبر نیست.';end if;
  if coalesce(payload->>'start_date','')!~'^\d{4}-\d{2}-\d{2}$' then raise exception 'تاریخ شروع معتبر نیست.';end if;dt:=(payload->>'start_date')::date;
  insert into league_seasons.drafts(season_id,title,start_date,actor) values(sid,title,dt,auth.uid());
 elsif action='archive' then
  if payload->'confirm' is distinct from 'true'::jsonb or (payload->>'expected_revision')::bigint is distinct from s.revision then raise exception 'تأیید نهایی یا نسخه فعلی معتبر نیست.';end if;
  if exists(select 1 from jsonb_array_elements(league_seasons.arr(s.state#>'{league,weeklyFixtures}')) m where m->>'status'='scheduled') or exists(select 1 from league_market.requests where status in ('seller_pending','admin_pending')) then raise exception 'مسابقات یا درخواست‌های فعال باید ابتدا تعیین تکلیف شوند.';end if;
  sid:=coalesce(s.state#>>'{league,meta,seasonId}','1405');title:=coalesce(s.state#>>'{league,meta,seasonTitle}','فصل ۱۴۰۵');
  insert into league_seasons.archives(season_id,title,source_revision,actor,payload) values(sid,title,s.revision,auth.uid(),jsonb_build_object('state',s.state,'revision',s.revision,'market',jsonb_build_object('requests',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from league_market.requests r),'events',(select coalesce(jsonb_agg(to_jsonb(e)),'[]') from league_market.events e),'listings',(select coalesce(jsonb_agg(to_jsonb(l)),'[]') from league_market.listings l))));
 else raise exception 'فعال‌سازی فصل جدید تا تعیین قوانین انتقال فصل در دسترس نیست.';
 end if;
 return league_seasons.season_list();
end $$;
revoke all on all functions in schema league_seasons from public,anon,authenticated;
grant execute on function league_seasons.season_list(),league_seasons.season_view(text) to anon,authenticated;
grant execute on function league_seasons.season_private(text),league_seasons.season_action(text,jsonb) to authenticated;
create or replace function public.league_seasons_list() returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_seasons.season_list() $$;
create or replace function public.league_season_view(id_arg text) returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_seasons.season_view(id_arg) $$;
create or replace function public.league_season_private(id_arg text) returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_seasons.season_private(id_arg) $$;
create or replace function public.league_season_action(action text,payload jsonb) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select league_seasons.season_action(action,payload) $$;
revoke all on function public.league_seasons_list(),public.league_season_view(text),public.league_season_private(text),public.league_season_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_seasons_list(),public.league_season_view(text) to anon,authenticated;
grant execute on function public.league_season_private(text),public.league_season_action(text,jsonb) to authenticated;

create table if not exists league_votes.polls(id uuid primary key default gen_random_uuid(),category text not null check(category in ('goal','performance')),title text not null check(char_length(title) between 2 and 120),options jsonb not null,starts_at timestamptz not null,ends_at timestamptz not null check(ends_at>starts_at),actor uuid not null,created_at timestamptz not null default now(),request_key uuid not null,unique(actor,request_key));
create table if not exists league_votes.ballots(poll_id uuid not null references league_votes.polls(id),actor uuid not null,choice integer not null check(choice>=0),created_at timestamptz not null default now(),primary key(poll_id,actor));
alter table league_votes.polls enable row level security;
alter table league_votes.ballots enable row level security;
revoke all on all tables in schema league_votes from public,anon,authenticated;
create or replace function league_votes.is_admin() returns boolean language sql stable security definer set search_path=pg_catalog,league_votes as $$
 select auth.uid() is not null and exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and u.raw_app_meta_data->>'league_admin'='true') and coalesce(auth.jwt()->'app_metadata'->>'league_admin','false')='true'
$$;
create or replace function league_votes.can_vote() returns boolean language plpgsql stable security definer set search_path=pg_catalog,league_votes as $$
declare ok boolean;
begin
 if auth.uid() is null or not exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null) then return false;end if;
 if league_votes.is_admin() or exists(select 1 from league_market.captain_accounts c where c.user_id=auth.uid()) then return true;end if;
 if to_regclass('league_ops.referees') is not null then execute 'select exists(select 1 from league_ops.referees where user_id=$1)' into ok using auth.uid();return coalesce(ok,false);end if;
 return false;
end $$;
create or replace function league_votes.poll_view() returns jsonb language plpgsql stable security definer set search_path=pg_catalog,league_votes as $$
declare items jsonb;canvote boolean:=league_votes.can_vote();
begin
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'category',p.category,'title',p.title,'options',p.options,'start',p.starts_at,'end',p.ends_at,
 'status',case when now()<p.starts_at then 'scheduled' when now()>=p.ends_at then 'closed' else 'open' end,
 'my_vote',case when canvote then (select choice from league_votes.ballots b where b.poll_id=p.id and b.actor=auth.uid()) else null end,
 'results',case when now()>=p.ends_at then (select jsonb_agg((select count(*) from league_votes.ballots b where b.poll_id=p.id and b.choice=i) order by i) from generate_series(0,jsonb_array_length(p.options)-1) i) else null end) order by p.created_at desc),'[]') into items from (select * from league_votes.polls order by created_at desc limit 100) p;
 return jsonb_build_object('admin',league_votes.is_admin(),'can_vote',canvote,'polls',items);
end $$;
create or replace function league_votes.poll_action(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,league_votes as $$
declare p league_votes.polls%rowtype;options jsonb;txt text;category text;st timestamptz;en timestamptz;key uuid;choice_num int;prev int;
begin
 if action='create' then
  if not league_votes.is_admin() then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
  txt:=btrim(coalesce(payload->>'title',''));category:=payload->>'category';options:=payload->'options';key:=(payload->>'request_key')::uuid;st:=(payload->>'starts_at')::timestamptz;en:=(payload->>'ends_at')::timestamptz;
  if key is null or char_length(txt) not between 2 and 120 or coalesce(category,'') not in ('goal','performance') or jsonb_typeof(options) is distinct from 'array' or jsonb_array_length(options) not between 2 and 12 or st is null or en is null or en<=st or en<=now() then raise exception 'اطلاعات رأی‌گیری معتبر نیست.';end if;
  if exists(select 1 from jsonb_array_elements(options) v where jsonb_typeof(v)<>'string' or char_length(btrim(v#>>'{}')) not between 1 and 100) then raise exception 'گزینه نامعتبر است.';end if;
  select jsonb_agg(btrim(v#>>'{}') order by ord) into options from jsonb_array_elements(options) with ordinality q(v,ord);
  if (select count(distinct v) from jsonb_array_elements(options) v)<>jsonb_array_length(options) then raise exception 'گزینه تکراری است.';end if;
  if payload->'approved_public' is distinct from 'true'::jsonb then raise exception 'انتشار عمومی گزینه‌های ورزشی باید تأیید شود.';end if;
  insert into league_votes.polls(category,title,options,starts_at,ends_at,actor,request_key) values(category,txt,options,st,en,auth.uid(),key) on conflict(actor,request_key) do nothing;
 elsif action='vote' then
  if not league_votes.can_vote() then raise exception 'حساب مجاز لازم است.' using errcode='42501';end if;
  select * into p from league_votes.polls where id=(payload->>'poll_id')::uuid for update;
  if not found or now()<p.starts_at or now()>=p.ends_at or coalesce(payload->>'choice','')!~'^\d{1,2}$' then raise exception 'رأی‌گیری فعال یا گزینه معتبر نیست.';end if;
  choice_num:=(payload->>'choice')::int;if choice_num>=jsonb_array_length(p.options) then raise exception 'گزینه نامعتبر است.';end if;
  select choice into prev from league_votes.ballots where poll_id=p.id and actor=auth.uid();
  if found and prev<>choice_num then raise exception 'قبلاً رأی ثبت شده است.';end if;
  insert into league_votes.ballots(poll_id,actor,choice) values(p.id,auth.uid(),choice_num) on conflict do nothing;
 else raise exception 'عملیات معتبر نیست.';
 end if;
 return league_votes.poll_view();
end $$;
revoke all on all functions in schema league_votes from public,anon,authenticated;
grant execute on function league_votes.poll_view() to anon,authenticated;
grant execute on function league_votes.poll_action(text,jsonb) to authenticated;
create or replace function public.league_polls_view() returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_votes.poll_view() $$;
create or replace function public.league_polls_action(action text,payload jsonb) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select league_votes.poll_action(action,payload) $$;
revoke all on function public.league_polls_view(),public.league_polls_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_polls_view() to anon,authenticated;
grant execute on function public.league_polls_action(text,jsonb) to authenticated;
