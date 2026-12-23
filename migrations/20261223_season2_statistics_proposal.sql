-- Additive preview only; depends on season2 core and matchops proposals.
-- All private data is read from existing authorized sources; no production writes on apply.
begin;
create table league_seasons.weekly_awards_v2 (
 season_id text not null references league_seasons.season_registry(season_id),week integer not null check(week between 1 and 104),
 revision bigint not null check(revision>=1),status text not null check(status in ('draft','approved')),
 lineup jsonb not null check(jsonb_typeof(lineup)='array'),best_player_id text,reason text not null check(char_length(reason) between 3 and 500),
 actor uuid not null,changed_at timestamptz not null default now(),primary key(season_id,week,revision)
);
alter table league_seasons.weekly_awards_v2 enable row level security;
revoke all on league_seasons.weekly_awards_v2 from public,anon,authenticated;
-- Dedicated allowlisted stats accessor, private schema implementation, public invoker wrapper.
create function league_seasons.stats_read(sid text) returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare sr league_seasons.season_registry%rowtype; cur boolean; adm boolean; s jsonb; visible boolean; teams jsonb; players jsonb; fixtures jsonb; awards jsonb; honors jsonb; member_rows jsonb; budget_rows jsonb:='{}'; official_standings jsonb:='[]';
begin
 select * into sr from league_seasons.season_registry where season_id=sid and status in ('active','paused','closed','archived');
 if not found then return jsonb_build_object('available',false);end if;
 cur:=exists(select 1 from league_seasons.current_pointer p where p.singleton and p.season_id=sid);
 adm:=coalesce(league_seasons.is_admin(),false) and auth.uid() is not null and league_player_v1.active_uid()=auth.uid();
 select state into s from league_private.snapshot where id=1;
 visible:=adm or coalesce(s->>'publishPlayers','false')='true';
 -- The table RPC is authoritative for adjusted official league points and rank.
 -- Unsupported/unapproved rules remain unknown rather than recomputed differently.
 begin official_standings:=public.league_match_v2_standings(sid);exception when sqlstate '22023' then official_standings:='[]';end;
 -- Optional additive adapter: older isolated component fixtures still expose
 -- only initial budget and live normalized membership, never inferred balances.
 if to_regclass('league_seasons.season_current_budget_v2') is not null then
  execute 'select coalesce(jsonb_object_agg(team_id,amount),''{}''::jsonb) from league_seasons.season_current_budget_v2 where season_id=$1' into budget_rows using sid;
 end if;
 if to_regprocedure('league_seasons.market_stats_members_v2(text)') is not null then
  execute 'select coalesce(jsonb_agg(to_jsonb(r)),''[]''::jsonb) from league_seasons.market_stats_members_v2($1) r' into member_rows using sid;
 else
  select coalesce(jsonb_agg(jsonb_build_object('player_id',r.player_id,'team_id',r.team_id,'current_member',true)),'[]') into member_rows from league_seasons.season_roster r where r.season_id=sid;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',t.team_id,'seasonId',sid,'name',t.name,'captainId',case when visible then t.captain_id end,'initialPoints',t.initial_points,'initialBudget',t.initial_budget,'budget',budget_rows->t.team_id,'budgetBasis',case when not budget_rows?t.team_id then 'unknown' when sr.status in ('closed','archived') then 'final' else 'current' end) order by t.team_id),'[]') into teams from league_seasons.season_teams t where t.season_id=sid;
 -- Historical player statistics retain the stable ID after unassignment, but
 -- former members must not appear in the current team roster or permissions.
 select coalesce(jsonb_agg(jsonb_build_object('id',r.player_id,'seasonId',sid,'teamId',r.team_id,'currentMember',r.current_member,'name',p->>'name','position',p->>'position','public',true) order by r.player_id),'[]') into players
 from jsonb_to_recordset(member_rows) r(player_id text,team_id text,current_member boolean) join lateral (select value p from jsonb_array_elements(case when jsonb_typeof(s#>'{league,players}')='array' then s#>'{league,players}' else '[]' end) where value->>'id'=r.player_id limit 1) q on visible
 where nullif(btrim(p->>'name'),'') is not null;
 select coalesce(jsonb_agg(case when exists(select 1 from jsonb_array_elements(players) p where p->>'id'=t->>'captainId' and p->'currentMember'='true'::jsonb) then t else jsonb_set(t,'{captainId}','null') end order by t->>'id'),'[]') into teams from jsonb_array_elements(teams) t;
 select coalesce(jsonb_agg(jsonb_build_object('id',m.fixture_id,'seasonId',sid,'revision',m.revision,'competition',m.competition,'date',m.match_date,'slot',m.slot,'home',m.home_team_id,'away',m.away_team_id,'status',m.status,'official',m.status='approved','homeScore',m.home_score,'awayScore',m.away_score,
 'goalCoverage',r.status='approved' and jsonb_array_length(r.goals)=m.home_score+m.away_score and not exists(select 1 from jsonb_array_elements(r.goals) g where coalesce((g->>'ownGoal')::boolean,false)=false and nullif(g->>'scorerId','') is null),
 'assistCoverage',false,'appearanceCoverage',false,'cardCoverage',adm and r.status='approved','eventCoverage',false,
 'events',case when visible and r.status='approved' then (select coalesce(jsonb_agg(event),'[]') from (
 select jsonb_build_object('id',m.fixture_id||':goal:'||ord,'type','goal','playerId',g->>'scorerId','ownGoal',coalesce((g->>'ownGoal')::boolean,false)) event from jsonb_array_elements(r.goals) with ordinality q(g,ord) where exists(select 1 from jsonb_array_elements(players) p where p->>'id'=g->>'scorerId')
 union all select jsonb_build_object('id',m.fixture_id||':card:'||ord,'type',g->>'type','playerId',g->>'playerId') from jsonb_array_elements(r.cards) with ordinality q(g,ord) where adm and exists(select 1 from jsonb_array_elements(players) p where p->>'id'=g->>'playerId')) ee) else null end) order by m.match_date,m.slot),'[]') into fixtures
 from league_seasons.match_v2 m left join lateral (select * from league_seasons.match_report_v2 v where v.season_id=sid and v.fixture_id=m.fixture_id and v.status='approved' order by report_revision desc limit 1) r on m.status='approved' and r.home_score=m.home_score and r.away_score=m.away_score where m.season_id=sid;
 select coalesce(jsonb_agg(jsonb_build_object('seasonId',sid,'week',a.week,'status','approved','lineup',(select coalesce(jsonb_agg(v),'[]') from jsonb_array_elements(a.lineup) v where exists(select 1 from jsonb_array_elements(players) p where p->>'id'=v->>'playerId')),'bestPlayerId',case when exists(select 1 from jsonb_array_elements(players) p where p->>'id'=a.best_player_id) then a.best_player_id end) order by a.week),'[]') into awards from (select distinct on (week) * from league_seasons.weekly_awards_v2 where season_id=sid and status='approved' order by week,revision desc) a where visible;
 select coalesce(jsonb_agg(jsonb_build_object('seasonId',sid,'teamId',team_id,'type',case kind when 'cup' then 'cup_champion' else kind end,'approved',true) order by awarded_at),'[]') into honors from league_seasons.season_honors where season_id=sid;
 return jsonb_build_object('available',true,'season',jsonb_build_object('id',sid,'title',sr.title,'status',sr.status,'current',cur),'teams',teams,'officialStandings',official_standings,'players',players,'fixtures',fixtures,'awards',awards,'honors',honors,'cardsVisible',adm,'pointsRule',case when sr.rules->'approved'='true'::jsonb then jsonb_build_object('win',sr.rules->'win','draw',sr.rules->'draw','loss',sr.rules->'loss') end,
 'tieBreakers',case when sr.rules->'approved'='true' and jsonb_typeof(sr.rules->'tieBreakers')='array' then sr.rules->'tieBreakers' else '[]'::jsonb end,
 'rules',case when sr.rules->'approved'='true' and jsonb_typeof(sr.rules->'publicRules')='array' then sr.rules->'publicRules' else '[]'::jsonb end,
 'completeFixtureHistory',sr.rules->'completeFixtureHistory'='true'::jsonb and exists(select 1 from league_seasons.release_certificates c where c.season_id=sid),
 'awardPositions',case when sr.rules->'approved'='true' and jsonb_typeof(sr.rules->'awardPositions')='array' then sr.rules->'awardPositions' else '[]'::jsonb end,
 'permissions',jsonb_build_object('manageAwards',adm and cur and sr.status='active' and sr.rules->'approved'='true' and jsonb_typeof(sr.rules->'awardPositions')='array' and jsonb_array_length(sr.rules->'awardPositions')>0 and sr.rules->>'awardWeekBasis'='season_start'), 'asOf',statement_timestamp());
end $$;
revoke all on function league_seasons.stats_read(text) from public,anon,authenticated;
grant execute on function league_seasons.stats_read(text) to anon,authenticated;
create function public.league_stats_read(season_arg text) returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_seasons.stats_read(season_arg) $$;
revoke all on function public.league_stats_read(text) from public,anon,authenticated;
grant usage on schema league_seasons to anon,authenticated;
grant execute on function public.league_stats_read(text) to anon,authenticated;
-- A past week's eligibility must have stable participation evidence, not today's roster.
-- Current-week roster selections remain compatible with the approved manual award policy.
create function league_seasons.award_member_eligible_v2(sid text,pid text,d1 date,d2 date) returns boolean language sql stable set search_path=pg_catalog as $$
 select coalesce(nullif(pid,'') is not null and (
   exists(select 1 from league_seasons.match_v2 m where m.season_id=sid and m.status='approved' and m.match_date between d1 and d2 and (m.home_roster||m.away_roster) @> jsonb_build_array(pid))
   or (d2 >= (now() at time zone 'Asia/Tehran')::date and exists(select 1 from league_seasons.season_roster r where r.season_id=sid and r.player_id=pid))
 ),false)
$$;
revoke all on function league_seasons.award_member_eligible_v2(text,text,date,date) from public,anon,authenticated;
create function league_seasons.weekly_awards_action(op text,args jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid(); sid text:=args->>'seasonId';wk integer;sr league_seasons.season_registry%rowtype;prev league_seasons.weekly_awards_v2%rowtype;rev bigint;expect bigint;lineup jsonb;best text;why text;member jsonb;seen text[]:=array[]::text[];d1 date;d2 date;
begin
 if who is null or who is distinct from auth.uid() or not coalesce(league_seasons.is_admin(),false) then raise exception 'Manager required' using errcode='42501';end if;
 if jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>20000 or coalesce(args->>'week','')!~'^[1-9][0-9]{0,2}$' or coalesce(args->>'expectedRevision','')!~'^(0|[1-9][0-9]{0,10})$' then raise exception 'Invalid award payload';end if;
 wk:=(args->>'week')::int;expect:=(args->>'expectedRevision')::bigint;if wk<1 or wk>104 then raise exception 'Invalid week';end if;
 perform 1 from league_seasons.current_pointer where singleton and season_id=sid for update;if not found then raise exception 'Current season required';end if;
 select * into sr from league_seasons.season_registry where season_id=sid and status='active' for update;
 if not found or sr.rules->'approved' is distinct from 'true'::jsonb or sr.rules->>'awardWeekBasis' is distinct from 'season_start' or jsonb_typeof(sr.rules->'awardPositions') is distinct from 'array' then raise exception 'Approved award policy required';end if;
 d1:=sr.start_date+(wk-1)*7;d2:=d1+6;
 if d1>(now() at time zone 'Asia/Tehran')::date or (sr.end_date is not null and d1>sr.end_date) or not exists(select 1 from league_seasons.match_v2 m where m.season_id=sid and m.match_date between d1 and d2 and m.status='approved') then raise exception 'No approved match for week';end if;
 select * into prev from league_seasons.weekly_awards_v2 where season_id=sid and week=wk order by revision desc limit 1;
 rev:=coalesce(prev.revision,0);if rev<>expect then raise exception 'Award revision conflict' using errcode='PT409';end if;
 if op='draft' then
  lineup:=args->'lineup';best:=nullif(btrim(args->>'bestPlayerId'),'');why:=btrim(coalesce(args->>'reason',''));
  if jsonb_typeof(lineup) is distinct from 'array' or jsonb_array_length(lineup) not between 1 and 64 or char_length(why) not between 3 and 500 then raise exception 'Invalid lineup or sporting reason';end if;
  for member in select value from jsonb_array_elements(lineup) loop
   if jsonb_typeof(member) is distinct from 'object' or not league_seasons.award_member_eligible_v2(sid,member->>'playerId',d1,d2) or coalesce(member->>'playerId','')=any(seen) or not sr.rules->'awardPositions' @> jsonb_build_array(member->>'position') then raise exception 'Invalid or duplicate award player/position';end if;
   seen:=array_append(seen,member->>'playerId');
  end loop;
  if best is not null and not best=any(seen) then raise exception 'Best player must be in lineup';end if;
  select jsonb_agg(jsonb_build_object('playerId',v->>'playerId','position',v->>'position') order by ord) into lineup from jsonb_array_elements(lineup) with ordinality q(v,ord);
  insert into league_seasons.weekly_awards_v2(season_id,week,revision,status,lineup,best_player_id,reason,actor) values(sid,wk,rev+1,'draft',lineup,best,why,who);return jsonb_build_object('status','draft','revision',rev+1);
 elsif op='approve' and prev.status='draft' then
  if exists(select 1 from jsonb_array_elements(prev.lineup) m where not league_seasons.award_member_eligible_v2(sid,m->>'playerId',d1,d2) or not sr.rules->'awardPositions' @> jsonb_build_array(m->>'position')) then raise exception 'Award eligibility changed; review draft' using errcode='PT409';end if;
  insert into league_seasons.weekly_awards_v2(season_id,week,revision,status,lineup,best_player_id,reason,actor) values(sid,wk,rev+1,'approved',prev.lineup,prev.best_player_id,prev.reason,who);return jsonb_build_object('status','approved','revision',rev+1);
 else raise exception 'Invalid award action';end if;
end $$;
revoke all on function league_seasons.weekly_awards_action(text,jsonb) from public,anon,authenticated;
grant execute on function league_seasons.weekly_awards_action(text,jsonb) to authenticated;
create function public.league_weekly_awards_action(op text,args jsonb) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select league_seasons.weekly_awards_action(op,args) $$;
revoke all on function public.league_weekly_awards_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_weekly_awards_action(text,jsonb) to authenticated;
commit;
