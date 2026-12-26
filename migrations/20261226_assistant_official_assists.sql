-- Add existing verified goal-linked assists to the already-authorized sporting projection. No rows, privileges or referee/card scopes changed.
CREATE OR REPLACE FUNCTION league_seasons.stats_read(sid text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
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
 'assistCoverage',coalesce(visible and r.status='approved' and r.match_stats#>'{completeness,assists}'='true'::jsonb and jsonb_typeof(r.match_stats->'assists')='array' and jsonb_array_length(case when jsonb_typeof(r.match_stats->'assists')='array' then r.match_stats->'assists' else '[]'::jsonb end)=jsonb_array_length(r.goals),false),'appearanceCoverage',false,'cardCoverage',adm and r.status='approved','eventCoverage',false,
 'events',case when visible and r.status='approved' then (select coalesce(jsonb_agg(event),'[]') from (
 select jsonb_build_object('id',m.fixture_id||':goal:'||ord,'type','goal','playerId',g->>'scorerId','ownGoal',coalesce((g->>'ownGoal')::boolean,false)) event from jsonb_array_elements(r.goals) with ordinality q(g,ord) where exists(select 1 from jsonb_array_elements(players) p where p->>'id'=g->>'scorerId')
 union all
 select jsonb_build_object('id',m.fixture_id||':assist:'||(a->>'goalIndex'),'type','assist','playerId',a->>'playerId') event
 from jsonb_array_elements(case when jsonb_typeof(r.match_stats->'assists')='array' then r.match_stats->'assists' else '[]'::jsonb end) a
 join lateral (select g from jsonb_array_elements(r.goals) with ordinality qg(g,idx) where (idx-1)::text=a->>'goalIndex' limit 1) matched on true
 where jsonb_typeof(a->'playerId')='string' and (not (a?'goalType')) and coalesce(matched.g->>'ownGoal','false')<>'true'
 and matched.g->>'scorerId' is not null and matched.g->>'scorerId'<>a->>'playerId'
 and (case matched.g->>'team' when 'home' then m.home_roster when 'away' then m.away_roster else '[]'::jsonb end)@>jsonb_build_array(a->>'playerId')
 and exists(select 1 from jsonb_array_elements(players) p where p->>'id'=a->>'playerId')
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
end $function$
;
