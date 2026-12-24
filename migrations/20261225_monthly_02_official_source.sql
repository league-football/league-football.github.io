-- Apply only after match_stats and explicit referee incident schema in disposable preview.
-- Read-through adapter; canonical report/incident sources, no manually supplied evidence or production writes.
begin;
create or replace function league_monthly.official_fixture_input(sid text)
returns table(fixture_id text, revision bigint, item jsonb)
language sql stable security definer set search_path=pg_catalog as $$
 select m.fixture_id,m.revision,jsonb_build_object(
 'fixtureId',m.fixture_id,'seasonId',m.season_id,'date',m.match_date,'revision',m.revision,'official',true,'status',m.status,
 'homeTeamId',m.home_team_id,'awayTeamId',m.away_team_id,'homeScore',m.home_score,'awayScore',m.away_score,'refereeId',m.referee_uid,
 'assignmentVerified',m.referee_uid is not null,
 'participantCoverage',coalesce(r.match_stats#>'{completeness,participants}'='true'::jsonb,false),
 'findingCoverage',m.referee_uid is not null,
 'participants',coalesce(part.items,'[]'::jsonb),
 'findings',coalesce(fault.items,'[]'::jsonb),
 -- Include content fingerprint of authoritative approved report and independently changing fault set.
 'evidenceRevision',md5(coalesce(r.report_revision::text,'')||coalesce(r.match_stats::text,'')||coalesce(r.goals::text,'')||coalesce(r.cards::text,'')||coalesce(fault.items::text,'')))
 from league_seasons.match_v2 m
 left join lateral (select rr.report_revision,rr.goals,rr.cards,rr.match_stats from league_seasons.match_report_v2 rr
 where rr.season_id=m.season_id and rr.fixture_id=m.fixture_id and rr.status='approved' and rr.reviewed_by is not null
 and rr.home_score=m.home_score and rr.away_score=m.away_score and rr.referee_uid=m.referee_uid order by rr.report_revision desc limit 1) r on true
 left join lateral (
 select coalesce(jsonb_agg(jsonb_build_object('playerId',p->>'playerId','teamId',p->>'teamId','role',p->>'role','minutes',p->'minutes','verifiedAppearance',true,
 'metrics',jsonb_build_object(
 'goals',(select count(*) from jsonb_array_elements(coalesce(r.goals,'[]')) g where g->>'scorerId'=p->>'playerId' and coalesce(g->'ownGoal'='true',false)=false),
 'assists',(select count(*) from jsonb_array_elements(coalesce(r.match_stats->'assists','[]')) a where a->>'playerId'=p->>'playerId'),
 'bestDefender',case when r.match_stats->>'bestDefenderId'=p->>'playerId' then 1 else 0 end,
 'bestGoalkeeper',case when r.match_stats->>'bestGoalkeeperId'=p->>'playerId' then 1 else 0 end,
 'bestPlayer',case when r.match_stats->>'bestPlayerId'=p->>'playerId' then 1 else 0 end),
 'coverage',jsonb_build_object('goals',coalesce(r.match_stats#>'{completeness,goals}'='true',false),'assists',coalesce(r.match_stats#>'{completeness,assists}'='true',false),
 'bestPlayer',coalesce(r.match_stats#>'{completeness,awards}'='true',false),'bestDefender',coalesce(r.match_stats#>'{completeness,awards}'='true',false),'bestGoalkeeper',coalesce(r.match_stats#>'{completeness,awards}'='true',false)),
 'discipline',jsonb_build_object('coverage',coalesce(r.match_stats#>'{completeness,cards}'='true',false),'ordinaryYellows',coalesce((select case when c->>'yellow'='2' then 0 else (c->>'yellow')::int end from jsonb_array_elements(coalesce(r.match_stats->'cards','[]')) c where c->>'playerId'=p->>'playerId' limit 1),0),
 'dismissals',coalesce((select case when c->>'yellow'='2' or c->'red'='true' then 1 else 0 end from jsonb_array_elements(coalesce(r.match_stats->'cards','[]')) c where c->>'playerId'=p->>'playerId' limit 1),0))) order by p->>'playerId'),'[]'::jsonb) items
 from jsonb_array_elements(coalesce(r.match_stats->'participants','[]')) p
 where p->>'teamId' in (m.home_team_id,m.away_team_id)
 ) part on true
 left join lateral (
 select coalesce(jsonb_agg(jsonb_build_object('findingId',z.incident_id::text,'incidentId',z.incident_id::text,'revision',z.revision,'seasonId',m.season_id,'fixtureId',m.fixture_id,'refereeId',m.referee_uid,'status','approved','managerUpheld',true,'faultConfirmed',true) order by z.incident_id),'[]') items
 from (select f.incident_id,max(f.revision) revision from league_season2_accounts.referee_fault_findings f join league_seasons.match_appeal_v2 a on a.id=f.appeal_id and a.season_id=f.season_id and a.fixture_id=f.fixture_id and a.status='approved' and a.revision=f.revision
 where f.source='normalized' and f.season_id=m.season_id and f.fixture_id=m.fixture_id and f.referee_uid=m.referee_uid and f.incident_id is not null group by f.incident_id) z
 ) fault on true
 where m.season_id=sid and m.status='approved'
$$;
revoke all on function league_monthly.official_fixture_input(text) from public,anon,authenticated;
grant execute on function league_monthly.official_fixture_input(text) to service_role;
create or replace function league_monthly.input_view(sid text,month_arg text) returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('season',jsonb_build_object('id',r.season_id,'status',r.status,'current',true),
 'month',b.month,'policyVersion',p.version,'policy',p.configuration,'effectiveStart',p.effective_start,
 'fixtures',coalesce((select jsonb_agg(f.item order by f.fixture_id) from league_monthly.official_fixture_input(sid) f
 where (f.item->>'date')::date>=greatest(b.starts_on,p.effective_start) and (f.item->>'date')::date<b.ends_before),'[]'::jsonb))
 from league_seasons.current_pointer c join league_seasons.season_registry r on r.season_id=c.season_id
 join league_monthly.policy p on p.season_id=r.season_id and p.status='approved' join league_monthly.month_boundary b on b.month=month_arg
 where c.singleton and r.season_id=sid and r.status='active'
$$;
revoke all on function league_monthly.input_view(text,text) from public,anon,authenticated;
grant execute on function league_monthly.input_view(text,text) to service_role;
commit;
