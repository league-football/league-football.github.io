-- Derived public prediction from complete, officially approved actual participation.
-- No private lineup/attendance/manager notes or player identifiers are returned.
BEGIN;
CREATE OR REPLACE FUNCTION league_seasons.match_prediction_v2(sid text,fid text)
RETURNS jsonb LANGUAGE sql STABLE SET search_path TO 'pg_catalog' AS $function$
WITH fixture AS (
 SELECT m.*,ss.state
 FROM league_seasons.match_v2 m
 JOIN league_seasons.current_pointer ptr ON ptr.singleton AND ptr.season_id=m.season_id
 JOIN league_seasons.season_registry sr ON sr.season_id=m.season_id AND sr.status IN ('active','paused')
 JOIN league_private.snapshot ss ON ss.id=1 AND ss.state->'publishPlayers'='true'::jsonb
 WHERE m.season_id=sid AND m.fixture_id=fid AND m.status='scheduled'
), sides AS (
 SELECT f.season_id,f.fixture_id,f.match_date,f.slot,f.state,side.team,side.tid
 FROM fixture f CROSS JOIN LATERAL (VALUES ('home',f.home_team_id),('away',f.away_team_id)) side(team,tid)
), recent AS (
 SELECT s.team,s.tid,h.fixture_id,h.home_team_id,h.away_team_id,rep.match_stats
 FROM sides s CROSS JOIN LATERAL (
  SELECT x.* FROM league_seasons.match_v2 x
  WHERE x.season_id=s.season_id AND x.status='approved' AND x.home_score IS NOT NULL AND x.away_score IS NOT NULL
    AND s.tid IN (x.home_team_id,x.away_team_id) AND (x.match_date,x.slot)<(s.match_date,s.slot)
  ORDER BY x.match_date DESC,x.slot DESC,x.fixture_id DESC LIMIT 3
 ) h LEFT JOIN LATERAL (
  SELECT r.match_stats,r.home_score,r.away_score FROM league_seasons.match_report_v2 r
   WHERE r.season_id=h.season_id AND r.fixture_id=h.fixture_id AND r.status='approved'
   ORDER BY r.report_revision DESC LIMIT 1
 ) rep ON rep.home_score=h.home_score AND rep.away_score=h.away_score
), complete AS (
 SELECT r.*,CASE WHEN r.match_stats#>'{completeness,participants}'='true'::jsonb
  AND jsonb_typeof(r.match_stats->'participants')='array'
 THEN r.match_stats->'participants' ELSE '[]'::jsonb END participants
 FROM recent r
), counts AS (
 SELECT c.team,c.fixture_id,
 COUNT(*) FILTER(WHERE p->>'teamId'=c.tid AND p->>'role' IN ('forward','midfielder','defender','goalkeeper') AND nullif(p->>'playerId','') IS NOT NULL) n
 FROM complete c CROSS JOIN LATERAL jsonb_array_elements(c.participants) p
 GROUP BY c.team,c.fixture_id
 HAVING count(*)=count(distinct p->>'playerId')
 AND bool_and(p->>'teamId' IN (c.home_team_id,c.away_team_id) AND p->>'role' IN ('forward','midfielder','defender','goalkeeper') AND nullif(p->>'playerId','') IS NOT NULL)
 AND count(*) FILTER(WHERE p->>'teamId'=c.home_team_id)>0 AND count(*) FILTER(WHERE p->>'teamId'=c.away_team_id)>0
), qualified AS (
 SELECT team,min(n) n FROM counts GROUP BY team HAVING count(*)=3 AND min(n)=max(n) AND min(n)>0
), observations AS (
 SELECT c.team,p->>'playerId' pid,min(p->>'role') position
 FROM complete c CROSS JOIN LATERAL jsonb_array_elements(c.participants) p JOIN qualified q ON q.team=c.team
 WHERE p->>'teamId'=c.tid GROUP BY c.team,p->>'playerId'
 HAVING count(distinct c.fixture_id)>=2 AND count(distinct p->>'role')=1
), candidates AS (
 SELECT s.team,o.pid,p.name,case o.position WHEN 'goalkeeper' THEN 'gk' WHEN 'defender' THEN 'def' WHEN 'midfielder' THEN 'mid' WHEN 'forward' THEN 'att' END position
 FROM sides s JOIN observations o ON o.team=s.team
 JOIN league_seasons.season_roster r ON r.season_id=s.season_id AND r.team_id=s.tid AND r.player_id=o.pid
 JOIN LATERAL (
  SELECT min(nullif(btrim(x->>'name'),'')) name FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s.state#>'{league,players}')='array' THEN s.state#>'{league,players}' ELSE '[]'::jsonb END) x
  WHERE x->>'id'=o.pid AND x->>'status'='فعال'
  HAVING count(*)=1
 ) p ON p.name IS NOT NULL
 WHERE NOT EXISTS(SELECT 1 FROM league_seasons.match_eligibility_v2 e WHERE e.season_id=s.season_id AND e.fixture_id=s.fixture_id AND e.team_id=s.tid AND e.player_id=o.pid AND NOT e.eligible)
), prediction AS (
 SELECT q.team,jsonb_agg(jsonb_build_object('name',c.name,'position',c.position) ORDER BY CASE c.position WHEN 'gk' THEN 1 WHEN 'def' THEN 2 WHEN 'mid' THEN 3 ELSE 4 END,c.name) players
 FROM qualified q JOIN candidates c ON c.team=q.team
 GROUP BY q.team,q.n HAVING count(*)=q.n AND count(distinct c.pid)=q.n
)
SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM fixture) THEN NULL ELSE jsonb_build_object('generated',true,'publishPlayers',true,'source','official-complete-participation','basisMatches',3,
 'teams',coalesce((SELECT jsonb_agg(jsonb_build_object('team',p.team,'players',p.players) ORDER BY p.team) FROM prediction p),'[]'::jsonb)) END
$function$;
REVOKE ALL ON FUNCTION league_seasons.match_prediction_v2(text,text) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.league_match_v2_list(sid text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 select coalesce(jsonb_agg(league_seasons.match_projection_v2(m)||case when m.status in ('scheduled','in_progress') and r.status in ('active','paused') then jsonb_build_object('refereeLabel',case when m.referee_uid is not null and league_seasons.match_referee_v2(m.season_id,m.referee_uid,m.home_team_id,m.away_team_id) then (select nullif(btrim(ref.label),'') from league_ops.referees ref where ref.user_id=m.referee_uid and ref.active) else null end) else '{}'::jsonb end||case when m.status='scheduled' and r.status in ('active','paused') then jsonb_build_object('publicPregamePrediction',league_seasons.match_prediction_v2(m.season_id,m.fixture_id)) else '{}'::jsonb end||case when m.status='approved' then jsonb_build_object('publicDetails',jsonb_build_object('approved',true,'goals',coalesce((select jsonb_agg(jsonb_build_object('team',g->>'team','scorerLabel',null,'ownGoal',coalesce(g->'ownGoal'='true',false))) from jsonb_array_elements(rr.goals) g),'[]'::jsonb))) else '{}'::jsonb end order by m.match_date,m.slot),'[]') from league_seasons.match_v2 m
 join league_seasons.season_registry r on r.season_id=m.season_id
 left join lateral (select v.goals from league_seasons.match_report_v2 v where v.season_id=m.season_id and v.fixture_id=m.fixture_id and v.status='approved' order by v.report_revision desc limit 1) rr on true
 where m.season_id=sid and r.status in ('active','paused','closed','archived')
$function$
;
NOTIFY pgrst,'reload schema';
COMMIT;
