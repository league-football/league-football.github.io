-- Additive season activation adapter: keep verified legacy captain identities only
-- with exact unique archived/current sporting identity and stable player membership.
-- No auth users, credentials, player bindings or historical archives are modified.
begin;
create table league_seasons.season_captain_role_v3(
 season_id text not null, team_id text not null, player_id text not null, uid uuid,
 source text not null check(source in ('legacy','linked','pending')),
 primary key(season_id,team_id), unique(season_id,uid),
 foreign key(season_id,team_id) references league_seasons.season_teams(season_id,team_id),
 check((source='pending')=(uid is null))
);
alter table league_seasons.season_captain_role_v3 enable row level security;
revoke all on league_seasons.season_captain_role_v3 from public,anon,authenticated;
create function league_seasons.captain_verified_uid_v3(who uuid) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from auth.users u where u.id=who and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and not exists(select 1 from league_player_v1.account_restrictions a where a.uid=who))
$$;
-- Limited orthographic equivalence only: Persian/Arabic alef, yeh, kaf.
-- Team labels remain exact; no fuzzy name or surname matching.
create function league_seasons.captain_label_v3(s text) returns text language sql immutable set search_path=pg_catalog as $$
 select translate(btrim(s),'آأإيك','ااایک')
$$;
create function league_seasons.old_captain_identity_v3(s jsonb, tid text, tn text, pid text) returns boolean
language sql stable set search_path=pg_catalog as $$
 with teams as (select value t from jsonb_array_elements(case when jsonb_typeof(s#>'{league,teams}')='array' then s#>'{league,teams}' else '[]' end) where value->>'name'=tn),
      captain as (select t from teams where coalesce(nullif(t->>'id',''),tid)=tid),
      players as (select value p from jsonb_array_elements(case when jsonb_typeof(s#>'{league,players}')='array' then s#>'{league,players}' else '[]' end)),
      matching as (select p->>'id' id from players cross join captain where coalesce(s->'profiles'->(p->>'id')->>'team',p->>'team')=tn
       and (case when nullif(t->>'captainId','') is not null then t->>'captainId'=p->>'id'
        else nullif(btrim(t->>'captain'),'') is not null
        and (league_seasons.captain_label_v3(t->>'captain')=league_seasons.captain_label_v3(p->>'name') or league_seasons.captain_label_v3(t->>'captain')=league_seasons.captain_label_v3(s->'profiles'->(p->>'id')->>'name')) end))
 select (select count(*)=1 from teams) and (select count(*)=1 from captain) and (select count(*)=1 from players where p->>'id'=pid) and (select count(*)=1 and min(id)=pid from matching)
$$;
create or replace function league_seasons.sync_captains(sid text,old_sid text) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare t record; current_state jsonb; archived_state jsonb; keep_uid uuid; linked_uid uuid; chosen uuid; basis text;
begin
 if not league_seasons.core_manager() or not exists(select 1 from league_seasons.season_registry where season_id=sid and status='ready') then raise exception 'Certified manager activation required' using errcode='42501';end if;
 if (select count(*) from league_seasons.season_teams where season_id=sid)<2 then raise exception 'Invalid season captain set'; end if;
 select state into current_state from league_private.snapshot where id=1 for update;
 select payload->'state' into archived_state from league_seasons.archives where season_id=old_sid;
 if not found then raise exception 'Previous season archive required';end if;
 lock table league_market.captain_accounts in exclusive mode;
 lock table league_player_v1.bindings in share mode;
 insert into league_seasons.captain_binding_history(season_id,team,user_id) select old_sid,team,user_id from league_market.captain_accounts on conflict do nothing;
 for t in select * from league_seasons.season_teams where season_id=sid order by team_id loop
  if not exists(select 1 from league_seasons.season_roster r where r.season_id=sid and r.team_id=t.team_id and r.player_id=t.captain_id) then raise exception 'Captain stable member missing';end if;
  select c.user_id into keep_uid from league_market.captain_accounts c where c.team=t.name
   and league_seasons.captain_verified_uid_v3(c.user_id) and not exists(select 1 from league_player_v1.bindings b where b.uid=c.user_id and b.player_id<>t.captain_id);
  select b.uid into linked_uid from league_player_v1.bindings b where b.player_id=t.captain_id and league_seasons.captain_verified_uid_v3(b.uid)
   and not exists(select 1 from league_market.captain_accounts c where c.user_id=b.uid and c.team<>t.name);
  chosen:=null;basis:='pending';
  if keep_uid is not null and league_seasons.old_captain_identity_v3(current_state,t.team_id,t.name,t.captain_id) and league_seasons.old_captain_identity_v3(archived_state,t.team_id,t.name,t.captain_id) then
   chosen:=keep_uid;basis:=case when linked_uid=keep_uid then 'linked' else 'legacy' end;
  elsif linked_uid is not null then chosen:=linked_uid;basis:='linked';end if;
  insert into league_seasons.season_captain_role_v3 values(sid,t.team_id,t.captain_id,chosen,basis);
 end loop;
 -- Role mapping is not identity deletion. Old roles remain in immutable historical record.
 delete from league_market.captain_accounts c where not exists(select 1 from league_seasons.season_captain_role_v3 g join league_seasons.season_teams tt using(season_id,team_id) where g.season_id=sid and c.team=tt.name and c.user_id=g.uid);
 insert into league_market.captain_accounts(team,user_id) select tt.name,g.uid from league_seasons.season_captain_role_v3 g join league_seasons.season_teams tt using(season_id,team_id) where g.season_id=sid and g.uid is not null on conflict(team) do nothing;
end $$;
create function league_seasons.captain_role_valid_v3(sid text,tid text,pid text,tn text) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from league_seasons.season_captain_role_v3 g where g.season_id=sid and g.team_id=tid and g.player_id=pid and
 ((g.source='pending' and not exists(select 1 from league_market.captain_accounts c where c.team=tn)) or
 (g.uid is not null and league_seasons.captain_verified_uid_v3(g.uid) and exists(select 1 from league_market.captain_accounts c where c.team=tn and c.user_id=g.uid)
 and (g.source='linked' and exists(select 1 from league_player_v1.bindings b where b.uid=g.uid and b.player_id=pid)
   or g.source='legacy' and not exists(select 1 from league_player_v1.bindings b where b.uid=g.uid and b.player_id<>pid)))))
$$;
create or replace function league_seasons.match_captain_team_v2(sid text,uid_arg uuid)
returns text language sql stable security definer set search_path=pg_catalog as $$
 select t.team_id from league_seasons.season_teams t
 join league_seasons.season_captain_role_v3 g on g.season_id=t.season_id and g.team_id=t.team_id and g.player_id=t.captain_id and g.uid=uid_arg
 join league_seasons.season_roster r on r.season_id=t.season_id and r.team_id=t.team_id and r.player_id=t.captain_id
 join league_seasons.current_pointer ptr on ptr.singleton and ptr.season_id=t.season_id
 where t.season_id=sid and league_seasons.captain_role_valid_v3(sid,t.team_id,t.captain_id,t.name)
$$;
-- Binding insertion is already a private operation in the official enrollment
-- routines. It never lets an account claim a sporting role by typing a name.
create function league_seasons.captain_after_binding_v3() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare g record;
begin
 -- A preserved unbound captain login cannot bind an unrelated sporting identity;
 -- reject only the conflicting enrollment for explicit identity review.
 if exists(select 1 from league_seasons.current_pointer p join league_seasons.season_registry sr using(season_id)
   join league_seasons.season_captain_role_v3 x using(season_id)
   where p.singleton and sr.status in ('active','paused') and x.uid=new.uid and x.player_id<>new.player_id) then
  raise exception 'Conflicting captain and player identity needs manager review' using errcode='42501';
 end if;
 select x.season_id,x.team_id,x.player_id,t.name into g
 from league_seasons.current_pointer p join league_seasons.season_registry s using(season_id)
 join league_seasons.season_captain_role_v3 x using(season_id)
 join league_seasons.season_teams t using(season_id,team_id)
 join league_seasons.season_roster r on r.season_id=x.season_id and r.team_id=x.team_id and r.player_id=x.player_id
 where p.singleton and s.status in ('active','paused') and x.player_id=new.player_id and t.captain_id=x.player_id and x.source='pending'
 for update of x;
 if not found or not league_seasons.captain_verified_uid_v3(new.uid) then return new;end if;
 if exists(select 1 from league_market.captain_accounts c where c.team=g.name or c.user_id=new.uid) then raise exception 'Conflicting captain grant needs manager review' using errcode='42501';end if;
 insert into league_market.captain_accounts(team,user_id) values(g.name,new.uid);
 update league_seasons.season_captain_role_v3 set uid=new.uid,source='linked' where season_id=g.season_id and team_id=g.team_id and player_id=g.player_id and source='pending';
 return new;
end $$;
create trigger league_captain_after_binding_v3 after insert on league_player_v1.bindings for each row execute function league_seasons.captain_after_binding_v3();
revoke all on function league_seasons.captain_verified_uid_v3(uuid),league_seasons.captain_label_v3(text),league_seasons.old_captain_identity_v3(jsonb,text,text,text),league_seasons.sync_captains(text,text),league_seasons.captain_role_valid_v3(text,text,text,text),league_seasons.match_captain_team_v2(text,uuid),league_seasons.captain_after_binding_v3() from public,anon,authenticated;
create or replace function league_seasons.market_snapshot_sync_v2() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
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
end $$;
create or replace function league_seasons.market_captain_grant_v2() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare sid text:=new.state#>>'{league,meta,seasonId}'; event_row record; old_uid uuid; new_uid uuid;
begin
 for event_row in select h.old_value,h.new_value,t.name,t.team_id from league_seasons.season_market_history_v2 h join league_seasons.season_teams t on t.season_id=h.season_id and t.team_id=h.entity_id where h.season_id=sid and h.snapshot_revision=new.revision and h.kind='captain' and jsonb_typeof(h.old_value)='object' loop
  old_uid:=(event_row.old_value->>'uid')::uuid;new_uid:=(event_row.new_value->>'uid')::uuid;
  if not exists(select 1 from auth.users u join league_player_v1.bindings b on b.uid=u.id where u.id=new_uid and b.player_id=event_row.new_value->>'playerId' and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and not exists(select 1 from league_player_v1.account_restrictions a where a.uid=u.id)) then raise exception 'Captain successor verification changed' using errcode='42501';end if;
  if old_uid is null then
   insert into league_market.captain_accounts(team,user_id) values(event_row.name,new_uid);
  else
   update league_market.captain_accounts set user_id=new_uid where team=event_row.name and user_id=old_uid;
   if not found then raise exception 'Captain account changed concurrently' using errcode='PT409';end if;
  end if;
  update league_seasons.season_captain_role_v3 set uid=new_uid,player_id=event_row.new_value->>'playerId',source='linked' where season_id=sid and team_id=event_row.team_id and uid is not distinct from old_uid and player_id=event_row.old_value->>'playerId';
  if not found then raise exception 'Captain authorization changed concurrently' using errcode='PT409';end if;
 end loop;
 return new;
end $$;

create or replace function public.league_season2_account_view_v1(role_arg text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid();sid text;st text;pid text;tid text;tname text;
 snap jsonb; base jsonb; fs jsonb:='[]'; choices jsonb:='[]'; reports jsonb:='[]'; appeals jsonb:='[]';
 counts jsonb:='{}'; my_ref boolean:=false;mgr boolean:=false;team_info jsonb; current_budget numeric; official_points bigint;
begin
 if who is null or who is distinct from auth.uid() then raise exception 'active authenticated session required' using errcode='42501';end if;
 select p.season_id,r.status into sid,st from league_seasons.current_pointer p join league_seasons.season_registry r on r.season_id=p.season_id where p.singleton;
 if not found then return league_season2_accounts.legacy_account_view(role_arg);end if;
 if st not in ('active','paused','closed','archived') then raise exception 'normalized current season unavailable';end if;
 select state into snap from league_private.snapshot where id=1;
 if snap#>>'{league,meta,seasonId}' is distinct from sid then raise exception 'normalized season snapshot out of sync' using errcode='PT409';end if;
 mgr:=league_seasons.core_manager();
 select b.player_id into pid from league_player_v1.bindings b where b.uid=who;
 select t.team_id,t.name into tid,tname from league_seasons.season_roster r join league_seasons.season_teams t on t.season_id=r.season_id and t.team_id=r.team_id where r.season_id=sid and r.player_id=pid;
 if role_arg='player' then
  if pid is null then raise exception 'linked player required' using errcode='42501';end if;
  base:=league_season2_accounts.legacy_account_view(role_arg);
  -- Preserve all historical legacy appeals separately; normalised appeal eligibility is authoritative.
  select coalesce(jsonb_agg(jsonb_build_object('id',m.fixture_id,'season_id',m.season_id,'date',m.match_date,'home',h.name,'away',a.name,'revision',m.revision) order by m.match_date desc,m.slot),'[]') into choices
  from league_seasons.match_v2 m join league_seasons.season_teams h on h.season_id=m.season_id and h.team_id=m.home_team_id join league_seasons.season_teams a on a.season_id=m.season_id and a.team_id=m.away_team_id
  where m.season_id=sid and st in ('active','paused') and m.status='approved' and (m.home_roster||m.away_roster) @> jsonb_build_array(pid)
   and not exists(select 1 from league_seasons.match_appeal_v2 q where q.season_id=sid and q.fixture_id=m.fixture_id and q.owner_uid=who);
  appeals:=league_seasons.account_appeals_v2(role_arg,who,pid,sid);
 elsif role_arg='captain' then
  tid:=league_seasons.match_captain_team_v2(sid,who);
  if tid is null then raise exception 'current stable captain required' using errcode='42501';end if;
  select t.name into tname from league_seasons.season_teams t where t.season_id=sid and t.team_id=tid;
  base:=league_season2_accounts.legacy_account_view(role_arg);
  if to_regclass('league_seasons.season_current_budget_v2') is not null then
   execute 'select amount from league_seasons.season_current_budget_v2 where season_id=$1 and team_id=$2' into current_budget using sid,tid;
  end if;
  begin
   select (x->>'points')::bigint into official_points from jsonb_array_elements(public.league_match_v2_standings(sid)) x where x->>'teamId'=tid;
  exception when sqlstate '22023' then official_points:=null;end;
  select jsonb_build_object('budget',coalesce(current_budget,t.initial_budget),'budget_basis',case when current_budget is null then 'initial' when st in ('closed','archived') then 'final' else 'current' end,'initial_budget',t.initial_budget,'points',coalesce(official_points,t.initial_points),'points_basis',case when official_points is null then 'initial' else 'official' end,'initial_points',t.initial_points) into team_info
   from league_seasons.season_teams t where t.season_id=sid and t.team_id=tid;
 elsif role_arg='referee' then
  my_ref:=exists(select 1 from league_ops.referees ref where ref.user_id=who and ref.active);
  if pid is null and not mgr and not my_ref then raise exception 'referee or eligible account required' using errcode='42501';end if;
  base:=league_season2_accounts.legacy_account_view(role_arg);
  if my_ref then
   select coalesce(jsonb_agg(jsonb_build_object('id',rr.fixture_id||':'||rr.report_revision,'fixture_id',rr.fixture_id,'status',rr.status,'updated_at',rr.updated_at,'decision',rr.reason) order by rr.updated_at desc),'[]') into reports
   from league_seasons.match_v2 m join lateral (select v.* from league_seasons.match_report_v2 v where v.season_id=m.season_id and v.fixture_id=m.fixture_id and v.referee_uid=who order by report_revision desc limit 1) rr on true
   where m.season_id=sid and m.referee_uid=who and league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id);
   appeals:=league_seasons.account_appeals_v2(role_arg,who,pid,sid);
  end if;
 elsif role_arg='admin' then
  if not mgr then raise exception 'verified manager required' using errcode='42501';end if;
  base:=league_season2_accounts.legacy_account_view(role_arg);
  counts:=coalesce(base->'counts','{}')||jsonb_build_object(
   'reports',(select count(*) from league_seasons.match_v2 m where m.season_id=sid and m.status='pending_review'),
   'normalized_appeals',(select count(*) from league_seasons.match_appeal_v2 q where q.status in ('pending','reviewing')),
   'appeals',coalesce((base#>>'{counts,appeals}')::int,0)+(select count(*) from league_seasons.match_appeal_v2 q where q.status in ('pending','reviewing')));
  appeals:=league_seasons.account_appeals_v2(role_arg,who,pid,sid);
 else raise exception 'unsupported role' using errcode='42501';end if;
 if role_arg in ('player','captain','referee') then
  select coalesce(jsonb_agg(jsonb_build_object('id',m.fixture_id,'season_id',m.season_id,'date',m.match_date,'slot',m.slot,'home',h.name,'away',a.name,'status',m.status,
    'home_score',case when m.status='approved' then m.home_score end,'away_score',case when m.status='approved' then m.away_score end) order by m.match_date,m.slot),'[]') into fs
  from league_seasons.match_v2 m join league_seasons.season_teams h on h.season_id=m.season_id and h.team_id=m.home_team_id join league_seasons.season_teams a on a.season_id=m.season_id and a.team_id=m.away_team_id
  where m.season_id=sid and (
   (role_arg='player' and (tid in (m.home_team_id,m.away_team_id) or (m.home_roster||m.away_roster) @> jsonb_build_array(pid)))
   or (role_arg='captain' and tid in (m.home_team_id,m.away_team_id))
   or (role_arg='referee' and my_ref and m.referee_uid=who and league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id)));
 end if;
 if role_arg='player' and (base->>'team') is distinct from tname then
  -- Inconsistent legacy contract mapping is not authority for renewal or release.
  base:=base||jsonb_build_object('contracts',(select coalesce(jsonb_agg(item||jsonb_build_object('can_request',false,'effective_status','unknown','alert_key',null)),'[]') from jsonb_array_elements(coalesce(base->'contracts','[]')) item));
 end if;
 return base||jsonb_build_object('role',role_arg,'normalized',true,'season_id',sid,'season_status',st,'season_closed',st in ('closed','archived'),
 'server_day',(now() at time zone 'Asia/Tehran')::date,'team',case when role_arg in ('player','captain') then tname end,
 'team_id',case when role_arg in ('player','captain') then tid end,'team_summary',case when role_arg='captain' then team_info else base->'team_summary' end,
 'fixtures',fs,'reports',reports,'referee_active',my_ref,'counts',case when role_arg='admin' then counts else coalesce(base->'counts','{}') end,
 'normalized_appeals',appeals,'normalized_appeal_choices',choices);
end $$;
revoke all on function public.league_season2_account_view_v1(text) from public,anon,authenticated;
grant execute on function public.league_season2_account_view_v1(text) to authenticated;
create or replace function league_experience.capture_normalized_lineup()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare changed boolean; captain uuid;
begin
 if not exists(select 1 from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton and p.season_id=new.season_id and r.status='active') then return new;end if;
 if tg_op='INSERT' then changed:=new.lineup_status<>'none';
 else changed:=new.lineup_status is distinct from old.lineup_status or (new.lineup_status='submitted' and new.lineup_players is distinct from old.lineup_players);end if;
 if not changed then return new;end if;
 if new.lineup_status='submitted' then
  perform league_experience.add_match_event(new.season_id,new.fixture_id,new.revision,'manager',null,new.team_id,'manager_lineup_review',new.updated_at);
 elsif new.lineup_status in ('approved','changes-requested') then
  select g.uid into captain from league_seasons.season_teams t join league_seasons.season_captain_role_v3 g using(season_id,team_id)
   where t.season_id=new.season_id and t.team_id=new.team_id and league_seasons.match_captain_team_v2(t.season_id,g.uid)=t.team_id;
  if captain is not null then perform league_experience.add_match_event(new.season_id,new.fixture_id,new.revision,'captain',captain,new.team_id,'captain_lineup_review',new.updated_at);end if;
 end if;
 return new;
end $$;
revoke all on function league_experience.capture_normalized_lineup() from public,anon,authenticated;
commit;
