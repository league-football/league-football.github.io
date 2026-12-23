-- ADDITIVE SEASON 2 PROPOSAL. Depends on 20261223_season2_core_proposal.sql.
-- Run only against an isolated disposable database until the full release gate passes.
begin;
create table if not exists league_seasons.match_v2 (
 season_id text not null references league_seasons.season_registry(season_id),
 fixture_id text not null check(length(fixture_id) between 1 and 120),
 home_team_id text not null,away_team_id text not null,
 match_date date not null,slot integer not null check(slot between 2 and 5),
 competition text not null check(competition in ('league','cup')),
 cup_tie_id text,cup_leg integer,home_penalties integer check(home_penalties between 0 and 99),away_penalties integer check(away_penalties between 0 and 99),
 check ((competition='league' and cup_tie_id is null and cup_leg is null) or (competition='cup' and cup_tie_id is not null and length(cup_tie_id) between 1 and 120 and cup_leg in (1,2))),
 unique(season_id,cup_tie_id,cup_leg),
 check((home_penalties is null and away_penalties is null) or (status='approved' and competition='cup' and home_penalties is not null and away_penalties is not null and home_penalties<>away_penalties)),
 status text not null default 'scheduled' check(status in ('scheduled','in_progress','pending_review','approved','postponed','cancelled')),
 home_score integer check(home_score between 0 and 99),away_score integer check(away_score between 0 and 99),
 live_home_score integer check(live_home_score between 0 and 99),live_away_score integer check(live_away_score between 0 and 99),
 referee_uid uuid,home_roster jsonb not null default '[]'::jsonb,away_roster jsonb not null default '[]'::jsonb,revision bigint not null default 0 check(revision>=0),
 updated_at timestamptz not null default now(),updated_by uuid not null,
 primary key(season_id,fixture_id),unique(fixture_id),check(home_team_id<>away_team_id),
 foreign key(season_id,home_team_id) references league_seasons.season_teams(season_id,team_id),
 foreign key(season_id,away_team_id) references league_seasons.season_teams(season_id,team_id),
 check ((status='approved' and home_score is not null and away_score is not null) or (status<>'approved' and home_score is null and away_score is null))
);
create unique index if not exists match_v2_slot_unique on league_seasons.match_v2(season_id,match_date,slot) where status not in ('cancelled','postponed');
create table if not exists league_seasons.match_report_v2 (
 season_id text not null,fixture_id text not null,report_revision bigint not null,
 referee_uid uuid not null,home_score integer not null check(home_score between 0 and 99),away_score integer not null check(away_score between 0 and 99),
 home_penalties integer,away_penalties integer,
 goals jsonb not null check(jsonb_typeof(goals)='array'),cards jsonb not null check(jsonb_typeof(cards)='array'),
 notes text not null check(length(notes)<=1500),status text not null check(status in ('draft','submitted','approved','rejected','changes-requested')),
 reason text,reviewed_by uuid,updated_at timestamptz not null default now(),
 primary key(season_id,fixture_id,report_revision),foreign key(season_id,fixture_id) references league_seasons.match_v2(season_id,fixture_id)
);
create table if not exists league_seasons.match_history_v2 (
 id bigint generated always as identity primary key,season_id text not null,fixture_id text not null,
 actor uuid not null,op text not null,reason text,old_record jsonb,new_record jsonb not null,happened_at timestamptz not null default now()
);
create table if not exists league_seasons.match_holiday_v2 (
 season_id text not null references league_seasons.season_registry(season_id),day date not null,
 reason text not null,actor uuid not null,created_at timestamptz not null default now(),primary key(season_id,day)
);
create table if not exists league_seasons.match_points_adjustment_v2(
 season_id text not null,team_id text not null,request_id uuid not null,delta integer not null check(delta between -10000 and 10000 and delta<>0),
 reason text not null check(length(reason) between 5 and 500),actor uuid not null,updated_at timestamptz not null default now(),
 primary key(season_id,request_id),foreign key(season_id,team_id) references league_seasons.season_teams(season_id,team_id)
);
alter table league_seasons.match_points_adjustment_v2 enable row level security;
create table if not exists league_seasons.match_draw_v2(
 season_id text not null references league_seasons.season_registry(season_id),request_id uuid not null,seed text not null check(length(seed) between 1 and 120),
 fixtures jsonb not null,actor uuid not null,created_at timestamptz not null default now(),primary key(season_id,request_id)
);
alter table league_seasons.match_draw_v2 enable row level security;
alter table league_seasons.match_v2 enable row level security;
alter table league_seasons.match_report_v2 enable row level security;
alter table league_seasons.match_history_v2 enable row level security;
alter table league_seasons.match_holiday_v2 enable row level security;
revoke all on league_seasons.match_v2,league_seasons.match_report_v2,league_seasons.match_history_v2,league_seasons.match_holiday_v2,league_seasons.match_points_adjustment_v2,league_seasons.match_draw_v2 from public,anon,authenticated;

