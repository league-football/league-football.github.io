-- Additive proposal; apply only after reviewed performance projection. No data writes.
begin;
create function league_seasons.market_dynamic_value_v2(s jsonb,pid text) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog as $$
declare sid text:=s#>>'{league,meta,seasonId}';v jsonb;
begin
 if not exists(select 1 from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton and p.season_id=sid and r.status='active') then return jsonb_build_object('active',false);end if;
 v:=league_seasons.performance_market_value_v2(sid,pid);
 if v is null then raise exception 'Performance price policy state unavailable' using errcode='PT409';end if;
 if v->'active'='true'::jsonb then
  if jsonb_typeof(v->'tier')='number' and v->>'tier'~'^[1-6]$' and nullif(v->>'revision','') is not null then return v;end if;
  return jsonb_build_object('active',true,'tier',null,'revision',null);
 end if;
 if v->'active' is distinct from 'false'::jsonb then raise exception 'Performance price policy state unavailable' using errcode='PT409';end if;
 return v;
end $$;
create function league_seasons.market_dynamic_player_v2(s jsonb,pid text) returns jsonb
language plpgsql stable set search_path=pg_catalog as $$
declare p jsonb:=league_market.player(s,pid);v jsonb;
begin if p is null then return null;end if;v:=league_seasons.market_dynamic_value_v2(s,pid);
 if v->'active'='true'::jsonb then return p||jsonb_build_object('price',v->'tier');end if;return p;end $$;
