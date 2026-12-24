-- Isolated additive candidate. No policy, evidence, scores, jobs, or prices are seeded.
-- Only a separately authorized trusted server job can populate this private schema.
begin;
create schema if not exists league_monthly;
revoke all on schema league_monthly from public,anon,authenticated;
grant usage on schema league_monthly to authenticated,service_role;
create table league_monthly.policy(
 season_id text not null references league_seasons.season_registry(season_id), version text not null,
 configuration jsonb not null check(jsonb_typeof(configuration)='object'), effective_start date not null,
 status text not null check(status in ('draft','approved','revoked')),
 approved_by uuid, approved_at timestamptz,
 check(status<>'approved' or (approved_by is not null and approved_at is not null)),
 primary key(season_id,version)
);
create unique index league_monthly_one_approved on league_monthly.policy(season_id) where status='approved';
-- Server-verified Persian calendar boundaries, Europe/UTC conversion is not inferred by clients.
create table league_monthly.month_boundary(month text primary key check(month~'^[0-9]{4}-(0[1-9]|1[0-2])$'),
 starts_on date not null, ends_before date not null check(ends_before>starts_on));
-- Immutable evidence prepared by trusted ingestion from manager-confirmed report and appearance sources.
-- Do not infer this from kickoff roster or generic appeals.
create table league_monthly.evidence(
 season_id text not null, fixture_id text not null, fixture_revision bigint not null check(fixture_revision>=0), evidence_revision bigint not null check(evidence_revision>=0),
 verified_participants jsonb not null check(jsonb_typeof(verified_participants)='array'),
 participant_coverage boolean not null, finding_coverage boolean not null,
 verified_findings jsonb not null check(jsonb_typeof(verified_findings)='array'),
 primary key(season_id,fixture_id),foreign key(season_id,fixture_id) references league_seasons.match_v2(season_id,fixture_id)
);
-- Result snapshots are private; no interactive UI/RPC accepts arbitrary score or valuation writes.
create table league_monthly.snapshot(
 season_id text not null,month text not null references league_monthly.month_boundary(month), policy_version text not null,
 input_revisions jsonb not null check(jsonb_typeof(input_revisions)='array'), result jsonb not null check(jsonb_typeof(result)='object'),
 computed_at timestamptz not null default now(),primary key(season_id,month,policy_version),
 foreign key(season_id,policy_version) references league_monthly.policy(season_id,version)
);
do $$ declare t text;begin foreach t in array array['policy','month_boundary','evidence','snapshot'] loop
 execute format('alter table league_monthly.%I enable row level security',t);
 execute format('revoke all on league_monthly.%I from public,anon,authenticated',t);
 execute format('grant select,insert,update on league_monthly.%I to service_role',t);
end loop;end $$;
-- Server-only input projection. The trusted job must fail closed if any evidence is missing or stale, validate
-- canonical card totals, role, goals/assists/recognition, actual participation; never trust browser grades.
create function league_monthly.input_view(sid text,month_arg text) returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('season',jsonb_build_object('id',r.season_id,'status',r.status,'current',true),
 'month',b.month,'policyVersion',p.version,'policy',p.configuration,'effectiveStart',p.effective_start,
 'fixtures',coalesce((select jsonb_agg(jsonb_build_object('fixtureId',m.fixture_id,'seasonId',m.season_id,'date',m.match_date,
 'revision',m.revision,'official',true,'status',m.status,'homeTeamId',m.home_team_id,'awayTeamId',m.away_team_id,'homeScore',m.home_score,'awayScore',m.away_score,
 'refereeId',m.referee_uid,'assignmentVerified',m.referee_uid is not null,'participants',case when e.fixture_revision=m.revision then e.verified_participants else null end,
 'participantCoverage',coalesce(e.fixture_revision=m.revision and e.participant_coverage,false),
 'findingCoverage',coalesce(e.fixture_revision=m.revision and e.finding_coverage,false),
 'evidenceRevision',case when e.fixture_revision=m.revision then e.evidence_revision else null end,
 'findings',case when e.fixture_revision=m.revision then e.verified_findings else null end) order by m.fixture_id)
 from league_seasons.match_v2 m left join league_monthly.evidence e on e.season_id=m.season_id and e.fixture_id=m.fixture_id
 where m.season_id=sid and m.status='approved' and m.match_date>=greatest(b.starts_on,p.effective_start) and m.match_date<b.ends_before),'[]'::jsonb))
 from league_seasons.current_pointer c join league_seasons.season_registry r on r.season_id=c.season_id
 join league_monthly.policy p on p.season_id=r.season_id and p.status='approved'
 join league_monthly.month_boundary b on b.month=month_arg
 where c.singleton and r.season_id=sid and r.status='active'
