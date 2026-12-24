-- Trusted SQL-only recomputation. Requires projection and official-source proposals.
-- No data seeded. Caller cannot submit grade or alter official points, signed contracts, budget or match.
begin;
create table league_monthly.valuation_baseline(
 season_id text not null, player_id text not null, tier integer not null check(tier between 1 and 6),
 approved_by uuid not null, approved_at timestamptz not null default now(),primary key(season_id,player_id),
 foreign key(season_id,player_id) references league_seasons.season_roster(season_id,player_id)
);
alter table league_monthly.valuation_baseline enable row level security;
revoke all on league_monthly.valuation_baseline from public,anon,authenticated;
grant select,insert,update on league_monthly.valuation_baseline to service_role;
create table league_monthly.window_review(
 season_id text not null,month text not null,policy_version text not null,player_id text not null,window_no integer not null,
 fixture_ids jsonb not null,average numeric not null,prior_tier int not null check(prior_tier between 1 and 6),new_tier int not null check(new_tier between 1 and 6),
 primary key(season_id,month,policy_version,player_id,window_no)
);
alter table league_monthly.window_review enable row level security;
revoke all on league_monthly.window_review from public,anon,authenticated;
grant select on league_monthly.window_review to service_role;
create or replace function league_monthly.fingerprint(sid text,month_arg text) returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select coalesce((select jsonb_agg(jsonb_build_object('fixtureId',f.fixture_id,'revision',f.revision,'evidenceRevision',f.item->'evidenceRevision') order by f.fixture_id)
 from league_monthly.official_fixture_input(sid) f where (f.item->>'date')::date>=pol.effective_start and (f.item->>'date')::date<b.ends_before),'[]'::jsonb)
 ||jsonb_build_array(jsonb_build_object('baseline',(select coalesce(jsonb_agg(jsonb_build_object('playerId',v.player_id,'tier',v.tier,'approvedAt',v.approved_at) order by v.player_id),'[]') from league_monthly.valuation_baseline v where v.season_id=sid)))
 from league_monthly.policy pol join league_monthly.month_boundary b on b.month=month_arg where pol.season_id=sid and pol.status='approved' and pol.version='monthly-v1'
