-- Staging proposal. No production data is written by applying this migration.
-- Activation is fail-closed until a trusted release operator certifies the exact
-- draft and snapshot revisions, production adapters, tests and restore. The
-- public/browser RPC cannot create or modify release certificates.
begin;
create schema if not exists league_seasons;
create table league_seasons.season_registry (
 season_id text primary key check (season_id ~ '^[A-Za-z0-9_-]{1,40}$'),
 title text not null check (char_length(btrim(title)) between 2 and 80),
 status text not null default 'draft' check (status in ('draft','ready','active','paused','closed','archived')),
 start_date date not null, end_date date check (end_date is null or end_date>=start_date),
 rules jsonb not null default '{}' check(jsonb_typeof(rules)='object'),
 revision bigint not null default 0 check(revision>=0), actor uuid not null,
 changed_at timestamptz not null default now()
);
create unique index season_core_one_active on league_seasons.season_registry ((1)) where status in ('active','paused');
create table league_seasons.season_teams (
 season_id text not null references league_seasons.season_registry on delete restrict,
 team_id text not null check(team_id~'^[A-Za-z0-9_-]{1,40}$'),
 name text not null check(char_length(btrim(name)) between 1 and 80),
 captain_id text check(char_length(captain_id) between 1 and 160),
 initial_budget bigint check(initial_budget between 0 and 999999999),
 initial_points bigint check(initial_points between 0 and 999999999),
 primary key(season_id,team_id),unique(season_id,name),unique(season_id,captain_id)
);
create table league_seasons.season_roster (
 season_id text not null, player_id text not null check(char_length(player_id) between 1 and 160),team_id text not null,
 primary key(season_id,player_id), foreign key(season_id,team_id) references league_seasons.season_teams on delete restrict
);
create index season_roster_team_idx on league_seasons.season_roster(season_id,team_id);
create table league_seasons.current_pointer (
 singleton boolean primary key default true check(singleton),season_id text not null references league_seasons.season_registry
);
create table league_seasons.season_initial_ledger (
 season_id text not null, team_id text not null, kind text not null check(kind in ('budget','points')),
 amount bigint not null check(amount between 0 and 999999999), actor uuid not null, placed_at timestamptz not null default now(),
 primary key(season_id,team_id,kind), foreign key(season_id,team_id) references league_seasons.season_teams
);
create table league_seasons.season_honors (
 season_id text not null references league_seasons.season_registry, honor_id text not null check(honor_id~'^[A-Za-z0-9_-]{1,80}$'),
 kind text not null check(kind in ('champion','place','cup','team_award')),
 team_id text not null, label text not null check(char_length(btrim(label)) between 1 and 120),
 source_ref text not null check(char_length(btrim(source_ref)) between 1 and 180), actor uuid not null, awarded_at timestamptz not null default now(),
 primary key(season_id,honor_id), foreign key(season_id,team_id) references league_seasons.season_teams
);
create unique index season_one_champion on league_seasons.season_honors(season_id) where kind='champion';
create table league_seasons.activation_baseline (
 season_id text primary key references league_seasons.season_registry, previous_season_id text not null,
 source_revision bigint not null, previous_state jsonb not null, actor uuid not null, recorded_at timestamptz not null default now()
);
create table league_seasons.release_certificates (
 season_id text primary key references league_seasons.season_registry, draft_revision bigint not null, snapshot_revision bigint not null,
 artifact_sha text not null check(artifact_sha~'^[0-9a-f]{40,64}$'), backup_restore_ref text not null check(char_length(btrim(backup_restore_ref))>10),
 full_suite_ref text not null check(char_length(btrim(full_suite_ref))>10), role_adapters_ref text not null check(char_length(btrim(role_adapters_ref))>10),
 -- Trusted deployment operator supplies the independently reviewed, synthetic-tested
 -- transition projection for the exact actual snapshot/draft. It is never browser supplied.
 next_state jsonb not null check(jsonb_typeof(next_state)='object'), verified_at timestamptz not null default now()
);
create table league_seasons.season_events (
 season_id text not null references league_seasons.season_registry, revision bigint not null, operation text not null,
 actor uuid not null, request_key uuid not null, arguments jsonb not null, occurred_at timestamptz not null default now(),
 primary key(season_id,revision),unique(actor,request_key)
);
do $$ declare t text;begin foreach t in array array['season_registry','season_teams','season_roster','current_pointer','season_initial_ledger','season_honors','activation_baseline','release_certificates','season_events'] loop
 execute format('alter table league_seasons.%I enable row level security',t);
 execute format('revoke all on league_seasons.%I from public,anon,authenticated',t);