$$;
revoke all on function league_monthly.input_view(text,text) from public,anon,authenticated;
grant execute on function league_monthly.input_view(text,text) to service_role;
create function league_monthly.fingerprint(sid text,month_arg text) returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select coalesce(jsonb_agg(jsonb_build_object('fixtureId',f->'fixtureId','revision',f->'revision','evidenceRevision',f->'evidenceRevision') order by f->>'fixtureId'),'[]'::jsonb) from jsonb_array_elements(league_monthly.input_view(sid,month_arg)->'fixtures') f
$$;
revoke all on function league_monthly.fingerprint(text,text) from public,anon,authenticated;
-- Authorized own result, not a public ranking or arbitrary target identity.
create function league_monthly.self_view(role_arg text) returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid(); pid text; season_arg text; month_arg text; snap league_monthly.snapshot%rowtype; actual jsonb; src jsonb; item jsonb; tier integer; grade numeric; role_ok boolean;
begin
 if who is null then raise exception 'authentication required' using errcode='42501';end if;
 if role_arg='player' then select player_id into pid from league_player_v1.bindings where uid=who; if pid is null then raise exception 'player binding required' using errcode='42501';end if;
 elsif role_arg='referee' then if not exists(select 1 from league_ops.referees where user_id=who and active) then raise exception 'verified referee required' using errcode='42501';end if;pid:=who::text;
 else raise exception 'unsupported role' using errcode='22023';end if;
 select r.season_id,b.month into season_arg,month_arg from league_seasons.current_pointer c
 join league_seasons.season_registry r on c.season_id=r.season_id and r.status='active'
 join league_monthly.month_boundary b on (now() at time zone 'Asia/Tehran')::date>=b.starts_on and (now() at time zone 'Asia/Tehran')::date<b.ends_before where c.singleton;
 if season_arg is null then return jsonb_build_object('role',role_arg,'eligible',false,'reason','season-or-month-unavailable','policyApproved',false);end if;
 select x.* into snap from league_monthly.snapshot x join league_monthly.policy p on p.season_id=x.season_id and p.version=x.policy_version and p.status='approved' where x.season_id=season_arg and x.month=month_arg;
 if not found then return jsonb_build_object('role',role_arg,'eligible',false,'reason','policy-or-computation-pending','policyApproved',false);end if;
 actual:=league_monthly.input_view(season_arg,month_arg);
 src:=league_monthly.fingerprint(season_arg,month_arg);
 if actual is null or snap.input_revisions is distinct from src then return jsonb_build_object('role',role_arg,'eligible',false,'reason','recompute-required','policyApproved',true);end if;
 select f into item from jsonb_array_elements(coalesce(snap.result->case when role_arg='player' then 'playerDetails' else 'referees' end,'[]'::jsonb)) f where f->>'id'=pid limit 1;
 if item is null then return jsonb_build_object('role',role_arg,'eligible',false,'reason','insufficient-evidence','policyApproved',true);end if;
 if item->>'score'~'^[0-9]+(\.[0-9]+)?$' then grade:=(item->>'score')::numeric;if grade>100 then grade:=null;end if;end if;
 if role_arg='player' and item->>'marketValueMillion'~'^[1-6]$' then tier:=(item->>'marketValueMillion')::int;end if;
 return jsonb_build_object('role',role_arg,'eligible',coalesce(item->'eligible'='true'::jsonb,false),'reason',item->'reason','score',grade,'components',item->'components','marketValueMillion',tier,'games',item->'games','minutes',item->'minutes','policyVersion',snap.policy_version,'month',month_arg,'seasonId',season_arg,'policyApproved',true,'assignmentPriority',case when role_arg='referee' and grade is not null then greatest(35,grade) end);
end $$;
revoke all on function league_monthly.self_view(text) from public,anon,authenticated;
grant execute on function league_monthly.self_view(text) to authenticated;
create function public.league_performance_self_v1(role_arg text) returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_monthly.self_view(role_arg) $$;
revoke all on function public.league_performance_self_v1(text) from public,anon,authenticated;
grant execute on function public.league_performance_self_v1(text) to authenticated;

