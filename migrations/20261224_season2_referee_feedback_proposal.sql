-- Additive proposal; no historic approvals converted into findings.
begin;
create schema if not exists league_season2_accounts;
revoke all on schema league_season2_accounts from public,anon,authenticated;
create table if not exists league_season2_accounts.referee_fault_incidents(
 id uuid primary key default gen_random_uuid(), season_id text not null, fixture_id text not null,
 referee_uid uuid not null, incident_key text not null check(incident_key~'^[a-z0-9_-]{1,60}$'),
 created_by uuid not null,created_at timestamptz not null default now(),
 unique(season_id,fixture_id,referee_uid,incident_key)
);
alter table league_season2_accounts.referee_fault_incidents enable row level security;
revoke all on league_season2_accounts.referee_fault_incidents from public,anon,authenticated;
create table if not exists league_season2_accounts.referee_fault_findings(
 source text not null check(source in ('legacy','normalized')), appeal_id uuid not null,
 season_id text not null, fixture_id text not null, referee_uid uuid not null,
 incident_id uuid not null references league_season2_accounts.referee_fault_incidents(id),
 revision bigint not null check(revision>=0), reviewed_by uuid not null,
 confirmed_at timestamptz not null default now(), primary key(source,appeal_id)
);
alter table league_season2_accounts.referee_fault_findings enable row level security;
revoke all on league_season2_accounts.referee_fault_findings from public,anon,authenticated;
-- Manager-confirmed fault is explicitly separate from successful appeal outcome.
-- Existing review RPC is called inside this transaction; failure to record assignment rolls back review.
create or replace function public.league_referee_fault_review_v1(source_arg text,payload jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid(); a record; answer jsonb; sid text; fid text; aid uuid; ref uuid; rev bigint; snap jsonb; incident uuid; incident_key_arg text:=lower(btrim(coalesce(payload->>'incidentKey','')));
begin
 select * into a from league_ops.role_info();
 if who is null or who is distinct from auth.uid() or a.uid is distinct from who or not coalesce(a.admin,false) then raise exception 'verified manager required' using errcode='42501';end if;
 if jsonb_typeof(payload) is distinct from 'object' or pg_column_size(payload)>8192 or payload->'faultConfirmed' is distinct from 'true'::jsonb then raise exception 'explicit fault confirmation required';end if;
 if incident_key_arg!~'^[a-z0-9_-]{1,60}$' then raise exception 'valid stable incident key required';end if;
 if source_arg='legacy' then
  if payload->>'decision_arg' is distinct from 'approved' then raise exception 'only upheld appeal may confirm fault';end if;
  aid:=(payload->>'appeal_id')::uuid;
  answer:=public.league_season2_appeal_decision_v1(aid,(payload->>'expected_updated_at')::timestamptz,'approved',payload->>'reason_arg');
  select state into snap from league_private.snapshot where id=1;
  sid:=coalesce(nullif(snap#>>'{league,meta,seasonId}',''),'1405');
  select q.fixture_id,j.referee,(extract(epoch from q.updated_at)*1000000)::bigint into fid,ref,rev
  from league_ops.referee_appeals q join league_ops.assignments j on j.fixture_id=q.fixture_id
  where q.id=aid and q.status='approved' and q.reviewed_by=who
  and exists(select 1 from jsonb_array_elements(league_ops.arr(snap#>'{league,weeklyFixtures}')) m where m->>'id'=q.fixture_id and m->>'status'='played');
 elsif source_arg='normalized' then
  if payload->>'decision' is distinct from 'approved' then raise exception 'only upheld appeal may confirm fault';end if;
  aid:=(payload->>'appealId')::uuid;sid:=payload->>'seasonId';
  answer:=public.league_season2_match_appeal_v2('decide',payload-'faultConfirmed'-'incidentKey');
  select q.fixture_id,m.referee_uid,q.revision into fid,ref,rev
  from league_seasons.match_appeal_v2 q join league_seasons.match_v2 m on m.season_id=q.season_id and m.fixture_id=q.fixture_id
  join league_seasons.match_appeal_event_v2 e on e.appeal_id=q.id and e.revision=q.revision
  where q.id=aid and q.season_id=sid and q.status='approved' and m.status='approved' and e.action='approved' and e.actor=who;
 else raise exception 'invalid source';end if;
 if ref is null or ref=who or fid is null or rev is null then raise exception 'verified assigned referee not found';end if;
 insert into league_season2_accounts.referee_fault_incidents(season_id,fixture_id,referee_uid,incident_key,created_by)
 values(sid,fid,ref,incident_key_arg,who) on conflict(season_id,fixture_id,referee_uid,incident_key) do nothing;
 select f.id into incident from league_season2_accounts.referee_fault_incidents f
 where f.season_id=sid and f.fixture_id=fid and f.referee_uid=ref and f.incident_key=incident_key_arg;
 if incident is null then raise exception 'incident identity unavailable';end if;
 insert into league_season2_accounts.referee_fault_findings(source,appeal_id,season_id,fixture_id,referee_uid,incident_id,revision,reviewed_by)
 values(source_arg,aid,sid,fid,ref,incident,rev,who);
 return answer||jsonb_build_object('faultConfirmed',true,'findingId',incident);
end $$;
revoke all on function public.league_referee_fault_review_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_referee_fault_review_v1(text,jsonb) to authenticated;
-- Manager-only incident chooser scoped to this appeal's actual match and assigned referee.
create or replace function public.league_referee_fault_incidents_v1(source_arg text,appeal_id_arg uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid(); a record; sid text; fid text; ref uuid; snap jsonb;
begin
 select * into a from league_ops.role_info();
 if who is null or who is distinct from auth.uid() or a.uid is distinct from who or not coalesce(a.admin,false) then raise exception 'verified manager required' using errcode='42501';end if;
 if source_arg='legacy' then
  select state into snap from league_private.snapshot where id=1;sid:=coalesce(nullif(snap#>>'{league,meta,seasonId}',''),'1405');
  select q.fixture_id,j.referee into fid,ref from league_ops.referee_appeals q join league_ops.assignments j on j.fixture_id=q.fixture_id
  where q.id=appeal_id_arg and q.owner<>who and exists(select 1 from jsonb_array_elements(league_ops.arr(snap#>'{league,weeklyFixtures}')) m where m->>'id'=q.fixture_id and m->>'status'='played');
 elsif source_arg='normalized' then
  select q.season_id,q.fixture_id,m.referee_uid into sid,fid,ref from league_seasons.match_appeal_v2 q join league_seasons.match_v2 m on m.season_id=q.season_id and m.fixture_id=q.fixture_id
   where q.id=appeal_id_arg and q.owner_uid<>who and m.status='approved';
 else raise exception 'invalid source';end if;
 if ref is null or ref=who then return '[]'::jsonb;end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('incidentKey',i.incident_key,'findingId',i.id) order by i.created_at),'[]') from league_season2_accounts.referee_fault_incidents i where i.season_id=sid and i.fixture_id=fid and i.referee_uid=ref);
end $$;
revoke all on function public.league_referee_fault_incidents_v1(text,uuid) from public,anon,authenticated;
grant execute on function public.league_referee_fault_incidents_v1(text,uuid) to authenticated;
-- Strict own-referee projection. Multi-role managers still only receive their own assigned matches.
create or replace function public.league_referee_feedback_v1()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid(); sid text; snap jsonb; fs jsonb:='[]'; qs jsonb:='[]'; normalized boolean:=false;
begin
 if who is null or who is distinct from auth.uid() or not exists(select 1 from league_ops.referees r where r.user_id=who and r.active) then raise exception 'active referee required' using errcode='42501';end if;
 select state into snap from league_private.snapshot where id=1;
 if to_regclass('league_seasons.current_pointer') is not null then
  select p.season_id into sid from league_seasons.current_pointer p where p.singleton;
  normalized:=sid is not null;
 end if;
 if normalized then
  select coalesce(jsonb_agg(jsonb_build_object('fixtureId',m.fixture_id,'home',h.name,'away',a.name,'date',m.match_date,'slot',m.slot,'status',m.status) order by m.match_date,m.slot),'[]') into fs
  from league_seasons.match_v2 m join league_seasons.season_teams h on h.season_id=m.season_id and h.team_id=m.home_team_id join league_seasons.season_teams a on a.season_id=m.season_id and a.team_id=m.away_team_id
  where m.season_id=sid and m.referee_uid=who and league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id);
  select coalesce(jsonb_agg(jsonb_build_object('appealId',q.id,'fixtureId',q.fixture_id,'findingId',f.incident_id,'category',q.category,'managerUpheld',true,'faultConfirmed',f.appeal_id is not null,'revision',q.revision,'status','approved','reviewedAt',q.updated_at) order by q.updated_at desc),'[]') into qs
  from league_seasons.match_appeal_v2 q join league_seasons.match_v2 m on m.season_id=q.season_id and m.fixture_id=q.fixture_id
  join league_seasons.match_appeal_event_v2 e on e.appeal_id=q.id and e.revision=q.revision and e.action='approved'
  left join league_season2_accounts.referee_fault_findings f on f.source='normalized' and f.appeal_id=q.id and f.referee_uid=who and f.revision=q.revision
  where q.status='approved' and q.season_id=sid and m.referee_uid=who and league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id);
 else
  sid:=coalesce(nullif(snap#>>'{league,meta,seasonId}',''),'1405');
  select coalesce(jsonb_agg(jsonb_build_object('fixtureId',m->>'id','home',m->>'home','away',m->>'away','date',m->>'date','slot',m->>'slot','status',m->>'status') order by m->>'date',m->>'slot'),'[]') into fs
  from jsonb_array_elements(league_ops.arr(snap#>'{league,weeklyFixtures}')) m join league_ops.assignments j on j.fixture_id=m->>'id'
  where j.referee=who and league_ops.referee_fixture_allowed(who,m,snap);
  select coalesce(jsonb_agg(jsonb_build_object('appealId',q.id,'fixtureId',q.fixture_id,'findingId',f.incident_id,'category',q.category,'managerUpheld',true,'faultConfirmed',f.appeal_id is not null,'revision',(extract(epoch from q.updated_at)*1000000)::bigint,'status','approved','reviewedAt',q.updated_at) order by q.updated_at desc),'[]') into qs
  from league_ops.referee_appeals q left join league_season2_accounts.referee_fault_findings f on f.source='legacy' and f.appeal_id=q.id and f.referee_uid=who and f.revision=(extract(epoch from q.updated_at)*1000000)::bigint
  where q.status='approved' and q.reviewed_by is not null and exists(select 1 from jsonb_array_elements(fs) m where m->>'fixtureId'=q.fixture_id);
 end if;
 return jsonb_build_object('role','referee','seasonId',sid,'fixtures',fs,'findings',qs);
end $$;
revoke all on function public.league_referee_feedback_v1() from public,anon,authenticated;
grant execute on function public.league_referee_feedback_v1() to authenticated;
commit;