end loop;end $$;

create function league_seasons.core_manager() returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select coalesce(auth.uid() is not null and league_player_v1.active_uid() is not distinct from auth.uid() and league_seasons.is_admin(),false)
$$;
revoke all on function league_seasons.core_manager() from public,anon,authenticated;
-- Explicit contract policy: team identifiers belong to this season, never a
-- previous team name; empty one-step scope is allowed only as an explicit array.
create function league_seasons.contract_policy_shape_valid(policy jsonb) returns boolean
language plpgsql immutable set search_path=pg_catalog as $$
begin
 return coalesce(jsonb_typeof(policy)='object' and policy->'approved'='true'::jsonb and policy->>'approvalMode'='any-manager'
 and jsonb_typeof(policy->'durations')='array' and jsonb_array_length(policy->'durations') between 1 and 7
 and not exists(select 1 from jsonb_array_elements(policy->'durations') v where jsonb_typeof(v)<>'string' or (v#>>'{}') not in ('3','7','14','30','60','90','season'))
 and (select count(distinct value) from jsonb_array_elements(policy->'durations'))=jsonb_array_length(policy->'durations')
 and jsonb_typeof(policy->'oneStepTeamIds')='array' and jsonb_array_length(policy->'oneStepTeamIds')<=64
 and not exists(select 1 from jsonb_array_elements(policy->'oneStepTeamIds') v where jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^[A-Za-z0-9_-]{1,40}$')
 and (select count(distinct value) from jsonb_array_elements(policy->'oneStepTeamIds'))=jsonb_array_length(policy->'oneStepTeamIds'),false);
exception when others then return false;end $$;
create function league_seasons.contract_policy_v2(sid text) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog as $$
declare policy jsonb;
begin
 select rules->'contractPolicy' into policy from league_seasons.season_registry where season_id=sid;
 if not league_seasons.contract_policy_shape_valid(policy) then return null;end if;
 if exists(select 1 from jsonb_array_elements(policy->'oneStepTeamIds') v where not exists(select 1 from league_seasons.season_teams t where t.season_id=sid and t.team_id=v#>>'{}')) then return null;end if;
 return policy;
end $$;
revoke all on function league_seasons.contract_policy_shape_valid(jsonb),league_seasons.contract_policy_v2(text) from public,anon,authenticated;
create function league_seasons.core_rules_valid(v jsonb) returns boolean language plpgsql immutable set search_path=pg_catalog as $$
begin
 -- No implicit defaults or client assertions of completed verification.
 return coalesce(jsonb_typeof(v)='object' and v->'approved'='true'::jsonb
 and v->>'budgetCarryover'='none' and v->>'contractCarryover'='reviewed' and v->>'suspensionCarryover'='reviewed'
 and league_seasons.contract_policy_shape_valid(v->'contractPolicy')
 and jsonb_typeof(v->'competitionFormat')='string' and char_length(btrim(v->>'competitionFormat')) between 3 and 120
 and jsonb_typeof(v->'tieBreakers')='array' and jsonb_array_length(v->'tieBreakers') between 1 and 3
 and not exists(select 1 from jsonb_array_elements(v->'tieBreakers') k where jsonb_typeof(k)<>'string' or (k#>>'{}') not in ('goalDifference','goalsFor','wins'))
 and (select count(distinct k) from jsonb_array_elements(v->'tieBreakers') k)=jsonb_array_length(v->'tieBreakers')
 -- Explicit decision needed before any lineup/award operation is enabled.
 and jsonb_typeof(v->'requireApprovedLineups')='boolean'
 and v->>'awardWeekBasis'='season_start'
 and jsonb_typeof(v->'awardPositions')='array' and jsonb_array_length(v->'awardPositions') between 1 and 32
 and not exists(select 1 from jsonb_array_elements(v->'awardPositions') k where jsonb_typeof(k)<>'string' or char_length(k#>>'{}') not between 1 and 40 or btrim(k#>>'{}')<>(k#>>'{}'))
 and (select count(distinct lower(btrim(k#>>'{}'))) from jsonb_array_elements(v->'awardPositions') k)=jsonb_array_length(v->'awardPositions')
 -- A separate pair cap is optional; when supplied it must be a supported integer, never silently defaulted.
 and (v->'maxMeetings' is null or v->'maxMeetings'='null'::jsonb or (jsonb_typeof(v->'maxMeetings')='number' and v->>'maxMeetings'~'^([1-9]|1[0-9]|20)$'))
 and (v->>'minRoster')~'^[1-9][0-9]?$' and (v->>'championTarget')~'^[1-9][0-9]{0,8}$'
 and jsonb_typeof(v->'allowedSlots')='array' and jsonb_array_length(v->'allowedSlots') between 1 and 4 and not exists(select 1 from jsonb_array_elements(v->'allowedSlots') z where jsonb_typeof(z)<>'number' or z::text not in ('2','3','4','5')) and (select count(distinct z) from jsonb_array_elements(v->'allowedSlots') z)=jsonb_array_length(v->'allowedSlots')
 and jsonb_typeof(v->'allowedWeekdays')='array' and jsonb_array_length(v->'allowedWeekdays') between 1 and 7 and not exists(select 1 from jsonb_array_elements(v->'allowedWeekdays') z where jsonb_typeof(z)<>'number' or z::text not in ('0','1','2','3','4','5','6')) and (select count(distinct z) from jsonb_array_elements(v->'allowedWeekdays') z)=jsonb_array_length(v->'allowedWeekdays')
 and jsonb_typeof(v->'excludedDates')='array' and not exists(select 1 from jsonb_array_elements(v->'excludedDates') z where jsonb_typeof(z)<>'string' or (z#>>'{}')!~'^\d{4}-\d{2}-\d{2}$' or to_char((z#>>'{}')::date,'YYYY-MM-DD')<>(z#>>'{}'))
 and jsonb_typeof(v->'cupFormat')='object' and v#>>'{cupFormat,legs}' in ('1','2') and v#>>'{cupFormat,penaltyPolicy}' in ('allowed','not-allowed')
 and (v->>'win')~'^(0|[1-9][0-9]{0,3})$' and (v->>'draw')~'^(0|[1-9][0-9]{0,3})$' and (v->>'loss')~'^(0|[1-9][0-9]{0,3})$',false);
exception when others then return false;end $$;
create function league_seasons.core_write_teams(sid text, teams jsonb, s jsonb) returns void language plpgsql set search_path=pg_catalog as $$
declare t jsonb;p jsonb;tid text;nm text;cap text;bid bigint;pts bigint;
begin
 if jsonb_typeof(teams) is distinct from 'array' or jsonb_array_length(teams)>64 then raise exception 'Invalid team count';end if;
 -- Existing roster records can be replaced only in a locked draft; both writes roll back on error.
 delete from league_seasons.season_roster where season_id=sid;
 delete from league_seasons.season_teams where season_id=sid;
 for t in select value from jsonb_array_elements(teams) loop
  if jsonb_typeof(t) is distinct from 'object' or jsonb_typeof(t->'playerIds') is distinct from 'array' or jsonb_typeof(t->'id') is distinct from 'string' or jsonb_typeof(t->'name') is distinct from 'string' or coalesce(jsonb_typeof(t->'captainId'),'null') not in ('null','string') then raise exception 'Invalid team';end if;
  tid:=t->>'id';nm:=btrim(t->>'name');cap:=nullif(btrim(t->>'captainId'),'');
  if (coalesce(jsonb_typeof(t->'initialBudget'),'null') not in ('null','number') or (t->>'initialBudget')!~'^(0|[1-9][0-9]{0,8})$') or (coalesce(jsonb_typeof(t->'initialPoints'),'null') not in ('null','number') or (t->>'initialPoints')!~'^(0|[1-9][0-9]{0,8})$') then raise exception 'Integer virtual budget and points required';end if;
  bid:=(t->>'initialBudget')::bigint;pts:=(t->>'initialPoints')::bigint;
  insert into league_seasons.season_teams values(sid,tid,nm,cap,bid,pts);
  for p in select value from jsonb_array_elements(t->'playerIds') loop
   if jsonb_typeof(p) is distinct from 'string' or not exists(select 1 from jsonb_array_elements(coalesce(s#>'{league,players}','[]')) x where x->>'id'=p#>>'{}') then raise exception 'Unknown player identity';end if;
   insert into league_seasons.season_roster values(sid,p#>>'{}',tid);
  end loop;
  if cap is not null and not exists(select 1 from league_seasons.season_roster r where r.season_id=sid and r.team_id=tid and r.player_id=cap) then raise exception 'Captain not in roster';end if;
 end loop;
end $$;
create function league_seasons.core_view(id_arg text default null, private_arg boolean default false) returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare s jsonb; sid text; cur text; r league_seasons.season_registry%rowtype; a record; answer jsonb;
begin
 if private_arg and not league_seasons.core_manager() then raise exception 'Manager required' using errcode='42501';end if;
 select state into s from league_private.snapshot where id=1;
 cur:=coalesce(s#>>'{league,meta,seasonId}','1405');sid:=coalesce(id_arg,cur);
 select * into r from league_seasons.season_registry where season_id=sid;
 if found then
  if r.status in ('draft','ready') and not private_arg then return null;end if;
  answer:=jsonb_build_object('id',r.season_id,'title',r.title,'status',r.status,'current',sid=cur,'revision',r.revision,
  'startDate',r.start_date,'endDate',r.end_date,'server_now',now(),'updated_at',r.changed_at,'teams',(select coalesce(jsonb_agg(jsonb_build_object('id',t.team_id,'name',t.name,'initialBudget',t.initial_budget,'initialPoints',t.initial_points)||case when private_arg then jsonb_build_object('captainId',t.captain_id,'playerIds',(select coalesce(jsonb_agg(p.player_id order by p.player_id),'[]') from league_seasons.season_roster p where p.season_id=sid and p.team_id=t.team_id)) else '{}' end order by t.team_id),'[]') from league_seasons.season_teams t where t.season_id=sid),
  'honors',(select coalesce(jsonb_agg(jsonb_build_object('id',h.honor_id,'kind',h.kind,'teamId',h.team_id,'label',h.label,'date',h.awarded_at) order by h.awarded_at),'[]') from league_seasons.season_honors h where h.season_id=sid));
  if private_arg then answer:=answer||jsonb_build_object('rules',r.rules);end if;
  return answer;
 end if;
 -- Preserve the existing published season and archive; never infer active state.
 if sid=cur then return jsonb_build_object('id',sid,'title',coalesce(s#>>'{league,meta,seasonTitle}','فصل ۱۴۰۵'),'status',case when exists(select 1 from league_seasons.archives ar where ar.season_id=sid) then 'closed' when s#>>'{league,meta,seasonStatus}' in ('active','paused','closed','archived') then s#>>'{league,meta,seasonStatus}' else 'unknown' end,'current',true,'revision',null,'server_now',now(),'updated_at',null,'teams',(select coalesce(jsonb_agg(jsonb_build_object('id',coalesce(t->>'id',t->>'name'),'name',t->'name')),'[]') from jsonb_array_elements(coalesce(s#>'{league,teams}','[]')) t),'honors','[]'::jsonb);end if;
 select ar.title,ar.archived_at into a from league_seasons.archives ar where ar.season_id=sid;
 if found then return jsonb_build_object('id',sid,'title',a.title,'status','archived','current',false,'revision',null,'server_now',now(),'updated_at',a.archived_at,'teams','[]'::jsonb,'honors','[]'::jsonb);end if;
 return null;
end $$;
create function league_seasons.core_catalog() returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare s league_private.snapshot%rowtype;
begin
 if auth.uid() is null or not league_seasons.core_manager() then raise exception 'Manager required' using errcode='42501';end if;
 select * into s from league_private.snapshot where id=1;
 return jsonb_build_object('snapshotRevision',s.revision,'current',league_seasons.core_view(null,false),
 'seasons',(select coalesce(jsonb_agg(jsonb_build_object('id',r.season_id,'title',r.title,'status',r.status,'revision',r.revision) order by r.changed_at desc),'[]') from league_seasons.season_registry r),
 'players',(select coalesce(jsonb_agg(jsonb_build_object('id',p->>'id','name',p->>'name','team',p->>'team') order by p->>'name'),'[]') from jsonb_array_elements(coalesce(s.state#>'{league,players}','[]')) p where p->>'id' is not null));
end $$;
revoke all on function league_seasons.core_catalog() from public,anon,authenticated;
grant execute on function league_seasons.core_catalog() to authenticated;
create function public.league_season_core_catalog() returns jsonb language sql stable security invoker set search_path=pg_catalog as $$select league_seasons.core_catalog()$$;
revoke all on function public.league_season_core_catalog() from public,anon,authenticated;
grant execute on function public.league_season_core_catalog() to authenticated;
-- Close/archive and match mutations serialize under the same current-pointer lock.
create function league_seasons.core_has_open_matches(sid text) returns boolean language plpgsql stable security definer set search_path=pg_catalog as $$
declare pending boolean:=false;
begin
 if to_regclass('league_seasons.match_v2') is not null then execute 'select exists(select 1 from league_seasons.match_v2 where season_id=$1 and status in (''scheduled'',''in_progress'',''pending_review'',''postponed''))' into pending using sid;end if;
 if not pending and to_regclass('league_seasons.cup_bracket_v2') is not null then execute 'select exists(select 1 from league_seasons.cup_bracket_v2 where season_id=$1 and status=''active'')' into pending using sid;end if;
 if not pending and to_regprocedure('league_seasons.normalized_appeals_open(text)') is not null then execute 'select league_seasons.normalized_appeals_open($1)' into pending using sid;end if;
 return pending;
end $$;
revoke all on function league_seasons.core_has_open_matches(text) from public,anon,authenticated;
create function league_seasons.core_action(op text,args jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare sid text; req uuid; expected bigint; r league_seasons.season_registry%rowtype; s league_private.snapshot%rowtype; c league_seasons.release_certificates%rowtype; cur text; dt date; et date; ttl text; rec league_seasons.season_events%rowtype; next_status text; next_rev bigint;
begin
 if auth.uid() is null or not league_seasons.core_manager() then raise exception 'Manager required' using errcode='42501';end if;
 if jsonb_typeof(args) is distinct from 'object' or octet_length(args::text)>262144 then raise exception 'Invalid arguments';end if;
 sid:=btrim(coalesce(args->>'id',''));if sid!~'^[A-Za-z0-9_-]{1,40}$' then raise exception 'Invalid season id';end if;
 if op='view' then return league_seasons.core_view(sid,true);end if;
 if op not in ('create','update','ready','draft','activate','pause','resume','close','archive','honor') then raise exception 'Invalid operation';end if;
 req:=(args->>'requestKey')::uuid;if req is null then raise exception 'Request key required';end if;
 -- All mutations take snapshot first, then registry row; concurrent managers serialize.
 select * into s from league_private.snapshot where id=1 for update;if not found then raise exception 'Missing current snapshot';end if;
 cur:=coalesce(s.state#>>'{league,meta,seasonId}','1405');
 perform 1 from league_seasons.current_pointer where singleton for update;
 select * into rec from league_seasons.season_events where actor=auth.uid() and request_key=req;
 if found then if rec.operation<>op or rec.season_id<>sid or rec.arguments<>args then raise exception 'Request key collision';end if;return league_seasons.core_view(sid,true);end if;
 if op='create' then
  if sid=cur or exists(select 1 from league_seasons.archives ar where ar.season_id=sid) or exists(select 1 from league_seasons.drafts d where d.season_id=sid) or exists(select 1 from league_seasons.draft_config d where d.season_id=sid) then raise exception 'Season already exists';end if;
  ttl:=btrim(coalesce(args->>'title',''));dt:=(args->>'startDate')::date;et:=(args->>'endDate')::date;
  insert into league_seasons.season_registry(season_id,title,start_date,end_date,rules,actor) values(sid,ttl,dt,et,coalesce(args->'rules','{}'),auth.uid());
  perform league_seasons.core_write_teams(sid,args->'teams',s.state);next_rev:=0;
 else
  select * into r from league_seasons.season_registry where season_id=sid for update;
  expected:=(args->>'expectedRevision')::bigint;
  if not found or expected is distinct from r.revision then raise exception 'Season revision conflict' using errcode='PT409';end if;
  next_rev:=r.revision+1;next_status:=r.status;
  if op='update' then
   if r.status<>'draft' then raise exception 'Return to draft before editing';end if;
   ttl:=btrim(coalesce(args->>'title',r.title));dt:=coalesce((args->>'startDate')::date,r.start_date);et:=case when args?'endDate' then (args->>'endDate')::date else r.end_date end;
   update league_seasons.season_registry set title=ttl,start_date=dt,end_date=et,rules=coalesce(args->'rules',r.rules) where season_id=sid;
   if args?'teams' then perform league_seasons.core_write_teams(sid,args->'teams',s.state);end if;
  elsif op='ready' then
   if r.status<>'draft' or not league_seasons.core_rules_valid(r.rules) or league_seasons.contract_policy_v2(sid) is null then raise exception 'Explicit approved policy required';end if;
   if (select count(*) from league_seasons.season_teams where season_id=sid)<2 or exists(select 1 from league_seasons.season_teams t where t.season_id=sid and (t.captain_id is null or t.initial_budget is null or t.initial_points is null or not exists(select 1 from league_seasons.season_roster p where p.season_id=sid and p.team_id=t.team_id and p.player_id=t.captain_id) or (select count(*) from league_seasons.season_roster p where p.season_id=sid and p.team_id=t.team_id)<(r.rules->>'minRoster')::int)) then raise exception 'Minimum roster, captain and initial values not met';end if;
   next_status:='ready';
  elsif op='draft' then
   if r.status<>'ready' then raise exception 'Invalid transition';end if;next_status:='draft';
  elsif op='activate' then
   if r.status<>'ready' or args->'confirm' is distinct from 'true'::jsonb or args->>'expectedSnapshotRevision' is null or (args->>'expectedSnapshotRevision')::bigint<>s.revision then raise exception 'Activation confirmation or snapshot mismatch';end if;
   -- Independently revalidate the saved policy even if a stale/legacy ready row and certificate exist.
   if not league_seasons.core_rules_valid(r.rules) or league_seasons.contract_policy_v2(sid) is null then raise exception 'Explicit approved policy required';end if;
   if r.start_date>(now() at time zone 'Asia/Tehran')::date or (r.end_date is not null and r.end_date<(now() at time zone 'Asia/Tehran')::date) then raise exception 'Season date not active';end if;
   if exists(select 1 from league_seasons.season_registry z where z.status in ('active','paused')) or not exists(select 1 from league_seasons.archives ar where ar.season_id=cur) then raise exception 'Archive previous season before activation';end if;
   if exists(select 1 from jsonb_array_elements(coalesce(s.state#>'{league,weeklyFixtures}','[]')) f where f->>'status'='scheduled') or exists(select 1 from league_market.requests q where q.status in ('seller_pending','admin_pending')) then raise exception 'Unresolved fixtures or market requests';end if;
   select * into c from league_seasons.release_certificates where season_id=sid for update;
   if not found or c.draft_revision<>r.revision or c.snapshot_revision<>s.revision then raise exception 'Independent release certificate absent or stale';end if;
   if c.next_state#>>'{league,meta,seasonId}' is distinct from sid or c.next_state#>>'{league,meta,seasonStatus}' is distinct from 'active' or c.next_state#>'{league,weeklyFixtures}' is distinct from '[]'::jsonb or jsonb_typeof(c.next_state#>'{league,teams}') is distinct from 'array' then raise exception 'Invalid certified transition projection';end if;
   if (select count(*) from league_seasons.season_teams where season_id=sid)<>jsonb_array_length(c.next_state#>'{league,teams}') or exists(select 1 from league_seasons.season_teams t where t.season_id=sid and not exists(select 1 from jsonb_array_elements(c.next_state#>'{league,teams}') x where x->>'id'=t.team_id and x->>'name'=t.name and x->>'points'=t.initial_points::text and x->>'initialBudget'=t.initial_budget::text)) then raise exception 'Certified team projection mismatch';end if;
   -- Stable identity must survive activation, even for an unassigned player.
   if jsonb_typeof(c.next_state#>'{league,players}') is distinct from 'array' or exists(select 1 from jsonb_array_elements(coalesce(s.state#>'{league,players}','[]')) p where not exists(select 1 from jsonb_array_elements(c.next_state#>'{league,players}') n where n->>'id'=p->>'id')) or exists(select 1 from league_seasons.season_roster p join league_seasons.season_teams t using(season_id,team_id) where p.season_id=sid and not exists(select 1 from jsonb_array_elements(c.next_state#>'{league,players}') n where n->>'id'=p.player_id and n->>'team'=t.name)) then raise exception 'Certified player identity or roster mismatch';end if;
   -- All unrelated settings/news and stable identity records must survive the projection.
   if (c.next_state - 'league' - 'profiles') is distinct from (s.state - 'league' - 'profiles') or jsonb_typeof(c.next_state->'profiles') is distinct from 'object' or exists(select 1 from jsonb_object_keys(coalesce(s.state->'profiles','{}')) k where not (c.next_state->'profiles' ? k)) then raise exception 'Certified projection dropped existing unrelated information';end if;
   if jsonb_array_length(c.next_state#>'{league,players}')<>jsonb_array_length(coalesce(s.state#>'{league,players}','[]')) or (select count(distinct n->>'id') from jsonb_array_elements(c.next_state#>'{league,players}') n)<>jsonb_array_length(c.next_state#>'{league,players}') or exists(select 1 from jsonb_array_elements(c.next_state#>'{league,players}') n where not exists(select 1 from league_seasons.season_roster p where p.season_id=sid and p.player_id=n->>'id') and coalesce(n->>'team','') not in ('','بدون تیم','بازیکن آزاد')) then raise exception 'Certified projection duplicated players or assigned omitted roster';end if;
   if to_regprocedure('league_seasons.sync_captains(text,text)') is not null then execute 'select league_seasons.sync_captains($1,$2)' using sid,cur;end if;
   insert into league_seasons.activation_baseline(season_id,previous_season_id,source_revision,previous_state,actor) values(sid,cur,s.revision,s.state,auth.uid());
   insert into league_seasons.season_initial_ledger(season_id,team_id,kind,amount,actor) select sid,t.team_id,k,case k when 'budget' then t.initial_budget else t.initial_points end,auth.uid() from league_seasons.season_teams t cross join (values('budget'),('points')) v(k) where t.season_id=sid;
   next_status:='active';
   insert into league_seasons.current_pointer values(true,sid) on conflict(singleton) do update set season_id=excluded.season_id;
   update league_seasons.season_registry set status=next_status where season_id=sid;
   update league_private.snapshot set state=c.next_state,revision=s.revision+1,updated_at=now() where id=1;
  elsif op in ('pause','resume','close') then
   if cur<>sid or args->'confirm' is distinct from 'true'::jsonb or (args->>'expectedSnapshotRevision')::bigint is distinct from s.revision then raise exception 'Current snapshot confirmation required';end if;
   if op='pause' and r.status='active' then next_status:='paused';elsif op='resume' and r.status='paused' then next_status:='active';elsif op='close' and r.status in ('active','paused') then
    if league_seasons.core_has_open_matches(sid) or exists(select 1 from jsonb_array_elements(coalesce(s.state#>'{league,weeklyFixtures}','[]')) f where f->>'status' in ('scheduled','in_progress','pending_review','postponed')) or exists(select 1 from league_market.requests q where q.status in ('seller_pending','admin_pending')) then raise exception 'Unresolved fixtures or market requests';end if;next_status:='closed';
   else raise exception 'Invalid lifecycle transition';end if;
   update league_seasons.season_registry set status=next_status where season_id=sid;
   update league_private.snapshot set state=jsonb_set(s.state,'{league,meta,seasonStatus}',to_jsonb(next_status)),revision=s.revision+1,updated_at=now() where id=1;
  elsif op='archive' then
   if r.status<>'closed' or args->'confirm' is distinct from 'true'::jsonb or league_seasons.core_has_open_matches(sid) then raise exception 'Closed season with official archive required';end if;
   if not exists(select 1 from league_seasons.archives ar where ar.season_id=sid) then
    if cur<>sid or (args->>'expectedSnapshotRevision')::bigint is distinct from s.revision or to_regprocedure('league_seasons.normalized_archive(text,jsonb,bigint,uuid)') is null then raise exception 'Verified archive adapter or snapshot missing';end if;
    execute 'select league_seasons.normalized_archive($1,$2,$3,$4)' using sid,s.state,s.revision,auth.uid();
   end if;
   next_status:='archived';
   if cur=sid then
    if (args->>'expectedSnapshotRevision')::bigint is distinct from s.revision then raise exception 'Snapshot revision conflict' using errcode='PT409';end if;
    update league_seasons.season_registry set status=next_status where season_id=sid;
    update league_private.snapshot set state=jsonb_set(s.state,'{league,meta,seasonStatus}',to_jsonb(next_status)),revision=s.revision+1,updated_at=now() where id=1;
   end if;
  elsif op='honor' then
   if r.status not in ('active','paused','closed') or args->'confirm' is distinct from 'true'::jsonb then raise exception 'Official honor confirmation required';end if;
   insert into league_seasons.season_honors(season_id,honor_id,kind,team_id,label,source_ref,actor) values(sid,args->>'honorId',args->>'kind',args->>'teamId',btrim(args->>'label'),btrim(args->>'sourceRef'),auth.uid());
  end if;
  update league_seasons.season_registry set status=next_status,revision=next_rev,actor=auth.uid(),changed_at=now() where season_id=sid;
 end if;
 insert into league_seasons.season_events values(sid,next_rev,op,auth.uid(),req,args,now());return league_seasons.core_view(sid,true);
end $$;
-- Prevent old browser tabs/legacy save paths from rewriting the authoritative
-- season pointer or state after the first certified activation (old seasons before
-- that point retain existing behaviour). The registry transition is in the same tx.
create function league_seasons.core_snapshot_guard() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare sid text; st text;
begin
 select p.season_id,r.status into sid,st from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton;
 if found and (new.state#>>'{league,meta,seasonId}' is distinct from sid or new.state#>>'{league,meta,seasonStatus}' is distinct from st) then raise exception 'Stale or inconsistent season snapshot' using errcode='PT409';end if;
 if found and old.state#>>'{league,meta,seasonId}'=sid and new.state#>'{league,weeklyFixtures}' is distinct from old.state#>'{league,weeklyFixtures}' then raise exception 'Normalized season matches use the official match RPC' using errcode='42501';end if;
 return new;
end $$;
revoke all on function league_seasons.core_snapshot_guard() from public,anon,authenticated;
create trigger league_season_core_snapshot_guard before update of state on league_private.snapshot for each row when (new.id=1) execute function league_seasons.core_snapshot_guard();
revoke all on function league_seasons.core_rules_valid(jsonb),league_seasons.core_write_teams(text,jsonb,jsonb),league_seasons.core_view(text,boolean),league_seasons.core_action(text,jsonb) from public,anon,authenticated;
grant execute on function league_seasons.core_view(text,boolean) to anon,authenticated;
grant execute on function league_seasons.core_action(text,jsonb) to authenticated;
create function public.league_season_core_view(id_arg text default null) returns jsonb language sql stable security invoker set search_path=pg_catalog as $$select league_seasons.core_view(id_arg,false)$$;
create function public.league_season_core_action(op text,args jsonb) returns jsonb language sql security invoker set search_path=pg_catalog as $$select league_seasons.core_action(op,args)$$;
revoke all on function public.league_season_core_view(text),public.league_season_core_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_season_core_view(text) to anon,authenticated;
grant execute on function public.league_season_core_action(text,jsonb) to authenticated;
commit;