-- Separate public recognition consent, never inferred from account role or existing historical names.
create table league_monthly.recognition_consent(
 season_id text not null, subject_id text not null, kind text not null check(kind in ('player','referee')),
 public_label text not null check(length(public_label) between 1 and 120), consent_verified boolean not null default false,
 primary key(season_id,subject_id,kind)
);
alter table league_monthly.recognition_consent enable row level security;
revoke all on league_monthly.recognition_consent from public,anon,authenticated;
grant select,insert,update on league_monthly.recognition_consent to service_role;
create function league_monthly.monthly_view(sid text) returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare b league_monthly.month_boundary%rowtype; snap league_monthly.snapshot%rowtype; actual jsonb; src jsonb; manager boolean; pub_players boolean; team_rows jsonb; match_rows jsonb; people jsonb;
begin
 select x.* into b from league_monthly.month_boundary x where (now() at time zone 'Asia/Tehran')::date>=x.starts_on and (now() at time zone 'Asia/Tehran')::date<x.ends_before;
 if not found or not exists(select 1 from league_seasons.current_pointer c join league_seasons.season_registry r on r.season_id=c.season_id and r.status='active' where c.singleton and c.season_id=sid) then return jsonb_build_object('status','unavailable','reason','season-or-month-unavailable');end if;
 select x.* into snap from league_monthly.snapshot x join league_monthly.policy p on p.season_id=x.season_id and p.version=x.policy_version and p.status='approved' where x.season_id=sid and x.month=b.month;
 if not found then return jsonb_build_object('status','pending','reason','policy-or-computation-pending','month',b.month);end if;
 actual:=league_monthly.input_view(sid,b.month);
 src:=league_monthly.fingerprint(sid,b.month);
 if actual is null or snap.input_revisions is distinct from src then return jsonb_build_object('status','pending','reason','recompute-required','month',b.month);end if;
 manager:=league_player_v1.active_uid() is not null and league_seasons.core_manager();
 select coalesce(state->>'publishPlayers'='true',false) into pub_players from league_private.snapshot where id=1;
 select coalesce(jsonb_agg(jsonb_build_object('label',t.name,'score',(f->>'score')::numeric,'rank',f->'rank') order by (f->>'rank')::int,t.team_id),'[]') into team_rows
 from jsonb_array_elements(coalesce(snap.result->'teams','[]')) f join league_seasons.season_teams t on t.season_id=sid and t.team_id=f->>'id'
 where f->>'score'~'^[0-9]+(\.[0-9]+)?$' and (f->>'score')::numeric between 0 and 100 and f->>'rank'~'^[1-9][0-9]*$';
 select coalesce(jsonb_agg(jsonb_build_object('label',ht.name||' – '||at.name,'date',m.match_date,'score',(f->>'score')::numeric,'rank',f->'rank') order by (f->>'rank')::int,m.fixture_id),'[]') into match_rows
 from jsonb_array_elements(coalesce(snap.result->'matches','[]')) f join league_seasons.match_v2 m on m.season_id=sid and m.fixture_id=f->>'id' and m.status='approved'
 join league_seasons.season_teams ht on ht.season_id=sid and ht.team_id=m.home_team_id join league_seasons.season_teams at on at.season_id=sid and at.team_id=m.away_team_id
 where f->>'score'~'^[0-9]+(\.[0-9]+)?$' and (f->>'score')::numeric between 0 and 100 and f->>'rank'~'^[1-9][0-9]*$';
 with people_raw as (select 'player' kind,f from jsonb_array_elements(coalesce(snap.result->'players','[]')) f union all select 'referee',f from jsonb_array_elements(coalesce(snap.result->'referees','[]')) f)
 select coalesce(jsonb_agg(jsonb_build_object('kind',q.kind,'label',case when c.consent_verified then c.public_label else 'شناسه داخلی: '||(q.f->>'id') end,'score',(q.f->>'score')::numeric,'rank',q.f->'rank') order by q.kind,(q.f->>'rank')::int,q.f->>'id'),'[]') into people
 from people_raw q left join league_monthly.recognition_consent c on c.season_id=sid and c.subject_id=q.f->>'id' and c.kind=q.kind
 where (manager or (c.consent_verified and (q.kind='referee' or pub_players))) and q.f->>'score'~'^[0-9]+(\.[0-9]+)?$' and (q.f->>'score')::numeric between 0 and 100 and q.f->>'rank'~'^[1-9][0-9]*$';
 return jsonb_build_object('status','ready','month',b.month,'policyVersion',snap.policy_version,'teams',team_rows,'matches',match_rows,'people',people);
end $$;
revoke all on function league_monthly.monthly_view(text) from public,anon,authenticated;
grant usage on schema league_monthly to anon;
grant execute on function league_monthly.monthly_view(text) to anon,authenticated;
create function public.league_performance_monthly_v1(sid text) returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_monthly.monthly_view(sid) $$;
revoke all on function public.league_performance_monthly_v1(text) from public,anon,authenticated;
grant execute on function public.league_performance_monthly_v1(text) to anon,authenticated;
commit;