-- Pending normal offers are fixed-price quotes. Seller/listing ownership and
-- original quote amount still have to match (legacy checks stay in place).
create function league_seasons.market_pending_player_v2(s jsonb,pid text,amount numeric) returns jsonb
language plpgsql stable set search_path=pg_catalog as $$
declare p jsonb:=league_market.player(s,pid);
begin if p is null then return null;end if;
 if exists(select 1 from league_seasons.current_pointer ptr where ptr.singleton and ptr.season_id=s#>>'{league,meta,seasonId}') then return p||jsonb_build_object('price',amount);end if;return p;end $$;
create function league_seasons.market_require_quote_v2(s jsonb,pid text,season_arg text,tier_arg integer,revision_arg text) returns void
language plpgsql stable set search_path=pg_catalog as $$
declare v jsonb:=league_seasons.market_dynamic_value_v2(s,pid);
begin
 if v->'active'='true'::jsonb then
  if s#>>'{league,meta,seasonId}' is distinct from season_arg or tier_arg is null or tier_arg not between 1 and 6 or v->>'tier' is distinct from tier_arg::text or v->>'revision' is distinct from revision_arg or revision_arg is null then raise exception 'Market price changed or is not verified; refresh and confirm a new quote' using errcode='PT409';end if;
 elsif season_arg is not null or tier_arg is not null or revision_arg is not null then raise exception 'Market price policy changed; refresh' using errcode='PT409';
 end if;
end $$;
-- Patch only known exact source locations of reviewed installed legacy routines.
-- Unrecognized production source aborts the whole migration.
do $$
declare src text; marker text; replacement text;
begin
 select pg_get_functiondef('league_market.act_market_legacy_v1(text,text,uuid,boolean)'::regprocedure) into src;
 marker:='p:=league_market.player(s,player_id_arg);'||chr(10)||'  select * into l from league_market.listings where player_id=player_id_arg;';
 replacement:='p:=case when action in (''list'',''inquire'') then league_seasons.market_dynamic_player_v2(s,player_id_arg) else league_market.player(s,player_id_arg) end;'||chr(10)||'  select * into l from league_market.listings where player_id=player_id_arg;';
 if (length(src)-length(replace(src,marker,'')))/length(marker)<>1 then raise exception 'Market source mismatch: new list/inquire';end if;src:=replace(src,marker,replacement);
 marker:='p:=league_market.player(s,r.player_id);';
 replacement:='p:=case when r.kind=''normal'' then league_seasons.market_pending_player_v2(s,r.player_id,r.price) else league_market.player(s,r.player_id) end;';
 if (length(src)-length(replace(src,marker,'')))/length(marker)<>2 then raise exception 'Market source mismatch: pending quote';end if;src:=replace(src,marker,replacement);execute src;
 select pg_get_functiondef('league_market.view_market_legacy_v1()'::regprocedure) into src;
 marker:='cross join lateral (select league_market.player(s,l.player_id) p) z';
 replacement:='cross join lateral (select league_seasons.market_dynamic_player_v2(s,l.player_id) p) z';
 if (length(src)-length(replace(src,marker,'')))/length(marker)<>2 then raise exception 'Market source mismatch: listing view';end if;src:=replace(src,marker,replacement);
 marker:='league_market.eligible(s,league_market.player(s,r.player_id))';replacement:='league_market.eligible(s,league_seasons.market_pending_player_v2(s,r.player_id,r.price))';
 if (length(src)-length(replace(src,marker,'')))/length(marker)<>1 then raise exception 'Market source mismatch: pending view eligibility';end if;src:=replace(src,marker,replacement);
 marker:='league_market.num(league_market.player(s,r.player_id)->>''price'')=r.price';replacement:='league_market.num(league_seasons.market_pending_player_v2(s,r.player_id,r.price)->>''price'')=r.price';
 if (length(src)-length(replace(src,marker,'')))/length(marker)<>1 then raise exception 'Market source mismatch: pending view quote';end if;src:=replace(src,marker,replacement);execute src;
 select pg_get_functiondef('league_market.captain_sale_legacy_v1(text,text,boolean)'::regprocedure) into src;
 marker:='return league_market.act_market(''list'',player_id_arg,null,false);';replacement:='return league_market.act_market_legacy_v1(''list'',player_id_arg,null,false);';
 if (length(src)-length(replace(src,marker,'')))/length(marker)<>1 then raise exception 'Market source mismatch: captain sale';end if;execute replace(src,marker,replacement);
end $$;
-- Old clients may never silently accept a changed current market quote.
create or replace function league_market.act_market(action text,player_id_arg text default null,request_id_arg uuid default null,confirm_player boolean default false) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare s jsonb;
begin perform league_seasons.market_normalized_session_guard_v2(true);
 if action in ('list','inquire') then select state into s from league_private.snapshot where id=1 for update;perform league_seasons.market_require_quote_v2(s,player_id_arg,null,null,null);end if;
 return league_market.act_market_legacy_v1(action,player_id_arg,request_id_arg,confirm_player);end $$;
create or replace function league_market.captain_sale(player_id_arg text,successor_id_arg text,consent_arg boolean) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare s jsonb;
begin perform league_seasons.market_normalized_session_guard_v2(true);select state into s from league_private.snapshot where id=1 for update;
 perform league_seasons.market_require_quote_v2(s,player_id_arg,null,null,null);return league_market.captain_sale_legacy_v1(player_id_arg,successor_id_arg,consent_arg);end $$;
create function public.league_market_quoted_action_v2(action text,player_id_arg text,season_arg text,tier_arg integer,revision_arg text,successor_arg text default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare s jsonb;
begin
 perform league_seasons.market_normalized_session_guard_v2(true);
 if action not in ('list','inquire') or auth.uid() is null or league_player_v1.active_uid() is distinct from auth.uid() then raise exception 'Active authorized market account required' using errcode='42501';end if;
 select state into s from league_private.snapshot where id=1 for update;
 -- Performance writes and match updates must serialize with this pointer lock.
 perform 1 from league_seasons.current_pointer where singleton for update;
 perform pg_advisory_xact_lock(hashtextextended('monthly:'||coalesce(s#>>'{league,meta,seasonId}',''),0));
 perform league_seasons.market_require_quote_v2(s,player_id_arg,season_arg,tier_arg,revision_arg);
 if successor_arg is not null then
  if action<>'list' then raise exception 'Invalid successor quote' using errcode='22023';end if;
  return league_market.captain_sale_legacy_v1(player_id_arg,successor_arg,true);
 end if;
 return league_market.act_market_legacy_v1(action,player_id_arg,null,false);
end $$;
-- The existing view already enforces identity/privacy. Add only tiers for
-- visible stable players, never raw review data, baseline inputs or historical valuations.
create or replace function league_market.view_market() returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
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
 return out||jsonb_build_object('performance_value_active',active,'performance_value_season',s#>>'{league,meta,seasonId}','performance_values',rows);
end $$;
revoke all on function league_seasons.market_dynamic_value_v2(jsonb,text),league_seasons.market_dynamic_player_v2(jsonb,text),league_seasons.market_pending_player_v2(jsonb,text,numeric),league_seasons.market_require_quote_v2(jsonb,text,text,integer,text),public.league_market_quoted_action_v2(text,text,text,integer,text,text) from public,anon,authenticated,service_role;
grant execute on function public.league_market_quoted_action_v2(text,text,text,integer,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
