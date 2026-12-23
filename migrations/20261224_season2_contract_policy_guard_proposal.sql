-- PROPOSAL ONLY; after normalized core, roster and market-session adapters.
-- Preserve the actual legacy contract engine (calendar, approved history,
-- atomic offers, prior primary manager/8-2 exception) until a new season is
-- independently certified. New season policies must be explicitly approved;
-- never infer one-step authority from a team name or from team count.
begin;
-- Canonical policy validator lives in the updated core migration and is used
-- by the readiness/activation gate as well as contract execution.
revoke all on function league_seasons.contract_policy_v2(text),league_seasons.contract_policy_shape_valid(jsonb) from public,anon,authenticated,service_role;
create function league_seasons.contract_active_guard_v2(require_identity boolean) returns void
language plpgsql stable security definer set search_path=pg_catalog as $$
declare who uuid:=auth.uid();
begin
 if who is null then if require_identity then raise exception 'Verified active account required' using errcode='42501';end if;
 elsif league_player_v1.active_uid() is distinct from who then raise exception 'Verified active account required' using errcode='42501';end if;
end $$;
revoke all on function league_seasons.contract_active_guard_v2(boolean) from public,anon,authenticated,service_role;

alter function league_contracts.act(text,jsonb) rename to act_legacy_v1;
alter function league_contracts.get_view() rename to get_view_legacy_v1;
alter function league_contracts.durations(jsonb) rename to durations_legacy_v1;
alter function league_contracts.is_primary(boolean) rename to is_primary_legacy_v1;
revoke all on function league_contracts.act_legacy_v1(text,jsonb),league_contracts.get_view_legacy_v1(),league_contracts.durations_legacy_v1(jsonb),league_contracts.is_primary_legacy_v1(boolean) from public,anon,authenticated,service_role;

create function league_contracts.durations(s jsonb) returns text[]
language plpgsql stable security definer set search_path=pg_catalog as $$
declare sid text:=league_contracts.sid(s); policy jsonb;
begin
 if not exists(select 1 from league_seasons.season_registry where season_id=sid) then return league_contracts.durations_legacy_v1(s);end if;
 policy:=league_seasons.contract_policy_v2(sid);
 if policy is null then return array[]::text[];end if;
 return array(select value from jsonb_array_elements_text(policy->'durations') with ordinality q(value,ord) order by ord);
end $$;

-- Also used by the existing market release-clause approval. Both real managers
-- are equal only when an explicit normalized season policy is approved.
create function league_contracts.is_primary(adm boolean) returns boolean
language plpgsql stable security definer set search_path=pg_catalog as $$
declare sid text;
begin
 if not coalesce(adm,false) or auth.uid() is null or league_player_v1.active_uid() is distinct from auth.uid() then return false;end if;
 select season_id into sid from league_seasons.current_pointer where singleton;
 if not found then return league_contracts.is_primary_legacy_v1(adm);end if;
 return league_seasons.core_manager() and league_seasons.contract_policy_v2(sid) is not null;
end $$;

