CREATE OR REPLACE FUNCTION league_seasons.market_snapshot_sync_v2()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare sid text; st text; who uuid; manager boolean; activation boolean; old_r jsonb; new_r jsonb; old_t jsonb; new_t jsonb; actual_r jsonb; changed_roster boolean; changed_budget boolean; changed_captain boolean; p text; t text; v jsonb; before_v jsonb; after_v jsonb; old_id text; new_id text; new_uid uuid; old_uid uuid; team_name_arg text; current_amount numeric; prev_record jsonb; next_record jsonb; lineup record;
begin
 select ptr.season_id,r.status into sid,st from league_seasons.current_pointer ptr join league_seasons.season_registry r using(season_id) where ptr.singleton for update of ptr;
 if not found then return new;end if; -- Existing season untouched.
 if new.state#>>'{league,meta,seasonId}' is distinct from sid then raise exception 'Normalized market season mismatch';end if;
 activation:=old.state#>>'{league,meta,seasonId}' is distinct from sid;
 new_r:=league_seasons.market_snapshot_roster_v2(sid,new.state);
 new_t:=league_seasons.market_snapshot_teams_v2(sid,new.state,new_r);
 select coalesce(jsonb_object_agg(x.player_id,x.team_id),'{}') into actual_r from league_seasons.season_roster x where x.season_id=sid;
 if activation then
  who:=league_player_v1.active_uid();
  if who is null or not league_seasons.core_manager() then raise exception 'Verified manager activation required' using errcode='42501';end if;
  if (select coalesce(jsonb_object_agg(k,value),'{}') from jsonb_each(new_r) e(k,value) where value<>'null'::jsonb) is distinct from actual_r then raise exception 'Certified effective roster differs from stable roster';end if;
  for t,v in select key,value from jsonb_each(new_t) loop
   select x.captain_id,x.name,x.initial_budget into old_id,team_name_arg,current_amount from league_seasons.season_teams x where x.season_id=sid and x.team_id=t;
   if v->>'captainId' is distinct from old_id or (v->>'budget')::numeric is distinct from current_amount or not exists(select 1 from league_seasons.season_initial_ledger x where x.season_id=sid and x.team_id=t and x.kind='budget' and x.amount=current_amount) then raise exception 'Certified captain or official budget mismatch';end if;
   if not league_seasons.captain_role_valid_v3(sid,t,old_id,team_name_arg) then raise exception 'Certified captain role mapping invalid (verified or pending required)';end if;
   insert into league_seasons.season_current_budget_v2 values(sid,t,current_amount,new.revision);
   insert into league_seasons.season_market_history_v2(season_id,snapshot_revision,kind,entity_id,actor,old_value,new_value) values(sid,new.revision,'budget',t,who,null,to_jsonb(current_amount)),(sid,new.revision,'captain',t,who,null,to_jsonb(old_id));
  end loop;
  insert into league_seasons.season_market_history_v2(season_id,snapshot_revision,kind,entity_id,actor,old_value,new_value) select sid,new.revision,'roster',key,who,null,value from jsonb_each(new_r);
  return new;
 end if;
 old_r:=league_seasons.market_snapshot_roster_v2(sid,old.state);
 old_t:=league_seasons.market_snapshot_teams_v2(sid,old.state,old_r);
 if (select coalesce(jsonb_object_agg(k,value),'{}') from jsonb_each(old_r) e(k,value) where value<>'null'::jsonb) is distinct from actual_r then raise exception 'Existing normalized roster differs from official snapshot' using errcode='PT409';end if;
 -- A stable account/player cannot disappear via a market snapshot write.
 if exists(select 1 from jsonb_object_keys(old_r) k(player_key) where not(new_r?k.player_key)) then raise exception 'Stable player removal requires separate reviewed archival flow' using errcode='22023';end if;
 changed_roster:=old_r is distinct from new_r;
 changed_budget:=exists(select 1 from jsonb_each(new_t) e where e.value->'budget' is distinct from old_t->e.key->'budget');
 changed_captain:=exists(select 1 from jsonb_each(new_t) e where e.value->'captainId' is distinct from old_t->e.key->'captainId');
 -- Unrelated news/profile changes do not perform market mutations.
 if not changed_roster and not changed_budget and not changed_captain then return new;end if;
 if st<>'active' then raise exception 'Market change requires active normalized season' using errcode='22023';end if;
 if new.revision is distinct from old.revision+1 then raise exception 'Market snapshot revision conflict' using errcode='PT409';end if;
 who:=league_player_v1.active_uid();manager:=league_seasons.core_manager();
 if who is null or who is distinct from auth.uid() then raise exception 'Verified active account required' using errcode='42501';end if;
 if (changed_roster or changed_budget) and not manager then raise exception 'Verified manager required for roster/budget mutations' using errcode='42501';end if;
 if not manager and (select count(*) from jsonb_each(new_t) e where e.value->'captainId' is distinct from old_t->e.key->'captainId')<>1 then raise exception 'Captain may nominate a successor for own team only' using errcode='42501';end if;
 -- Validate and synchronize all team budgets and captain roles atomically.
 for t,v in select key,value from jsonb_each(new_t) loop
  before_v:=old_t->t;after_v:=v;team_name_arg:=v->>'name';old_id:=before_v->>'captainId';new_id:=v->>'captainId';
  select x.amount into current_amount from league_seasons.season_current_budget_v2 x where x.season_id=sid and x.team_id=t for update;
  if not found or current_amount is distinct from (before_v->>'budget')::numeric then raise exception 'Official budget ledger out of sync' using errcode='PT409';end if;
  if not exists(select 1 from league_seasons.season_teams x where x.season_id=sid and x.team_id=t and x.captain_id=old_id) then raise exception 'Official captain mapping out of sync' using errcode='PT409';end if;
  if before_v->'budget' is distinct from after_v->'budget' then
   update league_seasons.season_current_budget_v2 set amount=(after_v->>'budget')::numeric,snapshot_revision=new.revision where season_id=sid and team_id=t;
   insert into league_seasons.season_market_history_v2(season_id,snapshot_revision,kind,entity_id,actor,old_value,new_value) values(sid,new.revision,'budget',t,who,before_v->'budget',after_v->'budget');
  end if;
  if old_id is distinct from new_id then
   select g.uid into old_uid from league_seasons.season_captain_role_v3 g where g.season_id=sid and g.team_id=t and g.player_id=old_id for update;
   if not found or not league_seasons.captain_role_valid_v3(sid,t,old_id,team_name_arg) then raise exception 'Current captain role mapping unavailable' using errcode='42501';end if;
   perform 1 from league_player_v1.bindings b where b.player_id=new_id for update;
   select b.uid into new_uid from league_player_v1.bindings b join auth.users u on u.id=b.uid where b.player_id=new_id and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and not exists(select 1 from league_player_v1.account_restrictions a where a.uid=b.uid);
   if (old_uid is null and not manager) or new_uid is null or new_r->>new_id is distinct from t or exists(select 1 from league_market.captain_accounts c where c.user_id=new_uid and c.team<>team_name_arg) then raise exception 'Captain successor needs one verified linked account in same team' using errcode='42501';end if;
   if not manager and old_uid is distinct from who then raise exception 'Not captain of own team' using errcode='42501';end if;
   -- Manager or original team captain has already passed the legacy operation's
   -- server-side checks. Transfer only the matching team grant, not any accounts.
   -- Defer the physical grant handover until the legacy captain_sale finishes
   -- its nested list operation as the verified outgoing captain in this same tx.
   update league_seasons.season_teams set captain_id=new_id where season_id=sid and team_id=t;
   insert into league_seasons.season_market_history_v2(season_id,snapshot_revision,kind,entity_id,actor,old_value,new_value) values(sid,new.revision,'captain',t,who,jsonb_build_object('playerId',old_id,'uid',old_uid),jsonb_build_object('playerId',new_id,'uid',new_uid));
  end if;
 end loop;
 if changed_roster then
  for p,v in select key,value from jsonb_each(new_r) loop
   if old_r->p is distinct from v then
    if v='null'::jsonb then delete from league_seasons.season_roster where season_id=sid and player_id=p;
    else insert into league_seasons.season_roster(season_id,player_id,team_id) values(sid,p,v#>>'{}') on conflict(season_id,player_id) do update set team_id=excluded.team_id;end if;
    insert into league_seasons.season_market_history_v2(season_id,snapshot_revision,kind,entity_id,actor,old_value,new_value) values(sid,new.revision,'roster',p,who,old_r->p,v);
   end if;
  end loop;
  -- Any not-yet-started lineup using a departed player requires fresh review.
  -- Frozen played/in-progress/pending-review rosters and scores remain untouched.
  for lineup in select x.* from league_seasons.match_team_state_v2 x join league_seasons.match_v2 m on m.season_id=x.season_id and m.fixture_id=x.fixture_id where x.season_id=sid and m.status in ('scheduled','postponed') and x.lineup_status in ('draft','submitted','approved') and exists(select 1 from jsonb_array_elements(x.lineup_players) a where new_r->>(a->>'id') is distinct from x.team_id) for update of x loop
   prev_record:=to_jsonb(lineup);
   update league_seasons.match_team_state_v2 x set revision=x.revision+1,lineup_status='changes-requested',approved_by=null,approval_reason='Official roster changed; review lineup again',updated_by=who,updated_at=now() where x.season_id=sid and x.fixture_id=lineup.fixture_id and x.team_id=lineup.team_id returning to_jsonb(x.*) into next_record;
   insert into league_seasons.match_roster_history_v2(season_id,fixture_id,team_id,revision,actor,operation,reason,old_record,new_record) values(sid,lineup.fixture_id,lineup.team_id,lineup.revision+1,who,'market-roster-change','Official roster changed; review lineup again',jsonb_build_object('lineup',prev_record),jsonb_build_object('lineup',next_record));
  end loop;
 end if;
 return new;
end $function$;
CREATE OR REPLACE FUNCTION league_seasons.market_snapshot_teams_v2(sid text, s jsonb, roster jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
declare t jsonb; team_id_arg text; name_arg text; cname text; captain_id_arg text; n integer; amount numeric; output jsonb:='{}';
begin
 if jsonb_typeof(s#>'{league,teams}') is distinct from 'array' then raise exception 'Invalid official team projection';end if;
 for t in select value from jsonb_array_elements(s#>'{league,teams}') loop
  team_id_arg:=t->>'id';name_arg:=t->>'name';
  if team_id_arg is null or output?team_id_arg or not exists(select 1 from league_seasons.season_teams x where x.season_id=sid and x.team_id=team_id_arg and x.name=name_arg) then raise exception 'Unknown or duplicate stable team identity' using errcode='22023';end if;
  amount:=league_seasons.market_budget_amount_v2(t->>'budget');cname:=nullif(btrim(t->>'captain'),'');
  if cname is not null then
   select count(*),min(p->>'id') into n,captain_id_arg from jsonb_array_elements(s#>'{league,players}') p where roster->>(p->>'id')=team_id_arg and (coalesce(s->'profiles'->(p->>'id')->>'name',p->>'name')=cname or p->>'name'=cname);
   if n<>1 then raise exception 'Captain name has no unique stable match' using errcode='22023';end if;
  else
   captain_id_arg:=nullif(t->>'captainId','');
   if captain_id_arg is null or roster->>captain_id_arg is distinct from team_id_arg then raise exception 'Captain stable member missing' using errcode='22023';end if;
  end if;
  output:=output||jsonb_build_object(team_id_arg,jsonb_build_object('name',name_arg,'captainId',captain_id_arg,'budget',amount));
 end loop;
 if (select count(*) from jsonb_object_keys(output))<>(select count(*) from league_seasons.season_teams where season_id=sid) then raise exception 'Stable team set changed' using errcode='22023';end if;
 return output;
end $function$;
CREATE OR REPLACE FUNCTION league_seasons.market_snapshot_roster_v2(sid text, s jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
declare item jsonb; pid text; tn text; tid text; output jsonb:='{}';
begin
 if jsonb_typeof(s#>'{league,players}') is distinct from 'array' or jsonb_typeof(s->'profiles') is distinct from 'object' then raise exception 'Invalid official player projection';end if;
 for item in select value from jsonb_array_elements(s#>'{league,players}') loop
  pid:=item->>'id';
  if pid is null or length(pid) not between 1 and 160 or output?pid then raise exception 'Missing or duplicate stable player id' using errcode='22023';end if;
  tn:=coalesce(s->'profiles'->pid->>'team',item->>'team');tid:=null;
  if coalesce(tn,'') not in ('','بدون تیم','بازیکن آزاد') then
   select t.team_id into tid from league_seasons.season_teams t where t.season_id=sid and t.name=tn;
   if tid is null then raise exception 'Player team outside normalized season' using errcode='22023';end if;
  end if;
  output:=output||jsonb_build_object(pid,tid);
 end loop;
 return output;
end $function$;
CREATE OR REPLACE FUNCTION league_seasons.market_budget_amount_v2(v text)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
declare a text:=translate(btrim(coalesce(v,'')),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫','01234567890123456789.');
begin
 if a !~ '^[0-9]{1,9}([.][0-9]{1,2})?( میلیون تومان)?$' then raise exception 'Unknown or malformed official budget' using errcode='22023';end if;
 return split_part(a,' ',1)::numeric;
end $function$;