create or replace function league_seasons.match_projection_v2(m league_seasons.match_v2)
returns jsonb language sql stable set search_path=pg_catalog as $$
 select jsonb_build_object('id',m.fixture_id,'seasonId',m.season_id,'home',m.home_team_id,'away',m.away_team_id,'date',m.match_date,'slot',m.slot,'competition',m.competition,'status',m.status,'cupTieId',m.cup_tie_id,'cupLeg',m.cup_leg,'penalties',case when m.home_penalties is not null then jsonb_build_object('home',m.home_penalties,'away',m.away_penalties) end,'revision',m.revision,'official',m.status='approved',
 'homeScore',m.home_score,'awayScore',m.away_score,'liveHomeScore',case when m.status='in_progress' then m.live_home_score end,'liveAwayScore',case when m.status='in_progress' then m.live_away_score end,'serverUpdatedAt',m.updated_at)
$$;
create or replace function public.league_match_v2_list(sid text)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select coalesce(jsonb_agg(league_seasons.match_projection_v2(m)||case when m.status='approved' then jsonb_build_object('publicDetails',jsonb_build_object('approved',true,'goals',coalesce((select jsonb_agg(jsonb_build_object('team',g->>'team','scorerLabel',null,'ownGoal',coalesce(g->'ownGoal'='true',false))) from jsonb_array_elements(rr.goals) g),'[]'::jsonb))) else '{}'::jsonb end order by m.match_date,m.slot),'[]') from league_seasons.match_v2 m
 join league_seasons.season_registry r on r.season_id=m.season_id
 left join lateral (select v.goals from league_seasons.match_report_v2 v where v.season_id=m.season_id and v.fixture_id=m.fixture_id and v.status='approved' order by v.report_revision desc limit 1) rr on true
 where m.season_id=sid and r.status in ('active','paused','closed','archived')
$$;
create or replace function public.league_match_v2_schedule_policy(sid text)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('approved',r.rules->'approved','allowedWeekdays',r.rules->'allowedWeekdays','allowedSlots',r.rules->'allowedSlots','maxMeetings',r.rules->'maxMeetings',
 'excludedDates',coalesce(r.rules->'excludedDates','[]')||coalesce((select jsonb_agg(day::text) from league_seasons.match_holiday_v2 h where h.season_id=sid),'[]'))
 from league_seasons.season_registry r where r.season_id=sid and r.status='active'
