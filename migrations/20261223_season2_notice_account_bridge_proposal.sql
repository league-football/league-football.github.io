-- Proposal only, after both experience notice and account policy migrations.
-- One authoritative expiry rule and per-viewer read key across account and bell.
create or replace function league_experience.notice_feed()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid(); pref league_experience.preferences%rowtype;
 sid text; season_status text; core jsonb; current_snapshot jsonb; viewer_player text; viewer_team text;
 is_manager boolean; today date:=(now() at time zone 'Asia/Tehran')::date; items jsonb; public_read jsonb; settings jsonb; normalized_events jsonb:='[]'; operational_events jsonb:='[]';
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
 if to_regclass('league_seasons.match_appeal_v2') is not null and pref.review then
  execute $q$select coalesce(jsonb_agg(jsonb_build_object('id',case when q.owner_uid=$1 then 'appealv2:' else 'managerappealv2:' end||q.id||':'||q.status,'kind',case when q.owner_uid=$1 then 'appeal' else 'manager_appeal' end,'created',q.updated_at)),'[]') from league_seasons.match_appeal_v2 q where (q.owner_uid=$1 and q.player_id=$2 and q.status in ('approved','rejected')) or ($3 and q.status in ('pending','reviewing') and q.owner_uid<>$1)$q$ into normalized_events using who,viewer_player,is_manager;
 end if;
 -- Optional during fixture-only QA; the release plan must install the normalized notice adapter.
 if to_regprocedure('league_experience.normalized_match_notice_items(uuid,boolean)') is not null then
  execute 'select league_experience.normalized_match_notice_items($1,$2)' into operational_events using who,pref.review;
 end if;
 with potential(event_key,kind,created) as (
   select 'review:'||r.id||':'||r.status,'review',r.updated_at from league_review.requests r
     where pref.review and r.actor=who and r.status in ('approved','rejected')
   union all select 'appeal:'||r.id||':'||r.status,'appeal',r.updated_at from league_ops.referee_appeals r
     where pref.review and r.owner=who and r.player_id=viewer_player and r.status in ('approved','rejected')
   union all select 'managerreview:'||r.id||':'||r.status,'manager_review',r.updated_at from league_review.requests r
     where pref.review and is_manager and r.status in ('registered','reviewing')
   union all select 'managerappeal:'||r.id||':'||r.status,'manager_appeal',r.updated_at from league_ops.referee_appeals r
     where pref.review and is_manager and r.status in ('pending','reviewing')
   union all select x->>'id',x->>'kind',(x->>'created')::timestamptz from jsonb_array_elements(normalized_events) x
   union all select x->>'id',x->>'kind',(x->>'created')::timestamptz from jsonb_array_elements(operational_events) x
   union all select 'contract:'||(item->>'alert_key'),'contract',c.created_at
     from jsonb_array_elements(league_season2_accounts.contract_projection(current_snapshot,viewer_player,null,today)) item
     join league_contracts.contracts c on c.id::text=item->>'id'
     where pref.contract_days>0 and viewer_player is not null and viewer_team is not null
     and core->>'current'='true' and season_status in ('active','paused') and sid=current_snapshot#>>'{league,meta,seasonId}'
     and item->>'season_id'=sid and item->>'effective_status'='expiring' and item->>'alert_key' is not null and (item->>'days_remaining')::integer between 1 and pref.contract_days
 ), limited as (select * from potential where created is not null order by created desc,event_key limit 100)
 select coalesce(jsonb_agg(jsonb_build_object('id',p.event_key,'kind',p.kind,'createdAt',p.created,
 'read',s.event_key is not null or (p.kind='contract' and exists(select 1 from league_season2_accounts.alert_receipts r where r.viewer=who and r.alert_key=substring(p.event_key from 10)))) order by p.created desc,p.event_key),'[]'::jsonb)
 into items from limited p left join league_experience.seen s on s.uid=who and s.event_key=p.event_key;
 -- Generic metadata only; never return appeal body, decision, identity, team or contract terms.
 return jsonb_build_object('settings',settings,'items',items);
end $$;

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
   if requested like 'contract:%' then insert into league_season2_accounts.alert_receipts(viewer,alert_key) values(who,substring(requested from 10)) on conflict do nothing;end if;
 else raise exception 'invalid operation' using errcode='22023';end if;
 return league_experience.notice_feed();
end $$;

revoke all on function league_experience.notice_feed(),league_experience.notice_action(text,jsonb) from public,anon,authenticated;
grant execute on function league_experience.notice_action(text,jsonb) to authenticated;
