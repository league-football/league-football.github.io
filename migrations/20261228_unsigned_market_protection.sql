begin;
create or replace function league_contracts.unsigned_listing_locked_v1(pid text,seller_arg text)
returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from league_seasons.current_pointer ptr join league_seasons.season_registry sr using(season_id)
 where ptr.singleton and sr.status='active' and not exists(select 1 from league_contracts.contracts c where c.season_id=ptr.season_id and c.player_id=pid and c.team=seller_arg and c.status='signed'
 and c.start_date <= (now() at time zone 'Asia/Tehran')::date and (c.end_date is null or c.end_date>(now() at time zone 'Asia/Tehran')::date)))
$$;
revoke all on function league_contracts.unsigned_listing_locked_v1(text,text) from public,anon,authenticated;
create or replace function league_contracts.primary_listing_manager_v1()
returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select coalesce(league_seasons.core_manager(),false) and exists(select 1 from league_contracts.approval_settings a where a.singleton and a.primary_user=auth.uid())
$$;
revoke all on function league_contracts.primary_listing_manager_v1() from public,anon,authenticated;
CREATE OR REPLACE FUNCTION league_market.act_market(action text, player_id_arg text DEFAULT NULL::text, request_id_arg uuid DEFAULT NULL::uuid, confirm_player boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare s jsonb;
begin perform league_seasons.market_normalized_session_guard_v2(true);
 if action='unlist' then
  perform 1 from league_private.snapshot where id=1 for update;
  if exists(select 1 from league_market.listings l where l.player_id=player_id_arg and league_contracts.unsigned_listing_locked_v1(l.player_id,l.seller)) and not league_contracts.primary_listing_manager_v1() then
   raise exception 'بازیکن بدون قرارداد فقط با اجازه مدیر اول از لیست فروش خارج می‌شود.' using errcode='42501';
  end if;
 end if;
 if action in ('list','inquire') then select state into s from league_private.snapshot where id=1 for update;perform league_seasons.market_require_quote_v2(s,player_id_arg,null,null,null);end if;
 return league_market.act_market_legacy_v1(action,player_id_arg,request_id_arg,confirm_player);end $function$
;
CREATE OR REPLACE FUNCTION league_market.view_market()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare s jsonb;out jsonb;pid text;v jsonb;rows jsonb:='{}';active boolean:=false;
begin
 perform league_seasons.market_normalized_session_guard_v2(false);
 out:=league_market.view_market_legacy_v1();
 select state into s from league_private.snapshot where id=1;
 if out->'published'='true'::jsonb then
  for pid in select x->>'id' from jsonb_array_elements(coalesce(s#>'{league,players}','[]')) x loop
   v:=league_seasons.market_dynamic_value_v2(s,pid);
   if v->'active'='true'::jsonb then active:=true;rows:=rows||jsonb_build_object(pid,jsonb_build_object('tier',v->'tier','revision',v->'revision'));end if;
  end loop;
 end if;
 out:=out||jsonb_build_object('managed_listings',coalesce((select jsonb_agg(x.order_row||jsonb_build_object('can_remove',not league_contracts.unsigned_listing_locked_v1(x.order_row->>'player_id',x.order_row->>'seller') or league_contracts.primary_listing_manager_v1()) order by x.n) from jsonb_array_elements(coalesce(out->'managed_listings','[]')) with ordinality as x(order_row,n)),'[]'::jsonb));
 if out->'published'='true'::jsonb then
  out:=out||jsonb_build_object('contract_sale_closed',coalesce((select jsonb_agg(distinct e.player_id) from league_market.events e where e.event='contract_approved_unlisted' and not exists(select 1 from league_market.listings l where l.player_id=e.player_id) and not league_contracts.unsigned_listing_locked_v1(e.player_id,e.seller) and exists(select 1 from league_seasons.current_pointer ptr join league_seasons.season_registry sr using(season_id) join league_seasons.season_roster r on r.season_id=ptr.season_id and r.player_id=e.player_id join league_seasons.season_teams t on t.season_id=r.season_id and t.team_id=r.team_id and t.name=e.seller where ptr.singleton and sr.status='active')),'[]'::jsonb));
 end if;
 return out||jsonb_build_object('performance_value_active',active,'performance_value_season',s#>>'{league,meta,seasonId}','performance_values',rows);
end $function$
;
-- Restore only the initial automatic sale listings of team 8/3 removed by its captain after cutoff; preserve subsequent authorized manager decisions.
do $restore$
declare s jsonb; sid text; actor_uid uuid; x record; p jsonb; tier numeric;
begin
 select state into s from league_private.snapshot where id=1 for update;
 select season_id into sid from league_seasons.current_pointer where singleton for update;
 if sid is distinct from '1405-2' or s#>>'{league,meta,seasonId}' is distinct from sid then raise exception 'Unexpected season'; end if;
 select a.primary_user into actor_uid from league_contracts.approval_settings a join auth.users u on u.id=a.primary_user where a.singleton and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and coalesce(u.raw_app_meta_data->>'league_admin','false')='true';
 if actor_uid is null then raise exception 'Primary manager unavailable';end if;
 for x in select o.player_id,o.team,t.captain_id from league_contracts.initial_setup_outcome_v1 o join league_seasons.season_teams t on t.season_id=o.season_id and t.name=o.team join league_seasons.season_roster r on r.season_id=t.season_id and r.team_id=t.team_id and r.player_id=o.player_id
 cross join lateral (select e.event,e.actor_role,e.actor_team,e.created_at from league_market.events e where e.player_id=o.player_id and e.event in ('unlisted','listed','sold_elsewhere','completed','auto_listing_restored') order by e.id desc limit 1) last_event
 where o.season_id=sid and o.team='۸/۳' and o.outcome in ('listed','already_listed') and last_event.event='unlisted' and last_event.actor_role='captain' and last_event.actor_team=o.team and last_event.created_at>='2026-12-27 20:30:00+00' and last_event.created_at<'2026-12-27 20:34:00+00'
 and o.player_id is distinct from t.captain_id and not exists(select 1 from league_market.listings l where l.player_id=o.player_id) and league_contracts.unsigned_listing_locked_v1(o.player_id,o.team) order by o.player_id loop
  p:=league_seasons.market_dynamic_player_v2(s,x.player_id);
  if p is null or p->>'team' is distinct from x.team or not league_market.eligible(s,p) or not coalesce(p->>'price'~'^[1-6]$',false) then continue;end if;
  tier:=(p->>'price')::numeric;
  insert into league_market.listings(player_id,seller,price,actor) values(x.player_id,x.team,tier,actor_uid) on conflict do nothing;
  if found then insert into league_market.events(actor,actor_role,actor_team,event,player_id,seller,price) values(actor_uid,'system',null,'auto_listing_restored',x.player_id,x.team,tier);end if;
 end loop;
end
$restore$;
commit;