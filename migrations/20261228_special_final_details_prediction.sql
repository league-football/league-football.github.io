BEGIN;
CREATE OR REPLACE FUNCTION league_seasons.match_prediction_v2(sid text, fid text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
WITH fixture AS (
 SELECT m.season_id,m.fixture_id,m.match_date,m.slot,m.home_team_id,m.away_team_id,ss.state
 FROM league_seasons.match_v2 m
 JOIN league_seasons.current_pointer ptr ON ptr.singleton AND ptr.season_id=m.season_id
 JOIN league_seasons.season_registry sr ON sr.season_id=m.season_id AND sr.status IN ('active','paused')
 JOIN league_private.snapshot ss ON ss.id=1 AND ss.state->'publishPlayers'='true'::jsonb
 WHERE m.season_id=sid AND m.fixture_id=fid AND m.status='scheduled' AND fid NOT IN ('special-cup-final','special-supercup')
 UNION ALL
 SELECT m.season_id,'special-'||m.kind,m.match_date,m.slot,
   CASE WHEN m.kind='cup-final' THEN m.home_team_id ELSE f.winner_team_id END,m.away_team_id,ss.state
 FROM league_seasons.special_final_v1 m
 JOIN league_seasons.current_pointer ptr ON ptr.singleton AND ptr.season_id=m.season_id
 JOIN league_seasons.season_registry sr ON sr.season_id=m.season_id AND sr.status IN ('active','paused')
 JOIN league_private.snapshot ss ON ss.id=1 AND ss.state->'publishPlayers'='true'::jsonb
 LEFT JOIN league_seasons.special_final_v1 f ON f.season_id=m.season_id AND f.kind='cup-final' AND f.status='approved'
 WHERE m.season_id=sid AND 'special-'||m.kind=fid AND m.status='scheduled'
), sides AS (
 SELECT f.season_id,f.fixture_id,f.match_date,f.slot,f.state,side.team,side.tid
 FROM fixture f CROSS JOIN LATERAL (VALUES ('home',f.home_team_id),('away',f.away_team_id)) side(team,tid)
), recent AS (
 SELECT s.team,s.tid,h.fixture_id,h.home_team_id,h.away_team_id,h.match_date,h.slot,rep.match_stats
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
 -- A report lists everyone who participated, including substitutions.
 SELECT team,4 n FROM counts GROUP BY team HAVING count(*)=3 AND min(n)>0
), appearances AS (
 SELECT c.team,p->>'playerId' pid,p->>'role' position,c.fixture_id,c.match_date,c.slot
 FROM complete c CROSS JOIN LATERAL jsonb_array_elements(c.participants) p JOIN qualified q ON q.team=c.team
 WHERE p->>'teamId'=c.tid
), recurring AS (
 SELECT team,pid,count(distinct fixture_id) appearances, max(match_date) last_day
 FROM appearances GROUP BY team,pid HAVING count(distinct fixture_id)>=2
), role_counts AS (
 SELECT team,pid,position,count(*) frequency,max((match_date-date '2000-01-01')*10+slot) last_match
 FROM appearances GROUP BY team,pid,position
), observations AS (
 SELECT r.team,r.pid,r.appearances,r.last_day,z.position
 FROM recurring r JOIN LATERAL (SELECT c.position FROM role_counts c WHERE c.team=r.team AND c.pid=r.pid ORDER BY c.frequency DESC,c.last_match DESC,c.position LIMIT 1) z ON true
), candidates AS (
 SELECT s.team,o.pid,p.name,o.appearances,o.last_day,case o.position WHEN 'goalkeeper' THEN 'gk' WHEN 'defender' THEN 'def' WHEN 'midfielder' THEN 'mid' WHEN 'forward' THEN 'att' END position
 FROM sides s JOIN observations o ON o.team=s.team
 JOIN league_seasons.season_roster r ON r.season_id=s.season_id AND r.team_id=s.tid AND r.player_id=o.pid
 JOIN LATERAL (
  SELECT min(nullif(btrim(x->>'name'),'')) name FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s.state#>'{league,players}')='array' THEN s.state#>'{league,players}' ELSE '[]'::jsonb END) x
  WHERE x->>'id'=o.pid AND x->>'status'='فعال'
  HAVING count(*)=1
 ) p ON p.name IS NOT NULL
 WHERE NOT EXISTS(SELECT 1 FROM league_seasons.match_eligibility_v2 e WHERE e.season_id=s.season_id AND e.fixture_id=s.fixture_id AND e.team_id=s.tid AND e.player_id=o.pid AND NOT e.eligible)
), role_ranked AS (
 SELECT c.*,row_number() OVER(PARTITION BY c.team,c.position ORDER BY c.appearances DESC,c.last_day DESC,c.pid COLLATE "C") role_pick
 FROM candidates c
), ranked AS (
 -- Keep an observed goalkeeper and cover recorded outfield roles where possible.
 -- Then fill remaining places by attendance, never invent a position or a player.
 SELECT c.*,q.n,row_number() OVER(PARTITION BY c.team ORDER BY
   CASE WHEN c.position='gk' THEN 0 WHEN c.role_pick=1 THEN 1 ELSE 2 END,
   c.appearances DESC,c.last_day DESC,c.pid COLLATE "C") pick
 FROM role_ranked c JOIN qualified q ON q.team=c.team
 WHERE c.position<>'gk' OR c.role_pick=1
), prediction AS (
 SELECT q.team,q.n expected_count,jsonb_agg(jsonb_build_object('name',c.name,'position',c.position) ORDER BY CASE c.position WHEN 'gk' THEN 1 WHEN 'def' THEN 2 WHEN 'mid' THEN 3 ELSE 4 END,c.name) players
 FROM qualified q JOIN ranked c ON c.team=q.team AND c.pick<=q.n
 GROUP BY q.team,q.n
)
SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM fixture) THEN NULL ELSE jsonb_build_object('generated',true,'publishPlayers',true,'source','official-complete-participation','basisMatches',3,
 'teams',coalesce((SELECT jsonb_agg(jsonb_build_object('team',p.team,'players',p.players,'expectedCount',p.expected_count) ORDER BY p.team) FROM prediction p),'[]'::jsonb)) END
$function$
;
REVOKE ALL ON FUNCTION league_seasons.match_prediction_v2(text,text) FROM public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.league_special_final_prediction_v1(kind_arg text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog' AS $special$
 SELECT CASE WHEN kind_arg IN ('cup-final','supercup')
 THEN league_seasons.match_prediction_v2('1405-2','special-'||kind_arg) ELSE NULL END;
$special$;
REVOKE ALL ON FUNCTION public.league_special_final_prediction_v1(text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.league_special_final_prediction_v1(text) TO anon,authenticated;
COMMIT;