$$;
create or replace function public.league_match_v2_standings(sid text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare cfg jsonb; ans jsonb; w bigint; d bigint; l bigint;
begin
 select rules into cfg from league_seasons.season_registry where season_id=sid and status in ('active','paused','closed','archived');
 if not found then return '[]'::jsonb;end if;
 if cfg->'approved' is distinct from 'true'::jsonb or jsonb_typeof(cfg->'tieBreakers') is distinct from 'array' or jsonb_array_length(cfg->'tieBreakers')=0
 or exists(select 1 from jsonb_array_elements_text(cfg->'tieBreakers') k where k not in ('goalDifference','goalsFor','wins')) or (select count(distinct value) from jsonb_array_elements_text(cfg->'tieBreakers'))<>jsonb_array_length(cfg->'tieBreakers') then
  raise exception 'Approved supported ranking rules required' using errcode='22023';end if;
 if coalesce(cfg->>'win','')!~'^[0-9]{1,4}$' or coalesce(cfg->>'draw','')!~'^[0-9]{1,4}$' or coalesce(cfg->>'loss','')!~'^[0-9]{1,4}$' then raise exception 'Approved points rules required' using errcode='22023';end if;
 w:=(cfg->>'win')::bigint;d:=(cfg->>'draw')::bigint;l:=(cfg->>'loss')::bigint;
 with rows as (
  select home_team_id team_id,home_score gf,away_score ga from league_seasons.match_v2 where season_id=sid and competition='league' and status='approved'
  union all select away_team_id,away_score,home_score from league_seasons.match_v2 where season_id=sid and competition='league' and status='approved'
 ), stats as (
  select t.team_id,t.initial_points,count(r.team_id) played,count(*) filter(where r.gf>r.ga) won,count(*) filter(where r.gf=r.ga) drawn,count(*) filter(where r.gf<r.ga) lost,
   coalesce(sum(r.gf),0)::bigint goals_for,coalesce(sum(r.ga),0)::bigint goals_against,coalesce((select sum(a.delta) from league_seasons.match_points_adjustment_v2 a where a.season_id=sid and a.team_id=t.team_id),0)::bigint adjustment
  from league_seasons.season_teams t left join rows r on r.team_id=t.team_id where t.season_id=sid group by t.team_id,t.initial_points
 ), scored as (
 select s.*,s.initial_points+w*s.won+d*s.drawn+l*s.lost+s.adjustment points, array(select case k.value when 'goalDifference' then s.goals_for-s.goals_against when 'goalsFor' then s.goals_for when 'wins' then s.won end from jsonb_array_elements_text(cfg->'tieBreakers') with ordinality k(value,ord) order by k.ord) tie_values from stats s
 ), ranked as (
 select *,dense_rank() over(order by points desc,tie_values desc) rank_value from scored)
 select coalesce(jsonb_agg(jsonb_build_object('teamId',team_id,'played',played,'won',won,'drawn',drawn,'lost',lost,'goalsFor',goals_for,'goalsAgainst',goals_against,'goalDifference',goals_for-goals_against,'points',points,'initialPoints',initial_points,'adjustment',adjustment,'rank',rank_value) order by rank_value,team_id),'[]') into ans from ranked;
 return ans;
end $$;
create or replace function league_seasons.match_referee_v2(sid text,uid_arg uuid,h text,a text)
returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists (select 1 from league_ops.referees ref join auth.users u on u.id=ref.user_id
 where ref.user_id=uid_arg and ref.active and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and not exists(select 1 from league_player_v1.account_restrictions ar where ar.uid=uid_arg)
 and not exists(select 1 from league_player_v1.bindings b join league_seasons.season_roster r on r.season_id=sid and r.player_id=b.player_id where b.uid=uid_arg and r.team_id in (h,a))
 and not exists(select 1 from league_market.captain_accounts ca join league_seasons.season_teams t on t.season_id=sid and (t.name=ca.team or t.team_id=ca.team) where ca.user_id=uid_arg and t.team_id in (h,a)))
$$;
create or replace function league_seasons.match_schedule_guard_v2(sid text,fid text,h text,a text,dt date,z integer)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare cfg jsonb; start_d date; end_d date;
begin
 select rules,start_date,end_date into cfg,start_d,end_d from league_seasons.season_registry where season_id=sid;
 -- No implied competition policy: missing days or slots block writes.
 if cfg->'approved' is distinct from 'true'::jsonb or jsonb_typeof(cfg->'excludedDates') is distinct from 'array' or jsonb_typeof(cfg->'allowedWeekdays') is distinct from 'array' or jsonb_typeof(cfg->'allowedSlots') is distinct from 'array' then
 raise exception 'Approved schedule rules required' using errcode='22023';end if;
 if dt<start_d or (end_d is not null and dt>end_d) then raise exception 'Date outside season' using errcode='22023';end if;
 if not cfg->'allowedWeekdays' @> jsonb_build_array(extract(dow from dt)::integer) or not cfg->'allowedSlots' @> jsonb_build_array(z) then raise exception 'Disallowed day/slot' using errcode='22023';end if;
 if cfg->'excludedDates' @> jsonb_build_array(dt::text) or exists(select 1 from league_seasons.match_holiday_v2 where season_id=sid and day=dt) then raise exception 'Holiday' using errcode='22023';end if;
 if exists(select 1 from league_seasons.match_v2 m where m.season_id=sid and m.fixture_id<>fid and m.match_date=dt and m.slot=z and m.status not in ('cancelled','postponed')) then raise exception 'Occupied slot' using errcode='22023';end if;
 if exists(select 1 from unnest(array[h,a]) t(team_id) where (select count(*) from league_seasons.match_v2 m where m.season_id=sid and m.fixture_id<>fid and m.match_date=dt and m.status not in ('cancelled','postponed') and t.team_id in (m.home_team_id,m.away_team_id))>=3) then raise exception 'Daily cap exceeded' using errcode='22023';end if;
end $$;

create or replace function public.league_match_v2_action(op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid(); mgr boolean:=league_seasons.is_admin(); sid text;fid text;expected bigint;
 m league_seasons.match_v2%rowtype; old_m jsonb; r league_seasons.match_report_v2%rowtype;
 why text; dt date;z integer;h text;a text;ref uuid; home_n integer;away_n integer;
 g jsonb; goals_n jsonb; cards_n jsonb; hg integer:=0;ag integer:=0; expected_team text; player_key text; state_target text; cfg jsonb; cup_policy jsonb; leg_n integer; tie_key text; hp integer; ap integer; first_leg league_seasons.match_v2%rowtype;
 lo date;hi date;selected jsonb:='[]';expected_set jsonb; private_report jsonb;
begin
 if who is null or who is distinct from auth.uid() then raise exception 'Authentication required' using errcode='42501';end if;
 if jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>50000 then raise exception 'Invalid payload' using errcode='22023';end if;
 sid:=args->>'seasonId';fid:=args->>'id';why:=nullif(btrim(coalesce(args->>'reason','')),'');
 if sid is null or length(sid)>40 then raise exception 'Invalid season' using errcode='22023';end if;
 -- All mutations for the active season are serialized. Lock the pointer before
 -- registry state so a concurrent activation cannot move writes into another season.
 perform 1 from league_seasons.current_pointer ptr where ptr.singleton and ptr.season_id=sid for update;
 if not found or not exists(select 1 from league_seasons.season_registry sr where sr.season_id=sid and sr.status='active') then raise exception 'Not active season' using errcode='22023';end if;
 if op in ('create','assign','postpone','cancel','reschedule','bulk-preview','bulk-apply','review','correct','referee-suggestions','points-adjust','bulk-create') and not coalesce(mgr,false) then raise exception 'Manager required' using errcode='42501';end if;
 if op in ('bulk-preview','bulk-apply') then
  lo:=(args->>'from')::date;hi:=(args->>'to')::date;state_target:=args->>'status';
  if lo is null or hi is null or lo>hi or hi-lo>90 or coalesce(state_target,'') not in ('cancelled','postponed') or length(coalesce(why,'')) not between 5 and 500 then raise exception 'Invalid bulk request' using errcode='22023';end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',v.fixture_id,'revision',v.revision) order by v.fixture_id),'[]') into selected from league_seasons.match_v2 v
   where v.season_id=sid and v.match_date between lo and hi and (v.status='scheduled' or (v.status='in_progress' and state_target='postponed'));
  if op='bulk-preview' then return jsonb_build_object('affected',selected);end if;
  expected_set:=args->'expected';
  if expected_set is distinct from selected then raise exception 'Bulk preview stale' using errcode='40001';end if;
  insert into league_seasons.match_holiday_v2(season_id,day,reason,actor) select sid,lo+n,why,who from generate_series(0,hi-lo) n on conflict(season_id,day) do nothing;
  for m in select * from league_seasons.match_v2 v where v.season_id=sid and exists(select 1 from jsonb_array_elements(selected) e where e->>'id'=v.fixture_id) order by v.fixture_id loop
   old_m:=to_jsonb(m);
   update league_seasons.match_v2 v set status=state_target,revision=v.revision+1,updated_by=who,updated_at=now(),live_home_score=null,live_away_score=null where v.season_id=sid and v.fixture_id=m.fixture_id returning * into m;
   insert into league_seasons.match_history_v2(season_id,fixture_id,actor,op,reason,old_record,new_record) values(sid,m.fixture_id,who,op,why,old_m,to_jsonb(m));
  end loop;return jsonb_build_object('affected',selected);
 end if;
 if op='bulk-create' then
  if jsonb_typeof(args->'fixtures') is distinct from 'array' or jsonb_array_length(args->'fixtures') not between 1 and 128 or length(coalesce(args->>'seed','')) not between 1 and 120 then raise exception 'Invalid draw batch' using errcode='22023';end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',v.fixture_id,'revision',v.revision) order by v.fixture_id collate "C"),'[]') into selected from league_seasons.match_v2 v where v.season_id=sid;
  if args->'expected' is distinct from selected then raise exception 'Draw preview stale' using errcode='40001';end if;
  for g in select value from jsonb_array_elements(args->'fixtures') loop
   if jsonb_typeof(g) is distinct from 'object' or g->>'competition' is distinct from 'league' then raise exception 'Draw supports league fixtures only' using errcode='22023';end if;
   perform public.league_match_v2_action('create',g||jsonb_build_object('seasonId',sid));
  end loop;
  insert into league_seasons.match_draw_v2(season_id,request_id,seed,fixtures,actor) values(sid,(args->>'requestId')::uuid,args->>'seed',args->'fixtures',who);
  return public.league_match_v2_list(sid);
 end if;
 if op='points-adjust' then
  if coalesce(args->>'delta','')!~'^-?[0-9]{1,5}$' or length(coalesce(why,'')) not between 5 and 500 then raise exception 'Adjustment requires signed integer and reason' using errcode='22023';end if;
  insert into league_seasons.match_points_adjustment_v2(season_id,team_id,request_id,delta,reason,actor) values(sid,args->>'teamId',(args->>'requestId')::uuid,(args->>'delta')::integer,why,who);
  return public.league_match_v2_standings(sid);
 end if;
 if fid is null or length(fid) not between 1 and 120 then raise exception 'Invalid fixture id' using errcode='22023';end if;
 if op='create' then
  -- Legacy records use fixture ID alone. Preserve global identity across all seasons.
  if exists(select 1 from league_private.snapshot ss cross join lateral jsonb_array_elements(case when jsonb_typeof(ss.state#>'{league,weeklyFixtures}')='array' then ss.state#>'{league,weeklyFixtures}' else '[]'::jsonb end) f where f->>'id'=fid)
   or exists(select 1 from league_seasons.archives ar cross join lateral jsonb_array_elements(case when jsonb_typeof(ar.payload#>'{state,league,weeklyFixtures}')='array' then ar.payload#>'{state,league,weeklyFixtures}' else '[]'::jsonb end) f where f->>'id'=fid) then raise exception 'Fixture id already exists in legacy history' using errcode='22023';end if;
  h:=args->>'home';a:=args->>'away';dt:=(args->>'date')::date;z:=(args->>'slot')::integer;
  if dt is null or z is null or z not between 2 and 5 or h is null or a is null or h=a then raise exception 'Invalid fixture' using errcode='22023';end if;
  if not exists(select 1 from league_seasons.season_teams t where t.season_id=sid and t.team_id=h) or not exists(select 1 from league_seasons.season_teams t where t.season_id=sid and t.team_id=a) then raise exception 'Invalid teams' using errcode='22023';end if;
  perform league_seasons.match_schedule_guard_v2(sid,fid,h,a,dt,z);
  if args->>'competition'='league' then
   select rules into cfg from league_seasons.season_registry where season_id=sid;
   if cfg->'maxMeetings' is not null and cfg->'maxMeetings'<>'null'::jsonb then
    if coalesce(cfg->>'maxMeetings','')!~'^([1-9]|1[0-9]|20)$' then raise exception 'Invalid maximum meetings policy' using errcode='22023';end if;
    if (select count(*) from league_seasons.match_v2 v where v.season_id=sid and v.competition='league' and v.status<>'cancelled' and ((v.home_team_id=h and v.away_team_id=a) or (v.home_team_id=a and v.away_team_id=h))) >= (cfg->>'maxMeetings')::integer then raise exception 'Maximum meetings exceeded' using errcode='22023';end if;
   end if;
  end if;
  if args->>'competition'='cup' then
   select rules->'cupFormat' into cup_policy from league_seasons.season_registry where season_id=sid;
   if jsonb_typeof(cup_policy) is distinct from 'object' or coalesce(cup_policy->>'legs','') not in ('1','2') or coalesce(cup_policy->>'penaltyPolicy','') not in ('allowed','not-allowed') then raise exception 'Approved cup format required' using errcode='22023';end if;
   tie_key:=args->>'cupTieId';leg_n:=(args->>'cupLeg')::integer;
   if tie_key is null or length(tie_key) not between 1 and 120 or leg_n is null or leg_n not between 1 and (cup_policy->>'legs')::integer then raise exception 'Invalid cup tie' using errcode='22023';end if;
   if leg_n=2 then
    select * into first_leg from league_seasons.match_v2 v where v.season_id=sid and v.cup_tie_id=tie_key and v.cup_leg=1;
    if not found or first_leg.home_team_id<>a or first_leg.away_team_id<>h or first_leg.match_date>dt or (first_leg.match_date=dt and first_leg.slot>=z) then raise exception 'Invalid return leg' using errcode='22023';end if;
   end if;
  end if;
  insert into league_seasons.match_v2(season_id,fixture_id,home_team_id,away_team_id,match_date,slot,competition,cup_tie_id,cup_leg,updated_by) values(sid,fid,h,a,dt,z,args->>'competition',tie_key,leg_n,who) returning * into m;
  insert into league_seasons.match_history_v2(season_id,fixture_id,actor,op,new_record) values(sid,fid,who,op,to_jsonb(m));return league_seasons.match_projection_v2(m);
 end if;
 select * into m from league_seasons.match_v2 v where v.season_id=sid and v.fixture_id=fid;
 if not found then raise exception 'Fixture not found' using errcode='22023';end if;
 -- Read relevant report only to assigned active referee, or manager.
 if op='private-report' then
  if not coalesce(mgr,false) and (who is distinct from m.referee_uid or not league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id)) then raise exception 'Permission denied' using errcode='42501';end if;
  select to_jsonb(q) into private_report from (select report_revision,home_score,away_score,home_penalties,away_penalties,goals,cards,notes,status,reason,updated_at from league_seasons.match_report_v2 v where v.season_id=sid and v.fixture_id=fid order by report_revision desc limit 1) q;
  return jsonb_build_object('match',league_seasons.match_projection_v2(m),'report',private_report);
 end if;
 if op='referee-suggestions' then
  return jsonb_build_object('referees',coalesce((select jsonb_agg(jsonb_build_object('id',ref.user_id,'label',ref.label,'assignmentCount',(select count(*) from league_seasons.match_v2 v where v.season_id=sid and v.referee_uid=ref.user_id and v.status not in ('cancelled','postponed'))) order by (select count(*) from league_seasons.match_v2 q where q.season_id=sid and q.referee_uid=ref.user_id and q.status not in ('cancelled','postponed')),ref.user_id) from league_ops.referees ref where league_seasons.match_referee_v2(sid,ref.user_id,m.home_team_id,m.away_team_id) and not exists(select 1 from league_seasons.match_v2 v where v.season_id=sid and v.fixture_id<>fid and v.match_date=m.match_date and v.slot=m.slot and v.referee_uid=ref.user_id and v.status not in ('cancelled','postponed'))),'[]'));
 end if;
 expected:=(args->>'expectedRevision')::bigint;
 if expected is distinct from m.revision then raise exception 'Revision conflict' using errcode='40001';end if;
 old_m:=to_jsonb(m);
 if op='assign' then
  ref:=(args->>'refereeUid')::uuid;
  if m.status<>'scheduled' or ref is null or not league_seasons.match_referee_v2(sid,ref,m.home_team_id,m.away_team_id) then raise exception 'Ineligible referee' using errcode='22023';end if;
  if m.referee_uid is not null and m.referee_uid<>ref and length(coalesce(why,'')) not between 5 and 500 then raise exception 'Change reason required' using errcode='22023';end if;
  if exists(select 1 from league_seasons.match_v2 v where v.season_id=sid and v.fixture_id<>fid and v.match_date=m.match_date and v.slot=m.slot and v.referee_uid=ref and v.status not in ('cancelled','postponed')) then raise exception 'Referee unavailable' using errcode='22023';end if;
  m.referee_uid:=ref;
 elsif op in ('start','live-score','submit','save-draft','correct') then
  if not coalesce(mgr,false) and (who is distinct from m.referee_uid or not league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id)) then raise exception 'Assigned referee required' using errcode='42501';end if;
  if op='start' then
   if m.status<>'scheduled' or m.referee_uid is null or not league_seasons.match_referee_v2(sid,m.referee_uid,m.home_team_id,m.away_team_id) or m.match_date<>(now() at time zone 'Asia/Tehran')::date then raise exception 'Match not ready' using errcode='22023';end if;
   select coalesce(jsonb_agg(srp.player_id order by srp.player_id),'[]') into m.home_roster from league_seasons.season_roster srp where srp.season_id=sid and srp.team_id=m.home_team_id;
   select coalesce(jsonb_agg(srp.player_id order by srp.player_id),'[]') into m.away_roster from league_seasons.season_roster srp where srp.season_id=sid and srp.team_id=m.away_team_id;
   m.status:='in_progress';
  elsif op='live-score' then
   if m.status<>'in_progress' then raise exception 'Match not live' using errcode='22023';end if;
   home_n:=(args->>'homeScore')::integer;away_n:=(args->>'awayScore')::integer;
   if home_n is null or away_n is null or home_n not between 0 and 99 or away_n not between 0 and 99 then raise exception 'Invalid score' using errcode='22023';end if;
   m.live_home_score:=home_n;m.live_away_score:=away_n;
  else
   if op in ('submit','save-draft') and (who is distinct from m.referee_uid or not league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id) or m.status<>'in_progress') then raise exception 'Assigned referee and live match required' using errcode='42501';
   elsif op='correct' and (m.status<>'approved' or length(coalesce(why,'')) not between 5 and 500 or m.referee_uid is null) then raise exception 'Approved match and correction reason required' using errcode='22023';end if;
   if op='correct' and m.competition='cup' and m.cup_leg=1 and exists(select 1 from league_seasons.match_v2 other_leg where other_leg.season_id=sid and other_leg.cup_tie_id=m.cup_tie_id and other_leg.cup_leg=2 and other_leg.status='approved') then raise exception 'Completed two-leg tie requires joint reviewed correction' using errcode='22023';end if;
   home_n:=(args->>'homeScore')::integer;away_n:=(args->>'awayScore')::integer;goals_n:=args->'goals';cards_n:=args->'cards';
   if home_n is null or away_n is null or home_n not between 0 and 99 or away_n not between 0 and 99 or jsonb_typeof(goals_n) is distinct from 'array' or jsonb_typeof(cards_n) is distinct from 'array' or jsonb_array_length(goals_n)>198 or jsonb_array_length(cards_n)>100 then raise exception 'Invalid report' using errcode='22023';end if;
   for g in select value from jsonb_array_elements(goals_n) loop
    if jsonb_typeof(g) is distinct from 'object' or coalesce(g->>'team','') not in ('home','away') then raise exception 'Invalid goal' using errcode='22023';end if;
    if g->>'team'='home' then hg:=hg+1;expected_team:=case when g->'ownGoal'='true' then m.away_team_id else m.home_team_id end;else ag:=ag+1;expected_team:=case when g->'ownGoal'='true' then m.home_team_id else m.away_team_id end;end if;
    player_key:=g->>'scorerId';
    if player_key is not null and not (case when expected_team=m.home_team_id then m.home_roster else m.away_roster end @> jsonb_build_array(player_key)) then raise exception 'Invalid scorer' using errcode='22023';end if;
   end loop;
   if hg<>home_n or ag<>away_n then raise exception 'Goal total mismatch' using errcode='22023';end if;
   for g in select value from jsonb_array_elements(cards_n) loop
    if jsonb_typeof(g) is distinct from 'object' or coalesce(g->>'type','') not in ('yellow','red') or not ((m.home_roster||m.away_roster) @> jsonb_build_array(g->>'playerId')) then raise exception 'Invalid card' using errcode='22023';end if;
   end loop;
   hp:=(args->>'homePenalties')::integer;ap:=(args->>'awayPenalties')::integer;
   if hp is not null or ap is not null then
    select rules->'cupFormat' into cup_policy from league_seasons.season_registry where season_id=sid;
    if m.competition<>'cup' or hp is null or ap is null or hp not between 0 and 99 or ap not between 0 and 99 or hp=ap or cup_policy->>'penaltyPolicy' is distinct from 'allowed' or m.cup_leg is distinct from (cup_policy->>'legs')::integer then raise exception 'Invalid penalties' using errcode='22023';end if;
    if m.cup_leg=2 then
     select * into first_leg from league_seasons.match_v2 v where v.season_id=sid and v.cup_tie_id=m.cup_tie_id and v.cup_leg=1;
     if not found or first_leg.status<>'approved' or home_n+first_leg.away_score<>away_n+first_leg.home_score then raise exception 'Aggregate not tied' using errcode='22023';end if;
    elsif home_n<>away_n then raise exception 'Score not tied' using errcode='22023';end if;
   end if;
   -- Store only allowed event fields (arbitrary client event properties are dropped).
   select coalesce(jsonb_agg(jsonb_build_object('team',ev.value->>'team','scorerId',ev.value->>'scorerId','ownGoal',coalesce(ev.value->'ownGoal'='true',false))),'[]') into goals_n from jsonb_array_elements(goals_n) ev;
   select coalesce(jsonb_agg(jsonb_build_object('type',ev.value->>'type','playerId',ev.value->>'playerId')),'[]') into cards_n from jsonb_array_elements(cards_n) ev;
   insert into league_seasons.match_report_v2(season_id,fixture_id,report_revision,referee_uid,home_score,away_score,home_penalties,away_penalties,goals,cards,notes,status,reason,reviewed_by) values(sid,fid,m.revision+1,m.referee_uid,home_n,away_n,hp,ap,goals_n,cards_n,coalesce(args->>'notes',''),case when op='correct' then 'approved' when op='save-draft' then 'draft' else 'submitted' end,case when op='correct' then why end,case when op='correct' then who end);
   if op='correct' then m.home_score:=home_n;m.away_score:=away_n;m.home_penalties:=hp;m.away_penalties:=ap;
   elsif op='submit' then m.status:='pending_review';end if;
   m.live_home_score:=null;m.live_away_score:=null;
  end if;
 elsif op='review' then
  if m.status<>'pending_review' or length(coalesce(why,'')) not between 5 and 500 or coalesce(args->>'decision','') not in ('approved','rejected','changes-requested') then raise exception 'Invalid review' using errcode='22023';end if;
  select * into r from league_seasons.match_report_v2 v where v.season_id=sid and v.fixture_id=fid and v.status='submitted' order by report_revision desc limit 1 for update;
  if not found or r.referee_uid is distinct from m.referee_uid then raise exception 'Report stale' using errcode='40001';end if;
  if args->>'decision'='approved' and r.home_penalties is not null and m.cup_leg=2 then
   select * into first_leg from league_seasons.match_v2 v where v.season_id=sid and v.cup_tie_id=m.cup_tie_id and v.cup_leg=1;
   if not found or first_leg.status<>'approved' or r.home_score+first_leg.away_score<>r.away_score+first_leg.home_score then raise exception 'Aggregate changed before approval' using errcode='40001';end if;
  end if;
  update league_seasons.match_report_v2 v set status=args->>'decision',reason=why,reviewed_by=who,updated_at=now() where v.season_id=sid and v.fixture_id=fid and v.report_revision=r.report_revision;
  if args->>'decision'='approved' then m.status:='approved';m.home_score:=r.home_score;m.away_score:=r.away_score;m.home_penalties:=r.home_penalties;m.away_penalties:=r.away_penalties;else m.status:='in_progress';end if;
 elsif op in ('postpone','cancel','reschedule') then
  if length(coalesce(why,'')) not between 5 and 500 then raise exception 'Reason required' using errcode='22023';end if;
  if op='postpone' and m.status in ('scheduled','in_progress') then m.status:='postponed';m.live_home_score:=null;m.live_away_score:=null;
  elsif op='cancel' and m.status in ('scheduled','postponed') then m.status:='cancelled';m.live_home_score:=null;m.live_away_score:=null;
  elsif op='reschedule' and m.status='postponed' then
   dt:=(args->>'date')::date;z:=(args->>'slot')::integer;
   if dt is null or z is null or z not between 2 and 5 then raise exception 'Invalid schedule' using errcode='22023';end if;
   perform league_seasons.match_schedule_guard_v2(sid,fid,m.home_team_id,m.away_team_id,dt,z);
   if m.competition='cup' then
    if exists(select 1 from league_seasons.match_v2 v where v.season_id=sid and v.cup_tie_id=m.cup_tie_id and v.cup_leg<>m.cup_leg and ((m.cup_leg=2 and (v.match_date,v.slot)>=(dt,z)) or (m.cup_leg=1 and (v.match_date,v.slot)<=(dt,z)))) then raise exception 'Invalid cup leg order' using errcode='22023';end if;
   end if;
   m.match_date:=dt;m.slot:=z;m.status:='scheduled';m.referee_uid:=null;
  else raise exception 'Invalid transition' using errcode='22023';end if;
 else raise exception 'Unknown operation' using errcode='22023';end if;
 update league_seasons.match_v2 v set status=m.status,match_date=m.match_date,slot=m.slot,referee_uid=m.referee_uid,home_roster=m.home_roster,away_roster=m.away_roster,home_score=m.home_score,away_score=m.away_score,home_penalties=m.home_penalties,away_penalties=m.away_penalties,live_home_score=m.live_home_score,live_away_score=m.live_away_score,revision=v.revision+1,updated_by=who,updated_at=now() where v.season_id=sid and v.fixture_id=fid returning * into m;
 insert into league_seasons.match_history_v2(season_id,fixture_id,actor,op,reason,old_record,new_record) values(sid,fid,who,op,why,old_m,to_jsonb(m));
 return league_seasons.match_projection_v2(m);
end $$;
revoke all on function league_seasons.match_projection_v2(league_seasons.match_v2),league_seasons.match_referee_v2(text,uuid,text,text),league_seasons.match_schedule_guard_v2(text,text,text,text,date,integer) from public,anon,authenticated;
revoke all on function public.league_match_v2_action(text,jsonb),public.league_match_v2_list(text),public.league_match_v2_standings(text),public.league_match_v2_schedule_policy(text) from public,anon,authenticated;
grant execute on function public.league_match_v2_action(text,jsonb) to authenticated;
grant execute on function public.league_match_v2_list(text),public.league_match_v2_standings(text),public.league_match_v2_schedule_policy(text) to anon,authenticated;
commit;
