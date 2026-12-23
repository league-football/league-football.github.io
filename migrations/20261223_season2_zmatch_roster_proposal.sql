-- Additive normalized match eligibility/attendance/lineup adapter.
-- Depends on season core, captain activation adapter and matchops.
-- No data is created by applying this migration. Use disposable QA first.
begin;
create table if not exists league_seasons.match_team_state_v2(
 season_id text not null,fixture_id text not null,team_id text not null,
 revision bigint not null default 0 check(revision>=0),
 lineup_status text not null default 'none' check(lineup_status in ('none','draft','submitted','approved','changes-requested')),
 lineup_players jsonb not null default '[]'::jsonb check(jsonb_typeof(lineup_players)='array'),
 approved_by uuid,approval_reason text,updated_by uuid not null,updated_at timestamptz not null default now(),
 primary key(season_id,fixture_id,team_id),
 foreign key(season_id,fixture_id) references league_seasons.match_v2(season_id,fixture_id) on delete restrict,
 foreign key(season_id,team_id) references league_seasons.season_teams(season_id,team_id) on delete restrict,
 check((lineup_status='approved' and approved_by is not null) or (lineup_status<>'approved' and approved_by is null))
);
create table if not exists league_seasons.match_eligibility_v2(
 season_id text not null,fixture_id text not null,team_id text not null,player_id text not null,
 eligible boolean not null,reason text not null check(length(btrim(reason)) between 5 and 500),
 actor uuid not null,updated_at timestamptz not null default now(),
 primary key(season_id,fixture_id,team_id,player_id),
 foreign key(season_id,fixture_id,team_id) references league_seasons.match_team_state_v2(season_id,fixture_id,team_id) on delete restrict
);
create table if not exists league_seasons.match_attendance_v2(
 season_id text not null,fixture_id text not null,team_id text not null,player_id text not null,
 status text not null check(status in ('present','absent','unknown')),
 actor uuid not null,updated_at timestamptz not null default now(),
 primary key(season_id,fixture_id,team_id,player_id),
 foreign key(season_id,fixture_id,team_id) references league_seasons.match_team_state_v2(season_id,fixture_id,team_id) on delete restrict
);
create table if not exists league_seasons.match_roster_history_v2(
 season_id text not null,fixture_id text not null,team_id text not null,revision bigint not null check(revision>0),
 actor uuid not null,operation text not null,reason text,old_record jsonb,new_record jsonb not null,
 recorded_at timestamptz not null default now(),primary key(season_id,fixture_id,team_id,revision),
 foreign key(season_id,fixture_id,team_id) references league_seasons.match_team_state_v2(season_id,fixture_id,team_id) on delete restrict
);
alter table league_seasons.match_team_state_v2 enable row level security;
alter table league_seasons.match_eligibility_v2 enable row level security;
alter table league_seasons.match_attendance_v2 enable row level security;
alter table league_seasons.match_roster_history_v2 enable row level security;
revoke all on league_seasons.match_team_state_v2,league_seasons.match_eligibility_v2,league_seasons.match_attendance_v2,league_seasons.match_roster_history_v2 from public,anon,authenticated;

create or replace function league_seasons.match_roster_history_immutable_v2()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin raise exception 'Match roster history is immutable' using errcode='22023';end $$;
create trigger match_roster_history_immutable_v2 before update or delete on league_seasons.match_roster_history_v2 for each row execute function league_seasons.match_roster_history_immutable_v2();

-- Captain identity comes from the normalized season's stable player binding,
-- additionally checked against the captain mapping installed by activation.
create or replace function league_seasons.match_captain_team_v2(sid text,uid_arg uuid)
returns text language sql stable security definer set search_path=pg_catalog as $$
 select t.team_id from league_seasons.season_teams t
 join league_player_v1.bindings b on b.player_id=t.captain_id and b.uid=uid_arg
 join league_market.captain_accounts ca on ca.user_id=uid_arg and ca.team=t.name
 join league_seasons.season_roster r on r.season_id=t.season_id and r.team_id=t.team_id and r.player_id=t.captain_id
 where t.season_id=sid
$$;

