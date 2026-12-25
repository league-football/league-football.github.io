-- Public referee display for active/paused season fixtures; no user IDs or account details.
BEGIN;
CREATE OR REPLACE FUNCTION public.league_match_v2_list(sid text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 select coalesce(jsonb_agg(league_seasons.match_projection_v2(m)||case when m.status in ('scheduled','in_progress') and r.status in ('active','paused') then jsonb_build_object('refereeLabel',case when m.referee_uid is not null and league_seasons.match_referee_v2(m.season_id,m.referee_uid,m.home_team_id,m.away_team_id) then (select nullif(btrim(ref.label),'') from league_ops.referees ref where ref.user_id=m.referee_uid and ref.active) else null end) else '{}'::jsonb end||case when m.status='approved' then jsonb_build_object('publicDetails',jsonb_build_object('approved',true,'goals',coalesce((select jsonb_agg(jsonb_build_object('team',g->>'team','scorerLabel',null,'ownGoal',coalesce(g->'ownGoal'='true',false))) from jsonb_array_elements(rr.goals) g),'[]'::jsonb))) else '{}'::jsonb end order by m.match_date,m.slot),'[]') from league_seasons.match_v2 m
 join league_seasons.season_registry r on r.season_id=m.season_id
 left join lateral (select v.goals from league_seasons.match_report_v2 v where v.season_id=m.season_id and v.fixture_id=m.fixture_id and v.status='approved' order by v.report_revision desc limit 1) rr on true
 where m.season_id=sid and r.status in ('active','paused','closed','archived')
$function$
;
NOTIFY pgrst,'reload schema';
COMMIT;
