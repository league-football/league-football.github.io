-- Proposed additive migration: account-scoped, generic in-site notifications.
-- Apply only after independent disposable PostgreSQL QA, release review and explicit approval.
-- Requires reviewed league_season_core_view, existing active_uid, review/appeals/contracts schemas.
begin;
create schema if not exists league_experience;
revoke all on schema league_experience from public,anon,authenticated;
grant usage on schema league_experience to authenticated;
create table if not exists league_experience.preferences(
 uid uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default true,
 review boolean not null default true,
 contract_days smallint not null default 0 check(contract_days in (0,1,3,7)),
 public_mode text not null default 'all' check(public_mode in ('all','favorite','off')),
 favorite text not null default '' check(length(favorite)<=120),
 updated_at timestamptz not null default now()
);
create table if not exists league_experience.seen(
 uid uuid not null references auth.users(id) on delete cascade,
 event_key text not null check(length(event_key) between 2 and 180),
 read_at timestamptz not null default now(),
 primary key(uid,event_key)
);
alter table league_experience.preferences enable row level security;
alter table league_experience.seen enable row level security;
revoke all on all tables in schema league_experience from public,anon,authenticated;

create or replace function league_experience.notice_feed()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid(); pref league_experience.preferences%rowtype;
 sid text; season_status text; core jsonb; current_snapshot jsonb; viewer_player text; viewer_team text;
 is_manager boolean; today date:=(now() at time zone 'Asia/Tehran')::date; items jsonb; public_read jsonb; settings jsonb;
