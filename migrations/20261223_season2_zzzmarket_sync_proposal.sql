-- PROPOSAL ONLY: preserve the existing market/contract write path while making
-- the new normalized roster, sporting captain/account mapping and budget ledger
-- agree with a single authoritative snapshot transaction. Apply after core,
-- captain adapter, matchops and match roster proposals in isolated QA only.
begin;
create table league_seasons.season_current_budget_v2(
 season_id text not null, team_id text not null, amount numeric(12,2) not null check(amount between 0 and 999999999.99),
 snapshot_revision bigint not null check(snapshot_revision>=0), primary key(season_id,team_id),
 foreign key(season_id,team_id) references league_seasons.season_teams(season_id,team_id) on delete restrict
);
create table league_seasons.season_market_history_v2(
 season_id text not null references league_seasons.season_registry(season_id) on delete restrict,
 snapshot_revision bigint not null check(snapshot_revision>=0), kind text not null check(kind in ('budget','roster','captain')),
 entity_id text not null, actor uuid not null, old_value jsonb, new_value jsonb not null,
 recorded_at timestamptz not null default now(), primary key(season_id,snapshot_revision,kind,entity_id)
);
alter table league_seasons.season_current_budget_v2 enable row level security;
alter table league_seasons.season_market_history_v2 enable row level security;
revoke all on league_seasons.season_current_budget_v2,league_seasons.season_market_history_v2 from public,anon,authenticated;
create function league_seasons.market_history_immutable_v2() returns trigger language plpgsql set search_path=pg_catalog as $$
begin raise exception 'Market history is immutable' using errcode='22023';end $$;
create trigger market_history_immutable_v2 before update or delete on league_seasons.season_market_history_v2 for each row execute function league_seasons.market_history_immutable_v2();

-- Match the existing legacy market amount parser (also accepts native JSON number).
create function league_seasons.market_budget_amount_v2(v text) returns numeric language plpgsql immutable set search_path=pg_catalog as $$
declare a text:=translate(btrim(coalesce(v,'')),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫','01234567890123456789.');
begin
 if a !~ '^[0-9]{1,9}([.][0-9]{1,2})?( میلیون تومان)?$' then raise exception 'Unknown or malformed official budget' using errcode='22023';end if;
 return split_part(a,' ',1)::numeric;
end $$;

-- Existing market resolves the profile override before the base player's fields.
-- Preserve that exact effective-team convention (including loans), not display labels.
create function league_seasons.market_snapshot_roster_v2(sid text,s jsonb) returns jsonb
language plpgsql stable security invoker set search_path=pg_catalog as $$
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
end $$;

-- Legacy captain_sale stores the sporting name, not a stable player ID. Resolve
-- exactly one member and verified account. Never grant a role on a fuzzy name.
create function league_seasons.market_snapshot_teams_v2(sid text,s jsonb,roster jsonb) returns jsonb
language plpgsql stable security invoker set search_path=pg_catalog as $$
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
end $$;

create function league_seasons.market_snapshot_sync_v2() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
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
   if not exists(select 1 from league_market.captain_accounts c join league_player_v1.bindings b on b.uid=c.user_id and b.player_id=old_id where c.team=team_name_arg) then raise exception 'Certified captain account mapping missing';end if;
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
   select b.uid into old_uid from league_player_v1.bindings b join league_market.captain_accounts c on c.user_id=b.uid and c.team=team_name_arg where b.player_id=old_id for update of c;
   perform 1 from league_player_v1.bindings b where b.player_id=new_id for update;
   select b.uid into new_uid from league_player_v1.bindings b join auth.users u on u.id=b.uid where b.player_id=new_id and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and not exists(select 1 from league_player_v1.account_restrictions a where a.uid=b.uid);
   if old_uid is null or new_uid is null or new_r->>new_id is distinct from t or exists(select 1 from league_market.captain_accounts c where c.user_id=new_uid and c.team<>team_name_arg) then raise exception 'Captain successor needs one verified linked account in same team' using errcode='42501';end if;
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
end $$;
create function league_seasons.market_captain_grant_v2() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare sid text:=new.state#>>'{league,meta,seasonId}'; event_row record; old_uid uuid; new_uid uuid;
begin
 for event_row in select h.old_value,h.new_value,t.name from league_seasons.season_market_history_v2 h join league_seasons.season_teams t on t.season_id=h.season_id and t.team_id=h.entity_id where h.season_id=sid and h.snapshot_revision=new.revision and h.kind='captain' and jsonb_typeof(h.old_value)='object' loop
  old_uid:=(event_row.old_value->>'uid')::uuid;new_uid:=(event_row.new_value->>'uid')::uuid;
  if not exists(select 1 from auth.users u join league_player_v1.bindings b on b.uid=u.id where u.id=new_uid and b.player_id=event_row.new_value->>'playerId' and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and not exists(select 1 from league_player_v1.account_restrictions a where a.uid=u.id)) then raise exception 'Captain successor verification changed' using errcode='42501';end if;
  update league_market.captain_accounts set user_id=new_uid where team=event_row.name and user_id=old_uid;
  if not found then raise exception 'Captain account changed concurrently' using errcode='PT409';end if;
 end loop;
 return new;
end $$;

-- Read model for current AND former members of the selected season. A player
-- who later became unassigned retains the last recorded team for historical
-- statistics only, never for roster or permissions.
create function league_seasons.market_stats_members_v2(sid text) returns table(player_id text,team_id text,current_member boolean)
language sql stable security definer set search_path=pg_catalog as $$
 with prior as (select distinct on (h.entity_id) h.entity_id,coalesce(nullif(h.new_value,'null'::jsonb),nullif(h.old_value,'null'::jsonb))#>>'{}' as previous_team
  from league_seasons.season_market_history_v2 h where h.season_id=sid and h.kind='roster' and coalesce(nullif(h.new_value,'null'::jsonb),nullif(h.old_value,'null'::jsonb)) is not null
  order by h.entity_id,h.snapshot_revision desc)
 select r.player_id,r.team_id,true from league_seasons.season_roster r where r.season_id=sid
 union all select p.entity_id,p.previous_team,false from prior p where not exists(select 1 from league_seasons.season_roster r where r.season_id=sid and r.player_id=p.entity_id)
$$;
revoke all on function league_seasons.market_stats_members_v2(text),league_seasons.market_captain_grant_v2(),league_seasons.market_history_immutable_v2(),league_seasons.market_budget_amount_v2(text),league_seasons.market_snapshot_roster_v2(text,jsonb),league_seasons.market_snapshot_teams_v2(text,jsonb,jsonb),league_seasons.market_snapshot_sync_v2() from public,anon,authenticated;
create trigger league_season_market_sync_v2 before update of state on league_private.snapshot for each row when (new.id=1) execute function league_seasons.market_snapshot_sync_v2();
create constraint trigger league_season_market_role_sync_v2 after update on league_private.snapshot deferrable initially deferred for each row when (new.id=1 and new.revision is distinct from old.revision and new.state is distinct from old.state) execute function league_seasons.market_captain_grant_v2();
commit;