$$;
revoke all on function league_monthly.fingerprint(text,text) from public,anon,authenticated;
-- Compute the user's approved v1 formula in the database itself. No external paid worker or client-supplied scores.
create function league_monthly.refresh_month(sid text,month_arg text) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare b league_monthly.month_boundary%rowtype; pol league_monthly.policy%rowtype; source_stamp jsonb; old_stamp jsonb; out_people jsonb; out_ranked jsonb; out_teams jsonb; out_refs jsonb; out_matches jsonb; result jsonb;
begin
 -- Serialize recomputations and forbid history backfill. Closed month can only compute while its season remains active.
 perform pg_advisory_xact_lock(hashtextextended('monthly:'||sid,0));
 select x.* into b from league_monthly.month_boundary x where x.month=month_arg;
 select p.* into pol from league_monthly.policy p join league_seasons.current_pointer c on c.season_id=p.season_id and c.singleton join league_seasons.season_registry r on r.season_id=c.season_id and r.status='active'
 where p.season_id=sid and p.status='approved' and p.version='monthly-v1';
 if b.month is null or pol.version is null or b.starts_on>(now() at time zone 'Asia/Tehran')::date or b.ends_before<=pol.effective_start then return false;end if;
 -- Snapshot fingerprint includes all earlier validated games since effective start (cross-month price windows).
 source_stamp:=league_monthly.fingerprint(sid,month_arg);
 select input_revisions into old_stamp from league_monthly.snapshot s where s.season_id=sid and s.month=month_arg and s.policy_version=pol.version;
 if old_stamp=source_stamp then return true;end if;
 -- Calculate complete performance per *actually played* match, not the kickoff pool.
 -- A row with any missing required metric remains null. Explicit zero means a complete input, never a guess.
 drop table if exists pg_temp.monthly_games_temp;
 create temporary table monthly_games_temp(fid text primary key,day date,item jsonb) on commit drop;
 truncate table pg_temp.monthly_games_temp;
 insert into pg_temp.monthly_games_temp select f.fixture_id,(f.item->>'date')::date,f.item from league_monthly.official_fixture_input(sid) f where (f.item->>'date')::date>=pol.effective_start and (f.item->>'date')::date<b.ends_before;
 drop table if exists pg_temp.monthly_players_temp;
 create temporary table monthly_players_temp(fid text,day date,pid text,role text,team text,minutes int,score numeric,primary key(fid,pid)) on commit drop;
 truncate table pg_temp.monthly_players_temp;
 insert into pg_temp.monthly_players_temp
 select g.fid,g.day,p->>'playerId',p->>'role',p->>'teamId',case when p->>'minutes'~'^[1-9][0-9]*$' then (p->>'minutes')::int end,
 case when g.item->'participantCoverage'='true' and p->'verifiedAppearance'='true' and p#>'{discipline,coverage}'='true'
 and p#>'{coverage,bestPlayer}'='true'
 and ((p->>'role' in ('forward','midfielder') and p#>'{coverage,goals}'='true' and p#>'{coverage,assists}'='true') or
 (p->>'role'='defender' and p#>'{coverage,goals}'='true' and p#>'{coverage,assists}'='true' and p#>'{coverage,bestDefender}'='true') or
 (p->>'role'='goalkeeper' and p#>'{coverage,bestGoalkeeper}'='true'))
 then greatest(0,round(100*(case p->>'role'
 when 'forward' then .45*least(1,(p#>>'{metrics,goals}')::int)+.30*least(1,(p#>>'{metrics,assists}')::int)+.25*(p#>>'{metrics,bestPlayer}')::int
 when 'midfielder' then .30*least(1,(p#>>'{metrics,goals}')::int)+.45*least(1,(p#>>'{metrics,assists}')::int)+.25*(p#>>'{metrics,bestPlayer}')::int
 when 'defender' then .10*least(1,(p#>>'{metrics,goals}')::int)+.15*least(1,(p#>>'{metrics,assists}')::int)+.50*(p#>>'{metrics,bestDefender}')::int+.25*(p#>>'{metrics,bestPlayer}')::int
 when 'goalkeeper' then .75*(p#>>'{metrics,bestGoalkeeper}')::int+.25*(p#>>'{metrics,bestPlayer}')::int end)
 -least(20,4*(p#>>'{discipline,ordinaryYellows}')::int+12*(p#>>'{discipline,dismissals}')::int),2)) end
 from pg_temp.monthly_games_temp g cross join lateral jsonb_array_elements(coalesce(g.item->'participants','[]')) p
 where p->'verifiedAppearance'='true' and p->>'role' in ('forward','midfielder','defender','goalkeeper');
 -- Deterministic disjoint windows across all available complete appearances since policy start, not reset monthly.
 -- Rebuild analytics ledger from initial baseline on source correction, never multiply repeated review.
 delete from league_monthly.window_review w where w.season_id=sid and w.month=month_arg and w.policy_version=pol.version;
 with recursive eligible as(
 select p.*,row_number() over(partition by p.pid order by p.day,p.fid) n from pg_temp.monthly_players_temp p
 where score is not null -- an incomplete prior match does not punish later verified appearances
 ), windows as(
 select pid,((n-1)/3+1)::int w,jsonb_agg(fid order by n) ids,round(avg(score),2) average from eligible group by pid,((n-1)/3+1) having count(*)=3
 ), chain as(
 select w.pid,w.w,w.ids,w.average,v.tier prior_tier,greatest(1,least(6,v.tier+case when w.average>=80 then 1 when w.average<40 then -1 else 0 end)) new_tier
 from windows w join league_monthly.valuation_baseline v on v.season_id=sid and v.player_id=w.pid where w.w=1
 union all select w.pid,w.w,w.ids,w.average,c.new_tier,greatest(1,least(6,c.new_tier+case when w.average>=80 then 1 when w.average<40 then -1 else 0 end)) from chain c join windows w on w.pid=c.pid and w.w=c.w+1
 )
 insert into league_monthly.window_review(season_id,month,policy_version,player_id,window_no,fixture_ids,average,prior_tier,new_tier) select sid,month_arg,pol.version,pid,w,ids,average,prior_tier,new_tier from chain;
 with player as(
 select p.pid,min(p.role) role,count(*) games,case when count(p.minutes)=count(*) then sum(p.minutes) end minutes,
 case when count(*)>=2 and count(p.score)=count(*) and count(distinct role)=1 and not exists(select 1 from pg_temp.monthly_games_temp g where g.day>=b.starts_on and g.item->'participantCoverage'<>'true' and (g.item->>'homeTeamId' in(select team from pg_temp.monthly_players_temp q where q.pid=p.pid) or g.item->>'awayTeamId' in(select team from pg_temp.monthly_players_temp q where q.pid=p.pid))) then round(avg(p.score),2) end score,
 jsonb_agg(jsonb_build_object('fixtureId',p.fid,'score',p.score) order by p.day,p.fid) components
 from pg_temp.monthly_players_temp p where p.day>=b.starts_on group by p.pid
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',p.pid,'playerId',p.pid,'role',p.role,'games',p.games,'minutes',p.minutes,'score',p.score,'eligible',p.score is not null,'reason',case when p.score is null then 'insufficient-evidence' end,'components',p.components,'marketValueMillion',coalesce((select w.new_tier from league_monthly.window_review w where w.season_id=sid and w.month=month_arg and w.policy_version=pol.version and w.player_id=p.pid order by w.window_no desc limit 1),v.tier)) order by p.pid),'[]') into out_people from player p left join league_monthly.valuation_baseline v on v.season_id=sid and v.player_id=p.pid;
 select coalesce(jsonb_agg(f||jsonb_build_object('rank',rank) order by rank,f->>'id'),'[]') into out_ranked from (select f,rank() over(order by (f->>'score')::numeric desc) rank from jsonb_array_elements(out_people) f where f->>'score' is not null) q;
 with games as(select item from pg_temp.monthly_games_temp where day>=b.starts_on), raw as(
 select item->>'homeTeamId' tid,(item->>'homeScore')::int gf,(item->>'awayScore')::int ga from games
 union all select item->>'awayTeamId',(item->>'awayScore')::int,(item->>'homeScore')::int from games), s as(select tid,count(*) games,round(100*avg(.75*case when gf>ga then 1 when gf=ga then .5 else 0 end+.25*greatest(0,least(1,(gf-ga+3)/6.0))),2) score from raw group by tid having count(*)>=2), ranked as(select *,rank() over(order by score desc) rank from s)
 select coalesce(jsonb_agg(jsonb_build_object('id',tid,'games',games,'score',score,'rank',rank) order by rank,tid),'[]') into out_teams from ranked;
 with s as(select fid,round(100*(.6*least(1,((item->>'homeScore')::int+(item->>'awayScore')::int)/6.0)+.4*(1-least(1,abs((item->>'homeScore')::int-(item->>'awayScore')::int)/4.0))),2) score from pg_temp.monthly_games_temp where day>=b.starts_on), ranked as(select *,rank() over(order by score desc) rank from s)
 select coalesce(jsonb_agg(jsonb_build_object('id',fid,'score',score,'rank',rank) order by rank,fid),'[]') into out_matches from ranked;
 with s as(select item->>'refereeId' rid,count(*) games,greatest(0,100-10*sum(jsonb_array_length(coalesce(item->'findings','[]')))) score from pg_temp.monthly_games_temp where day>=b.starts_on and item->'assignmentVerified'='true' and item->>'refereeId' is not null group by item->>'refereeId' having count(*)>=2 and bool_and(item->'findingCoverage'='true')),ranked as(select *,rank() over(order by score desc) rank from s)
 select coalesce(jsonb_agg(jsonb_build_object('id',rid,'games',games,'score',score,'rank',rank,'eligible',true) order by rank,rid),'[]') into out_refs from ranked;
 result:=jsonb_build_object('playerDetails',out_people,'players',out_ranked,'teams',out_teams,'matches',out_matches,'referees',out_refs);
 insert into league_monthly.snapshot(season_id,month,policy_version,input_revisions,result) values(sid,month_arg,pol.version,source_stamp,result)
 on conflict(season_id,month,policy_version) do update set input_revisions=excluded.input_revisions,result=excluded.result,computed_at=now();
 return true;
end $$;
revoke all on function league_monthly.refresh_month(text,text) from public,anon,authenticated;
grant execute on function league_monthly.refresh_month(text,text) to service_role;
create or replace function league_seasons.performance_market_value_v2(sid text,pid text) returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare b text; v int; latest league_monthly.snapshot%rowtype; expected jsonb; found_player jsonb;
begin
 if not exists(select 1 from league_seasons.current_pointer c join league_seasons.season_registry r on r.season_id=c.season_id and r.status='active' join league_monthly.policy p on p.season_id=r.season_id and p.status='approved' and p.version='monthly-v1' where c.singleton and c.season_id=sid) then return jsonb_build_object('active',false,'tier',null,'revision',null);end if;
 select month into b from league_monthly.month_boundary where (now() at time zone 'Asia/Tehran')::date>=starts_on and (now() at time zone 'Asia/Tehran')::date<ends_before;
 expected:=league_monthly.fingerprint(sid,b);
 select x.* into latest from league_monthly.snapshot x where x.season_id=sid and x.month=b and x.policy_version='monthly-v1';
 if expected is null or latest.input_revisions is distinct from expected then return jsonb_build_object('active',true,'tier',null,'revision',null);end if;
 select f into found_player from jsonb_array_elements(coalesce(latest.result->'playerDetails','[]')) f where f->>'id'=pid limit 1;
 if found_player->>'marketValueMillion'~'^[1-6]$' then v:=(found_player->>'marketValueMillion')::int;else select w.new_tier into v from league_monthly.window_review w where w.season_id=sid and w.month=b and w.policy_version='monthly-v1' and w.player_id=pid order by w.window_no desc limit 1;if v is null then select tier into v from league_monthly.valuation_baseline where season_id=sid and player_id=pid;end if;end if;
 return jsonb_build_object('active',true,'tier',v,'revision',md5(expected::text));
end $$;
revoke all on function league_seasons.performance_market_value_v2(text,text) from public,anon,authenticated;
grant execute on function league_seasons.performance_market_value_v2(text,text) to service_role;
-- Trusted manager suggestion RPC can call this internal priority; never expose other referees' private grades to public.
create function league_monthly.referee_priority(sid text,uid_arg uuid) returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare b text; r league_monthly.snapshot%rowtype; item jsonb; grade numeric; weight numeric:=.5;
begin
 select month into b from league_monthly.month_boundary where (now() at time zone 'Asia/Tehran')::date>=starts_on and (now() at time zone 'Asia/Tehran')::date<ends_before;
 select x.* into r from league_monthly.snapshot x join league_monthly.policy p on p.season_id=x.season_id and p.version=x.policy_version and p.status='approved'
 join league_seasons.current_pointer c on c.season_id=x.season_id and c.singleton join league_seasons.season_registry sr on sr.season_id=c.season_id and sr.status='active' where x.season_id=sid and x.month=b;
 if r.input_revisions is distinct from league_monthly.fingerprint(sid,b) then return jsonb_build_object('score',null,'scoreApproved',false,'priority',50);end if;
 select f into item from jsonb_array_elements(coalesce(r.result->'referees','[]')) f where f->>'id'=uid_arg::text limit 1;
 if item->>'score'~'^[0-9]+(\.[0-9]+)?$' and (item->>'score')::numeric between 0 and 100 then grade:=(item->>'score')::numeric;weight:=greatest(.35,grade/100);end if;
 return jsonb_build_object('score',grade,'scoreApproved',grade is not null,'priority',round(100*weight));
end $$;
revoke all on function league_monthly.referee_priority(text,uuid) from public,anon,authenticated;
grant execute on function league_monthly.referee_priority(text,uuid) to service_role;
-- Current-month guard on official changes; catches only analytics failure, preserving the sporting transaction.
create function league_monthly.refresh_on_evidence_change() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare b text;
begin
 select month into b from league_monthly.month_boundary where (now() at time zone 'Asia/Tehran')::date>=starts_on and (now() at time zone 'Asia/Tehran')::date<ends_before;
 if b is not null then perform league_monthly.refresh_month(new.season_id,b);end if;
 return new;
exception when others then raise warning 'monthly analytics pending recomputation (%).',sqlstate;return new;
end $$;
revoke all on function league_monthly.refresh_on_evidence_change() from public,anon,authenticated;
create trigger monthly_refresh_report_v1 after insert or update on league_seasons.match_report_v2 for each row execute function league_monthly.refresh_on_evidence_change();
create trigger monthly_refresh_match_v1 after update on league_seasons.match_v2 for each row execute function league_monthly.refresh_on_evidence_change();
create trigger monthly_refresh_fault_v1 after insert or update on league_season2_accounts.referee_fault_findings for each row execute function league_monthly.refresh_on_evidence_change();
create trigger monthly_refresh_appeal_v1 after update on league_seasons.match_appeal_v2 for each row execute function league_monthly.refresh_on_evidence_change();
-- First authenticated access after month transition closes the preceding month and refreshes the current one.
create function league_monthly.refresh_for_view() returns void language plpgsql security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid(); sid text; b league_monthly.month_boundary%rowtype; prior text;
begin
 if who is null or not (league_seasons.core_manager() or exists(select 1 from league_player_v1.bindings x where x.uid=who) or exists(select 1 from league_ops.referees x where x.user_id=who and x.active)) then return;end if;
 select r.season_id into sid from league_seasons.current_pointer c join league_seasons.season_registry r on r.season_id=c.season_id and r.status='active' where c.singleton;
 select x.* into b from league_monthly.month_boundary x where (now() at time zone 'Asia/Tehran')::date>=x.starts_on and (now() at time zone 'Asia/Tehran')::date<x.ends_before;
 if sid is null or b.month is null then return;end if;
 select month into prior from league_monthly.month_boundary where ends_before=b.starts_on;
 if prior is not null then perform league_monthly.refresh_month(sid,prior);end if;
 perform league_monthly.refresh_month(sid,b.month);
exception when others then raise warning 'monthly analytics pending (%).',sqlstate;return;
end $$;
revoke all on function league_monthly.refresh_for_view() from public,anon,authenticated;
grant execute on function league_monthly.refresh_for_view() to authenticated;
create function league_monthly.self_with_market(role_arg text) returns jsonb language plpgsql volatile security definer set search_path=pg_catalog as $$
declare result jsonb; sid text; pid text; val jsonb;
begin perform league_monthly.refresh_for_view();result:=league_monthly.self_view(role_arg);
 if role_arg='player' then select player_id into pid from league_player_v1.bindings where uid=league_player_v1.active_uid();select season_id into sid from league_seasons.current_pointer where singleton;
 if pid is not null and sid is not null then val:=league_seasons.performance_market_value_v2(sid,pid);if val->'tier' is not null and val->'tier'<>'null'::jsonb then result:=result||jsonb_build_object('marketValueMillion',val->'tier','valuationStatus','preserved-or-reviewed');end if;end if;end if;
 return result;
end $$;
revoke all on function league_monthly.self_with_market(text) from public,anon,authenticated;
grant execute on function league_monthly.self_with_market(text) to authenticated;
create or replace function public.league_performance_self_v1(role_arg text) returns jsonb language sql volatile security invoker set search_path=pg_catalog as $$ select league_monthly.self_with_market(role_arg) $$;
create or replace function public.league_performance_monthly_v1(sid text) returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog as $$
begin if current_user='authenticated' then perform league_monthly.refresh_for_view();end if;return league_monthly.monthly_view(sid);end $$;
commit;