create function league_contracts.act(action text,payload jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare who uuid:=auth.uid(); sid text; st text; s jsonb; policy jsonb; cap_id text; cap text; actor_manager boolean; player_id_arg text; player_team_id text; team_name_arg text; o league_contracts.offers%rowtype; r jsonb; d date:=league_contracts.day_now();
begin
 perform league_seasons.contract_active_guard_v2(true);
 -- No normalized season: preserve the entire existing authorized 1405 path.
 if not exists(select 1 from league_seasons.current_pointer where singleton) then return league_contracts.act_legacy_v1(action,payload);end if;
 if jsonb_typeof(payload) is distinct from 'object' or pg_column_size(payload)>4096 or action not in ('offer','offer_clause','approve','reject','cancel','terminate','plan','close','sign_once','sign_clause_once') then raise exception 'Invalid normalized contract operation' using errcode='22023';end if;
 select state into s from league_private.snapshot where id=1 for update;
 select p.season_id,r.status into sid,st from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton for update of p;
 if not found or league_contracts.sid(s) is distinct from sid then raise exception 'Normalized contract season out of sync' using errcode='PT409';end if;
 if st<>'active' then raise exception 'Contract mutation requires active normalized season' using errcode='22023';end if;
 policy:=league_seasons.contract_policy_v2(sid);if policy is null then raise exception 'Explicit approved normalized contract policy required' using errcode='42501';end if;
 actor_manager:=league_seasons.core_manager();
 cap_id:=league_seasons.match_captain_team_v2(sid,who);
 select name into cap from league_seasons.season_teams where season_id=sid and team_id=cap_id;
 if not actor_manager and cap_id is null then raise exception 'Verified manager or stable team captain required' using errcode='42501';end if;
 if not actor_manager and coalesce(s->>'publishPlayers','false')<>'true' then raise exception 'Player profiles not published' using errcode='42501';end if;
 if action in ('offer','offer_clause','sign_once','sign_clause_once','terminate') then
  player_id_arg:=payload->>'player';
  select t.team_id,t.name into player_team_id,team_name_arg from league_seasons.season_roster r join league_seasons.season_teams t on t.season_id=r.season_id and t.team_id=r.team_id where r.season_id=sid and r.player_id=player_id_arg;
  if player_team_id is null or (league_market.player(s,player_id_arg)->>'team') is distinct from team_name_arg then raise exception 'Player outside verified current season roster' using errcode='22023';end if;
  if not actor_manager and cap_id is distinct from player_team_id then raise exception 'Captain of same team required' using errcode='42501';end if;
 elsif action in ('approve','reject','cancel') then
  select * into o from league_contracts.offers where id=(payload->>'offer')::uuid and season_id=sid and status='pending' for update;
  if not found then raise exception 'Pending offer outside current season' using errcode='22023';end if;
  select team_id into player_team_id from league_seasons.season_teams where season_id=sid and name=o.team;
  if player_team_id is null then raise exception 'Offer team not in current season' using errcode='22023';end if;
  if action='approve' and not exists(select 1 from league_seasons.season_roster r where r.season_id=sid and r.player_id=o.player_id and r.team_id=player_team_id) then raise exception 'Offer player roster changed' using errcode='PT409';end if;
  if action='cancel' and not actor_manager and cap_id is distinct from player_team_id then raise exception 'Captain of same team required' using errcode='42501';end if;
 end if;
 if action in ('approve','reject','terminate','plan','close','sign_once','sign_clause_once') and not actor_manager then raise exception 'Verified manager required' using errcode='42501';end if;
 if action in ('sign_once','sign_clause_once') then
  -- Preserve the existing two-consent one-transaction operation, but only for
  -- the explicitly approved stable team and its actual verified manager/captain.
  if cap_id is distinct from player_team_id or not policy->'oneStepTeamIds' @> jsonb_build_array(cap_id) then raise exception 'One-step contract not approved for this stable team' using errcode='42501';end if;
  if payload->'player_consent' is distinct from 'true'::jsonb or payload->'captain_consent' is distinct from 'true'::jsonb then raise exception 'Two recorded consents required' using errcode='22023';end if;
  r:=league_contracts.dispatch_v52(s,d,true,cap,true,case when action='sign_once' then 'offer' else 'offer_clause' end,payload);
  return league_contracts.dispatch_v52(s,d,true,cap,true,'approve',jsonb_build_object('offer',r->>'id','player_consent',true,'captain_consent',true));
 end if;
 -- Reuse actual installed contract dispatcher and action_inner; no rewrite of
 -- calendar, release-clause approval, consent or existing revision logic.
 return league_contracts.dispatch_v52(s,d,actor_manager,cap,actor_manager,action,payload);
end $$;

create function league_contracts.get_view() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog as $$
declare who uuid:=auth.uid(); sid text; st text; data jsonb; policy jsonb; cap_id text; cap text; actor_manager boolean; filtered_offers jsonb;
begin
 perform league_seasons.contract_active_guard_v2(false);
 data:=league_contracts.get_view_legacy_v1();
 select p.season_id,r.status into sid,st from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton;
 if not found then return data;end if;
 policy:=league_seasons.contract_policy_v2(sid);actor_manager:=league_seasons.core_manager();
 if who is not null then cap_id:=league_seasons.match_captain_team_v2(sid,who);end if;
 select name into cap from league_seasons.season_teams where season_id=sid and team_id=cap_id;
 select coalesce(jsonb_agg(o),'[]') into filtered_offers from jsonb_array_elements(coalesce(data->'offers','[]')) o where actor_manager or (cap_id is not null and o->>'team'=cap);
 return data||jsonb_build_object('admin',actor_manager,'captain',case when data->>'captain' is not null then cap end,'can_approve',actor_manager and policy is not null and st='active','one_step',actor_manager and cap_id is not null and policy is not null and st='active' and policy->'oneStepTeamIds' @> jsonb_build_array(cap_id),'offers',filtered_offers,'policy_required',policy is null,'normalized_contract_policy',policy is not null);
end $$;
revoke all on function league_contracts.act(text,jsonb),league_contracts.get_view(),league_contracts.durations(jsonb),league_contracts.is_primary(boolean) from public,anon,authenticated,service_role;
grant execute on function league_contracts.act(text,jsonb) to authenticated;
grant execute on function league_contracts.get_view() to anon,authenticated;
create or replace function public.league_contracts_action(action text,payload jsonb) returns jsonb language sql security invoker set search_path=pg_catalog as $$select league_contracts.act(action,payload)$$;
create or replace function public.league_contracts_view() returns jsonb language sql stable security invoker set search_path=pg_catalog as $$select league_contracts.get_view()$$;
revoke all on function public.league_contracts_action(text,jsonb),public.league_contracts_view() from public,anon,authenticated,service_role;
grant execute on function public.league_contracts_action(text,jsonb) to authenticated;
grant execute on function public.league_contracts_view() to anon,authenticated;

-- New normalized release-clause purchase requests must not be initiated before
-- the corresponding manager policy is approved. Ordinary market actions retain
-- their preexisting behavior and exact signatures.
create or replace function league_market.act_market(action text,player_id_arg text default null,request_id_arg uuid default null,confirm_player boolean default false) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare sid text;
begin
 perform league_seasons.market_normalized_session_guard_v2(true);
 select season_id into sid from league_seasons.current_pointer where singleton;
 if found and action='activate_clause' and league_seasons.contract_policy_v2(sid) is null then raise exception 'Explicit approved normalized contract policy required' using errcode='42501';end if;
 return league_market.act_market_legacy_v1(action,player_id_arg,request_id_arg,confirm_player);
end $$;
revoke all on function league_market.act_market(text,text,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function league_market.act_market(text,text,uuid,boolean) to authenticated;

-- Historical private archive payload is never available to a revoked/stale
-- session, irrespective of the selected season. Active authorized managers
-- still receive exactly the previously supported private payload.
create or replace function league_seasons.season_private(id_arg text) returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare output jsonb;
begin
 if not league_seasons.core_manager() then raise exception 'Verified active manager required' using errcode='42501';end if;
 select payload into output from league_seasons.archives where season_id=id_arg;return output;
end $$;
create or replace function public.league_season_private(id_arg text) returns jsonb language sql stable security invoker set search_path=pg_catalog as $$select league_seasons.season_private(id_arg)$$;
revoke all on function league_seasons.season_private(text),public.league_season_private(text) from public,anon,authenticated,service_role;
grant execute on function league_seasons.season_private(text),public.league_season_private(text) to authenticated;
notify pgrst,'reload schema';
commit;