begin
 if who is null then raise exception 'authentication required' using errcode='42501';end if;
 select * into pref from league_experience.preferences where uid=who;
 if not found then pref.enabled:=true;pref.review:=true;pref.contract_days:=0;pref.public_mode:='all';pref.favorite:='';end if;
 select state into current_snapshot from league_private.snapshot where id=1;
 if pref.favorite<>'' and not exists(select 1 from jsonb_array_elements(coalesce(current_snapshot#>'{league,teams}','[]'::jsonb)) t where t->>'name'=pref.favorite) then pref.favorite:='';end if;
 select coalesce(jsonb_agg(n.id order by n.id desc),'[]'::jsonb) into public_read from (select id from league_insights.notices order by id desc limit 100) n join league_experience.seen k on k.uid=who and k.event_key='public:'||n.id;
 settings:=jsonb_build_object('enabled',pref.enabled,'review',pref.review,'contractDays',pref.contract_days,'publicMode',pref.public_mode,'favorite',pref.favorite,'publicReadIds',public_read);
 if not pref.enabled then return jsonb_build_object('settings',settings,'items','[]'::jsonb);end if;
 core:=public.league_season_core_view(null);
 sid:=core->>'id'; season_status:=core->>'status';
 select player_id into viewer_player from league_player_v1.bindings where uid=who;
 if viewer_player is not null then viewer_team:=league_ops.player_team(current_snapshot,viewer_player);end if;
 is_manager:=league_seasons.is_admin();
 with potential(event_key,kind,created) as (
   select 'review:'||r.id||':'||r.status,'review',r.updated_at from league_review.requests r
     where pref.review and r.actor=who and r.status in ('approved','rejected')
   union all select 'appeal:'||r.id||':'||r.status,'appeal',r.updated_at from league_ops.referee_appeals r
     where pref.review and r.owner=who and r.player_id=viewer_player and r.status in ('approved','rejected')
   union all select 'managerreview:'||r.id||':'||r.status,'manager_review',r.updated_at from league_review.requests r
     where pref.review and is_manager and r.status in ('registered','reviewing')
   union all select 'managerappeal:'||r.id||':'||r.status,'manager_appeal',r.updated_at from league_ops.referee_appeals r
     where pref.review and is_manager and r.status in ('pending','reviewing')
   union all select 'contract:'||c.id||':'||c.end_date,'contract',c.created_at from league_contracts.contracts c
     join league_contracts.seasons cfg on cfg.season_id=c.season_id
     where pref.contract_days>0 and viewer_player is not null and viewer_team is not null
     and core->>'current'='true' and season_status in ('active','paused') and sid=current_snapshot#>>'{league,meta,seasonId}'
     and c.season_id=sid and c.player_id=viewer_player and c.team=viewer_team and c.status='signed'
     and cfg.closed_at is null and c.end_date>today and c.end_date<=today+pref.contract_days
 ), limited as (select * from potential where created is not null order by created desc,event_key limit 100)
 select coalesce(jsonb_agg(jsonb_build_object('id',p.event_key,'kind',p.kind,'createdAt',p.created,
 'read',s.event_key is not null) order by p.created desc,p.event_key),'[]'::jsonb)
 into items from limited p left join league_experience.seen s on s.uid=who and s.event_key=p.event_key;
 -- Generic metadata only; never return appeal body, decision, identity, team or contract terms.
 return jsonb_build_object('settings',settings,'items',items);
end $$;
revoke all on function league_experience.notice_feed() from public,anon,authenticated;

create or replace function league_experience.notice_action(op text,args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid(); requested text; feed jsonb; threshold smallint; mode_arg text; favorite_arg text; current_snapshot jsonb;
begin
 if who is null then raise exception 'authentication required' using errcode='42501';end if;
 if op='view' then return league_experience.notice_feed();end if;
 if args is null or jsonb_typeof(args)<>'object' or pg_column_size(args)>2000 then raise exception 'invalid args' using errcode='22023';end if;
 if op='settings' then
   if jsonb_typeof(args->'enabled') is distinct from 'boolean' or jsonb_typeof(args->'review') is distinct from 'boolean' or jsonb_typeof(args->'contractDays') is distinct from 'number' or (args->>'contractDays') not in ('0','1','3','7') then raise exception 'invalid settings' using errcode='22023';end if;
   threshold:=(args->>'contractDays')::smallint;
   insert into league_experience.preferences(uid,enabled,review,contract_days)
     values(who,(args->>'enabled')::boolean,(args->>'review')::boolean,threshold)
     on conflict(uid) do update set enabled=excluded.enabled,review=excluded.review,contract_days=excluded.contract_days,updated_at=now();
 elsif op='public_settings' then
   if not (args?'mode' or args?'favorite') then raise exception 'invalid settings' using errcode='22023';end if;
   if args?'mode' then
     if jsonb_typeof(args->'mode') is distinct from 'string' or (args->>'mode') not in ('all','favorite','off') then raise exception 'invalid notice preference' using errcode='22023';end if;
     mode_arg:=args->>'mode';end if;
   if args?'favorite' then
     if jsonb_typeof(args->'favorite') is distinct from 'string' or length(args->>'favorite')>120 then raise exception 'invalid favorite' using errcode='22023';end if;
     favorite_arg:=args->>'favorite';
     select state into current_snapshot from league_private.snapshot where id=1;
     if favorite_arg<>'' and not exists(select 1 from jsonb_array_elements(coalesce(current_snapshot#>'{league,teams}','[]'::jsonb)) t where t->>'name'=favorite_arg) then raise exception 'team unavailable' using errcode='22023';end if;
   end if;
   insert into league_experience.preferences(uid,public_mode,favorite) values(who,coalesce(mode_arg,'all'),coalesce(favorite_arg,''))
     on conflict(uid) do update set public_mode=coalesce(mode_arg,league_experience.preferences.public_mode),favorite=coalesce(favorite_arg,league_experience.preferences.favorite),updated_at=now();
 elsif op='ack_public' then
   feed:=league_experience.notice_feed();mode_arg:=feed#>>'{settings,publicMode}';favorite_arg:=feed#>>'{settings,favorite}';
   if mode_arg='off' then return feed;end if;
   insert into league_experience.seen(uid,event_key)
   select who,'public:'||n.id from (select id,home,away from league_insights.notices order by id desc limit 100) n where mode_arg='all' or (mode_arg='favorite' and ((n.home is null and n.away is null) or (favorite_arg<>'' and favorite_arg in(n.home,n.away))))
   on conflict do nothing;
 elsif op='ack' then
   requested:=args->>'id';if requested is null or length(requested)>180 then raise exception 'invalid event' using errcode='22023';end if;
   feed:=league_experience.notice_feed();
   if not exists(select 1 from jsonb_array_elements(feed->'items') x where x->>'id'=requested) then raise exception 'event not available' using errcode='42501';end if;
   insert into league_experience.seen(uid,event_key) values(who,requested) on conflict do nothing;
 else raise exception 'invalid operation' using errcode='22023';end if;
 return league_experience.notice_feed();
end $$;
revoke all on function league_experience.notice_action(text,jsonb) from public,anon,authenticated;
grant execute on function league_experience.notice_action(text,jsonb) to authenticated;
create or replace function public.league_experience_notice_v1(op text,args jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog as $$ select league_experience.notice_action(op,args) $$;
revoke all on function public.league_experience_notice_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_experience_notice_v1(text,jsonb) to authenticated;
commit;