create or replace function league_seasons.match_player_label_v2(pid text)
returns text language sql stable security invoker set search_path=pg_catalog as $$
 select coalesce(nullif(ss.state->'profiles'->pid->>'name',''),nullif(p.value->>'name',''),pid)
 from league_private.snapshot ss
 left join lateral (select value from jsonb_array_elements(case when jsonb_typeof(ss.state#>'{league,players}')='array' then ss.state#>'{league,players}' else '[]' end) where value->>'id'=pid limit 1) p on true
 where ss.id=1
$$;

-- Validate the exact lineup against current normalized membership and manager
-- eligibility. Unknown attendance may be submitted if permitted by the prior
-- league rules, but an explicitly absent player can never enter a lineup.
create or replace function league_seasons.match_validate_lineup_v2(sid text,fid text,tid text,players jsonb)
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog as $$
declare item jsonb;pid text;seen text[]:=array[]::text[];starters integer:=0;canonical jsonb:='[]';rules jsonb;
begin
 if jsonb_typeof(players) is distinct from 'array' or jsonb_array_length(players) not between 1 and 30 then raise exception 'Invalid lineup size' using errcode='22023';end if;
 select s.rules into rules from league_seasons.season_registry s where s.season_id=sid;
 for item in select value from jsonb_array_elements(players) loop
  pid:=item->>'id';
  if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'id') is distinct from 'string' or pid is null or pid=any(seen) or coalesce(item->>'role','') not in ('starter','bench') or coalesce(item->>'position','') not in ('gk','def','mid','att') then raise exception 'Invalid or duplicate lineup player' using errcode='22023';end if;
  if not exists(select 1 from league_seasons.season_roster r where r.season_id=sid and r.team_id=tid and r.player_id=pid) then raise exception 'Player outside own season team' using errcode='22023';end if;
  if not exists(select 1 from league_seasons.match_eligibility_v2 e where e.season_id=sid and e.fixture_id=fid and e.team_id=tid and e.player_id=pid and e.eligible)
     or exists(select 1 from league_seasons.match_attendance_v2 a where a.season_id=sid and a.fixture_id=fid and a.team_id=tid and a.player_id=pid and a.status='absent') then
    raise exception 'Player absent or not manager-eligible' using errcode='22023';end if;
  if item->>'role'='starter' then starters:=starters+1;end if;
  seen:=array_append(seen,pid);
  canonical:=canonical||jsonb_build_array(jsonb_build_object('id',pid,'role',item->>'role','position',item->>'position'));
 end loop;
 if starters=0 then raise exception 'At least one starter is required' using errcode='22023';end if;
 -- Optional values are enforced only if explicitly approved; no format invented.
 if rules->'maxStarters' is not null and rules->'maxStarters'<>'null'::jsonb then
  if coalesce(rules->>'maxStarters','')!~'^[1-9][0-9]?$' or starters>(rules->>'maxStarters')::int then raise exception 'Approved starter limit exceeded' using errcode='22023';end if;
 end if;
 return canonical;
end $$;

create or replace function public.league_match_roster_v2_view(sid text,fid text,role_arg text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid();m league_seasons.match_v2%rowtype;
 tid text;own text;data jsonb:='[]';r league_seasons.match_team_state_v2%rowtype;lineup jsonb;team_data jsonb;
begin
 if who is null or who is distinct from auth.uid() then raise exception 'Verified active account required' using errcode='42501';end if;
 if not exists(select 1 from league_seasons.current_pointer ptr join league_seasons.season_registry s on s.season_id=ptr.season_id where ptr.singleton and ptr.season_id=sid and s.status in ('active','paused')) then raise exception 'Current season required' using errcode='42501';end if;
 select * into m from league_seasons.match_v2 v where v.season_id=sid and v.fixture_id=fid;
 if not found then raise exception 'Fixture not found' using errcode='22023';end if;
 if role_arg='manager' then
  if not coalesce(league_seasons.is_admin(),false) then raise exception 'Verified manager required' using errcode='42501';end if;
 elsif role_arg='captain' then
  own:=league_seasons.match_captain_team_v2(sid,who);
  if own is null or own not in (m.home_team_id,m.away_team_id) then raise exception 'Captain of participating team required' using errcode='42501';end if;
 elsif role_arg='referee' then
  if who is distinct from m.referee_uid or not league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id) then raise exception 'Assigned active referee required' using errcode='42501';end if;
 else raise exception 'Unsupported role' using errcode='42501';end if;

 foreach tid in array array[m.home_team_id,m.away_team_id] loop
  if role_arg='captain' and tid is distinct from own then continue;end if;
  select * into r from league_seasons.match_team_state_v2 x where x.season_id=sid and x.fixture_id=fid and x.team_id=tid;
  lineup:='[]';
  if role_arg='referee' then
   -- Referee sees only published-to-assigned-referee approved private lineup.
   -- Revalidate at read before kickoff: transfers or eligibility may have changed.
   if r.lineup_status='approved' then
    if m.status in ('scheduled','postponed') then
     begin perform league_seasons.match_validate_lineup_v2(sid,fid,tid,r.lineup_players);exception when sqlstate '22023' then r.lineup_status:='changes-requested';end;
    end if;
    if r.lineup_status='approved' then
     select coalesce(jsonb_agg(x.value||jsonb_build_object('name',coalesce(league_seasons.match_player_label_v2(x.value->>'id'),x.value->>'id')) order by x.ord),'[]')
     into lineup from jsonb_array_elements(r.lineup_players) with ordinality x(value,ord);
    end if;
   end if;
   team_data:=jsonb_build_object('teamId',tid,'status',case when r.lineup_status='approved' then 'approved' else 'not-approved' end,'lineup',lineup);
  else
   select coalesce(jsonb_agg(x.value||jsonb_build_object('name',coalesce(league_seasons.match_player_label_v2(x.value->>'id'),x.value->>'id')) order by x.ord),'[]')
    into lineup from jsonb_array_elements(coalesce(r.lineup_players,'[]')) with ordinality x(value,ord);
   team_data:=jsonb_build_object('teamId',tid,'revision',coalesce(r.revision,0),'status',coalesce(r.lineup_status,'none'),'lineup',lineup,'approvalReason',r.approval_reason,
    'roster',coalesce((select jsonb_agg(jsonb_build_object('id',z.player_id,'name',coalesce(league_seasons.match_player_label_v2(z.player_id),z.player_id),'eligible',e.eligible,'attendance',coalesce(a.status,'unknown')) order by z.player_id)
      from league_seasons.season_roster z
      left join league_seasons.match_eligibility_v2 e on e.season_id=sid and e.fixture_id=fid and e.team_id=tid and e.player_id=z.player_id
      left join league_seasons.match_attendance_v2 a on a.season_id=sid and a.fixture_id=fid and a.team_id=tid and a.player_id=z.player_id
      where z.season_id=sid and z.team_id=tid),'[]'));
  end if;
  data:=data||jsonb_build_array(team_data);
 end loop;
 return jsonb_build_object('seasonId',sid,'fixtureId',fid,'role',role_arg,'status',m.status,'editable',m.status='scheduled' and m.match_date>=(now() at time zone 'Asia/Tehran')::date,'teams',data);
end $$;

create or replace function public.league_match_roster_v2_action(op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid();sid text;fid text;tid text;pid text;why text;expected bigint;
 m league_seasons.match_v2%rowtype;r league_seasons.match_team_state_v2%rowtype;
 old_record jsonb;new_record jsonb;old_row jsonb;current_row jsonb;canonical jsonb;role_arg text;is_selected boolean;
begin
 if who is null or who is distinct from auth.uid() then raise exception 'Verified active account required' using errcode='42501';end if;
 if jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>20000 then raise exception 'Invalid match roster request' using errcode='22023';end if;
 sid:=args->>'seasonId';fid:=args->>'id';tid:=args->>'teamId';pid:=args->>'playerId';why:=nullif(btrim(coalesce(args->>'reason','')),'');
 if op in ('eligibility','approve-lineup','return-lineup') then
  role_arg:='manager';if not coalesce(league_seasons.is_admin(),false) then raise exception 'Verified manager required' using errcode='42501';end if;
 elsif op in ('attendance','save-lineup','submit-lineup') then
  role_arg:='captain';if league_seasons.match_captain_team_v2(sid,who) is distinct from tid or tid is null then raise exception 'Captain own team required' using errcode='42501';end if;
 else raise exception 'Unsupported operation' using errcode='22023';end if;

 -- Same pointer-first lock as matchops. Activation or kickoff cannot race
 -- a roster mutation, and each team has its own optimistic revision.
 perform 1 from league_seasons.current_pointer ptr where ptr.singleton and ptr.season_id=sid for update;
 if not found or not exists(select 1 from league_seasons.season_registry s where s.season_id=sid and s.status='active') then raise exception 'Active season required' using errcode='22023';end if;
 select * into m from league_seasons.match_v2 v where v.season_id=sid and v.fixture_id=fid for update;
 if not found or tid is null or tid not in (m.home_team_id,m.away_team_id) then raise exception 'Participating team required' using errcode='42501';end if;
 if m.status<>'scheduled' or m.match_date<(now() at time zone 'Asia/Tehran')::date then raise exception 'Lineup locked after kickoff' using errcode='22023';end if;
 if coalesce(args->>'expectedRevision','')!~'^(0|[1-9][0-9]{0,15})$' then raise exception 'Expected revision required' using errcode='40001';end if;
 expected:=(args->>'expectedRevision')::bigint;
 select * into r from league_seasons.match_team_state_v2 x where x.season_id=sid and x.fixture_id=fid and x.team_id=tid for update;
 if not found then
  if expected<>0 then raise exception 'Roster revision conflict' using errcode='40001';end if;
  insert into league_seasons.match_team_state_v2(season_id,fixture_id,team_id,updated_by) values(sid,fid,tid,who) returning * into r;
 end if;
 if expected is distinct from r.revision then raise exception 'Roster revision conflict' using errcode='40001';end if;
 old_record:=to_jsonb(r);
 if op in ('eligibility','attendance') then
  if pid is null or not exists(select 1 from league_seasons.season_roster x where x.season_id=sid and x.team_id=tid and x.player_id=pid) then raise exception 'Player outside own season team' using errcode='22023';end if;
  is_selected:=exists(select 1 from jsonb_array_elements(r.lineup_players) x where x->>'id'=pid);
  if op='eligibility' then
   if jsonb_typeof(args->'eligible') is distinct from 'boolean' or length(coalesce(why,'')) not between 5 and 500 then raise exception 'Eligibility and reason required' using errcode='22023';end if;
   select to_jsonb(e) into old_row from league_seasons.match_eligibility_v2 e where e.season_id=sid and e.fixture_id=fid and e.team_id=tid and e.player_id=pid;
   insert into league_seasons.match_eligibility_v2(season_id,fixture_id,team_id,player_id,eligible,reason,actor) values(sid,fid,tid,pid,(args->>'eligible')::boolean,why,who)
    on conflict(season_id,fixture_id,team_id,player_id) do update set eligible=excluded.eligible,reason=excluded.reason,actor=excluded.actor,updated_at=now() returning to_jsonb(match_eligibility_v2.*) into current_row;
   if args->'eligible'='false' and is_selected then r.lineup_status:='changes-requested';r.approved_by:=null;r.approval_reason:='Selected player is no longer eligible';end if;
  else
   if coalesce(args->>'status','') not in ('present','absent','unknown') then raise exception 'Invalid attendance state' using errcode='22023';end if;
   if args->>'status'='absent' and is_selected and r.lineup_status in ('draft','submitted','approved') then raise exception 'Remove player from lineup first' using errcode='22023';end if;
   select to_jsonb(a) into old_row from league_seasons.match_attendance_v2 a where a.season_id=sid and a.fixture_id=fid and a.team_id=tid and a.player_id=pid;
   insert into league_seasons.match_attendance_v2(season_id,fixture_id,team_id,player_id,status,actor) values(sid,fid,tid,pid,args->>'status',who)
    on conflict(season_id,fixture_id,team_id,player_id) do update set status=excluded.status,actor=excluded.actor,updated_at=now() returning to_jsonb(match_attendance_v2.*) into current_row;
  end if;
 elsif op in ('save-lineup','submit-lineup') then
  -- Clearing a draft is allowed; empty submitted or approved lineups are not.
  if op='save-lineup' and args->'players'='[]'::jsonb then canonical:='[]';
  else canonical:=league_seasons.match_validate_lineup_v2(sid,fid,tid,args->'players');end if;
  r.lineup_players:=canonical;r.lineup_status:=case when op='submit-lineup' then 'submitted' when canonical='[]' then 'none' else 'draft' end;
  r.approved_by:=null;r.approval_reason:=null;
 elsif op in ('approve-lineup','return-lineup') then
  if r.lineup_status<>'submitted' or length(coalesce(why,'')) not between 5 and 500 then raise exception 'Submitted lineup and review reason required' using errcode='22023';end if;
  if op='approve-lineup' then
   perform league_seasons.match_validate_lineup_v2(sid,fid,tid,r.lineup_players);r.lineup_status:='approved';r.approved_by:=who;
  else r.lineup_status:='changes-requested';r.approved_by:=null;end if;
  r.approval_reason:=why;
 end if;
 update league_seasons.match_team_state_v2 x set revision=x.revision+1,lineup_status=r.lineup_status,lineup_players=r.lineup_players,approved_by=r.approved_by,approval_reason=r.approval_reason,updated_by=who,updated_at=now()
 where x.season_id=sid and x.fixture_id=fid and x.team_id=tid returning to_jsonb(x.*) into new_record;
 insert into league_seasons.match_roster_history_v2(season_id,fixture_id,team_id,revision,actor,operation,reason,old_record,new_record)
  values(sid,fid,tid,expected+1,who,op,why,jsonb_build_object('lineup',old_record,'item',old_row),jsonb_build_object('lineup',new_record,'item',current_row));
 return public.league_match_roster_v2_view(sid,fid,role_arg);
end $$;

-- Snapshot kickoff roster from the approved lineup if present and still valid.
-- If an explicit season rule requires approval, block kickoff until both are
-- approved. Otherwise preserve prior league behavior, but never accept explicit
-- absences or ineligible players into the report's eligible kickoff roster.
create or replace function league_seasons.match_roster_kickoff_v2()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
declare tid text;r league_seasons.match_team_state_v2%rowtype;selected jsonb;rules jsonb;
begin
 if old.status<>'scheduled' or new.status<>'in_progress' then return new;end if;
 select s.rules into rules from league_seasons.season_registry s where s.season_id=new.season_id;
 foreach tid in array array[new.home_team_id,new.away_team_id] loop
  select * into r from league_seasons.match_team_state_v2 x where x.season_id=new.season_id and x.fixture_id=new.fixture_id and x.team_id=tid;
  if r.lineup_status='approved' then
   perform league_seasons.match_validate_lineup_v2(new.season_id,new.fixture_id,tid,r.lineup_players);
   select coalesce(jsonb_agg(x->>'id' order by x->>'id'),'[]') into selected from jsonb_array_elements(r.lineup_players) x;
  elsif rules->'requireApprovedLineups'='true'::jsonb then raise exception 'Approved lineup required for each team' using errcode='22023';
  else
   select coalesce(jsonb_agg(z.player_id order by z.player_id),'[]') into selected from league_seasons.season_roster z
    where z.season_id=new.season_id and z.team_id=tid and not exists(select 1 from league_seasons.match_eligibility_v2 e where e.season_id=z.season_id and e.fixture_id=new.fixture_id and e.team_id=tid and e.player_id=z.player_id and not e.eligible)
      and not exists(select 1 from league_seasons.match_attendance_v2 a where a.season_id=z.season_id and a.fixture_id=new.fixture_id and a.team_id=tid and a.player_id=z.player_id and a.status='absent');
  end if;
  if tid=new.home_team_id then new.home_roster:=selected;else new.away_roster:=selected;end if;
 end loop;
 return new;
end $$;
create trigger match_roster_kickoff_v2 before update on league_seasons.match_v2 for each row execute function league_seasons.match_roster_kickoff_v2();
revoke all on function league_seasons.match_roster_history_immutable_v2(),league_seasons.match_captain_team_v2(text,uuid),league_seasons.match_player_label_v2(text),league_seasons.match_validate_lineup_v2(text,text,text,jsonb),league_seasons.match_roster_kickoff_v2() from public,anon,authenticated;
revoke all on function public.league_match_roster_v2_view(text,text,text),public.league_match_roster_v2_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_match_roster_v2_view(text,text,text),public.league_match_roster_v2_action(text,jsonb) to authenticated;
commit;
