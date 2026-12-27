-- Allow same-team contracts after initial cutover; retain market gate and automatic listing deadline.
begin;
CREATE OR REPLACE FUNCTION league_contracts.guard_initial_setup_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare cutoff timestamptz; sid text; team_cutoff timestamptz;
begin
 select ptr.season_id,w.cutoff_at into sid,cutoff from league_seasons.current_pointer ptr join league_contracts.initial_setup_window_v1 w using(season_id) join league_seasons.season_registry sr using(season_id) where ptr.singleton and sr.status='active';
 if cutoff is null then return new;end if;
 if tg_table_schema='league_market' then
  if clock_timestamp()<cutoff then
   if tg_op='INSERT' then raise exception 'نقل‌وانتقالات از ساعت ۰۰:۰۰ پس از پایان مهلت قراردادها آغاز می‌شود.' using errcode='22023';end if;
   if tg_table_name='requests' then
    if new.status in ('seller_pending','admin_pending','approved','completed') and old.status is distinct from new.status then raise exception 'مهلت نقل‌وانتقالات هنوز آغاز نشده است.' using errcode='22023';end if;
   end if;
  end if;
  return new;
 end if;
 if new.season_id is distinct from sid then return new;end if;
 select e.cutoff_at into team_cutoff from league_contracts.initial_setup_team_exception_v1 e
 join league_seasons.season_teams t on t.season_id=e.season_id and t.team_id=e.team_id
 where e.season_id=sid and t.name=new.team;
 if clock_timestamp()<coalesce(team_cutoff,cutoff) then return new;end if;
 if tg_table_name='offers' and tg_op='UPDATE' and new.status<>'approved' then return new;end if;
 -- Closing the setup phase does not make an owned player ineligible for a new contract.
 -- Finish automatic cutover first; normal authorization and recorded consents remain required.
 if not league_contracts.apply_setup_cutover_v1() then raise exception 'وضعیت مهلت قراردادها در حال بررسی است.' using errcode='PT409';end if;
 return new;
end $function$;
create function league_contracts.unlist_on_contract_approval_v1() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare sid text; team_name text; c league_contracts.contracts%rowtype;
 l league_market.listings%rowtype; r league_market.requests%rowtype; actor_uid uuid:=auth.uid();
begin
 if new.status<>'approved' or old.status<>'pending' or new.kind<>'contract' then return new;end if;
 select p.season_id into sid from league_seasons.current_pointer p join league_seasons.season_registry sr using(season_id) where p.singleton and sr.status='active';
 if new.season_id is distinct from sid then return new;end if;
 if not league_seasons.core_manager() then raise exception 'Verified manager required' using errcode='42501';end if;
 select t.name into team_name from league_seasons.season_roster roster join league_seasons.season_teams t on t.season_id=roster.season_id and t.team_id=roster.team_id where roster.season_id=sid and roster.player_id=new.player_id;
 if team_name is distinct from new.team then raise exception 'Current team changed' using errcode='PT409';end if;
 select * into c from league_contracts.contracts x where x.season_id=sid and x.player_id=new.player_id and x.team=new.team and x.status='signed' and x.id is distinct from new.base_id and x.created_at>=new.created_at;
 if not found then raise exception 'New signed contract required' using errcode='PT409';end if;
 -- Real approval and signatures are recorded by the existing dispatcher before this trigger.
 -- No roster, price, budget or contract update here.
 delete from league_market.listings where player_id=new.player_id and seller=new.team returning * into l;
 if found then
  insert into league_market.events(actor,actor_role,actor_team,event,player_id,seller,price) values(actor_uid,'admin',new.team,'contract_approved_unlisted',new.player_id,l.seller,l.price);
 end if;
 for r in update league_market.requests set status='cancelled',updated_at=now()
  where player_id=new.player_id and seller=new.team and status in('seller_pending','admin_pending')
  and (kind='normal' or (kind='release_clause' and contract_id is distinct from c.id)) returning * loop
  insert into league_market.events(request_id,actor,actor_role,actor_team,event,player_id,buyer,seller,price)
   values(r.id,actor_uid,'admin',new.team,case when r.kind='normal' then 'listing_removed' else 'contract_changed' end,r.player_id,r.buyer,r.seller,r.price);
 end loop;
 return new;
end $$;
revoke all on function league_contracts.unlist_on_contract_approval_v1() from public,anon,authenticated,service_role;
create trigger contract_approval_unlist_v1 after update of status on league_contracts.offers
 for each row execute function league_contracts.unlist_on_contract_approval_v1();
CREATE OR REPLACE FUNCTION league_contracts.act(action text, payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare who uuid:=auth.uid(); sid text; st text; s jsonb; policy jsonb; cap_id text; cap text; actor_manager boolean; player_id_arg text; player_team_id text; team_name_arg text; o league_contracts.offers%rowtype; r jsonb; pending_before_cutover boolean:=false; d date:=league_contracts.day_now();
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
 -- Run due cutover before selecting an offer, never while a signed insert is in progress.
 if action in ('offer','offer_clause','sign_once','sign_clause_once','approve')
  and (action<>'approve' or actor_manager)
  and exists(select 1 from league_contracts.initial_setup_window_v1 w where w.season_id=sid and w.cutoff_at<=clock_timestamp()) then
  if action='approve' then
   select exists(select 1 from league_contracts.offers x where x.id=(payload->>'offer')::uuid and x.season_id=sid and x.status='pending') into pending_before_cutover;
  end if;
  if not league_contracts.apply_setup_cutover_v1() then raise exception 'وضعیت مهلت قراردادها در حال بررسی است.' using errcode='PT409';end if;
  if pending_before_cutover and not exists(select 1 from league_contracts.offers x where x.id=(payload->>'offer')::uuid and x.season_id=sid and x.status='pending') then
   -- Commit the due phase that correctly cancelled the old initial offer; caller may submit a new offer.
   return jsonb_build_object('ok',false,'message','پیشنهاد اولیه با پایان مهلت لغو شد؛ پیشنهاد جدید ثبت کنید.');
  end if;
 end if;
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
end $function$;
commit;

