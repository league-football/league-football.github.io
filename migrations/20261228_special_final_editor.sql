BEGIN;
ALTER TABLE league_seasons.special_final_v1 ADD COLUMN IF NOT EXISTS editor_details jsonb NOT NULL DEFAULT '{}'::jsonb, ADD COLUMN IF NOT EXISTS public_details jsonb NOT NULL DEFAULT '{}'::jsonb, ADD COLUMN IF NOT EXISTS editor_roster jsonb;
CREATE TABLE IF NOT EXISTS league_seasons.special_final_revision_v1(season_id text NOT NULL,kind text NOT NULL,revision bigint NOT NULL,actor uuid NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now(),prior jsonb NOT NULL, PRIMARY KEY(season_id,kind,revision));
ALTER TABLE league_seasons.special_final_revision_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON league_seasons.special_final_revision_v1 FROM public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.league_special_finals_v1_read()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 select jsonb_build_object('ready',exists(select 1 from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton and p.season_id='1405-2' and r.status='active' and not exists(select 1 from league_seasons.special_final_v1 x where x.season_id=p.season_id)),
 'matches',coalesce((select jsonb_agg(jsonb_build_object('kind',m.kind,'date',m.match_date,'slot',m.slot,'home',h.name,'away',a.name,'status',m.status,
 'homeScore',m.home_score,'awayScore',m.away_score,'homePenalties',m.home_penalties,'awayPenalties',m.away_penalties,'winner',w.name,'revision',m.revision,'details',CASE WHEN EXISTS(SELECT 1 FROM league_private.snapshot ss WHERE ss.id=1 AND ss.state->'publishPlayers'='true'::jsonb) THEN m.public_details ELSE '{}'::jsonb END) order by m.slot)
 from league_seasons.special_final_v1 m
 left join league_seasons.special_final_v1 f on f.season_id=m.season_id and f.kind='cup-final' and f.status='approved'
 left join league_seasons.season_teams h on h.season_id=m.season_id and h.team_id=case when m.kind='cup-final' then m.home_team_id else f.winner_team_id end
 join league_seasons.season_teams a on a.season_id=m.season_id and a.team_id=m.away_team_id
 left join league_seasons.season_teams w on w.season_id=m.season_id and w.team_id=m.winner_team_id
 where m.season_id='1405-2'),'[]'::jsonb));
$function$
;
CREATE OR REPLACE FUNCTION public.league_special_final_edit_v1(op text,args jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog' AS $edit$
DECLARE who uuid:=auth.uid(); m league_seasons.special_final_v1%ROWTYPE; home_id text; hs integer; aws integer; hp integer; ap integer; win text;
 roster jsonb; details jsonb; projected jsonb:='{}'; item jsonb; player jsonb; helper jsonb; k text; g jsonb:='[]'; c jsonb:='[]'; team text;
BEGIN
 IF who IS NULL OR NOT coalesce(league_seasons.core_manager(),false) THEN RAISE EXCEPTION 'Manager required' USING errcode='42501'; END IF;
 IF jsonb_typeof(args) IS DISTINCT FROM 'object' OR pg_column_size(args)>24000 THEN RAISE EXCEPTION 'Invalid payload'; END IF;
 PERFORM 1 FROM league_seasons.current_pointer p JOIN league_seasons.season_registry sr USING(season_id) WHERE p.singleton AND p.season_id='1405-2' AND sr.status='active' FOR UPDATE OF p;
 IF NOT FOUND THEN RAISE EXCEPTION 'Not active season'; END IF;
 SELECT * INTO m FROM league_seasons.special_final_v1 WHERE season_id='1405-2' AND kind=args->>'kind' FOR UPDATE;
 IF NOT FOUND OR m.status<>'approved' THEN RAISE EXCEPTION 'Official result required'; END IF;
 home_id:=m.home_team_id;
 IF m.kind='supercup' THEN SELECT winner_team_id INTO home_id FROM league_seasons.special_final_v1 WHERE season_id=m.season_id AND kind='cup-final' AND status='approved'; END IF;
 IF home_id IS NULL THEN RAISE EXCEPTION 'Final winner not determined'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.player_id,'name',p.name,'team',CASE WHEN r.team_id=home_id THEN 'home' ELSE 'away' END) ORDER BY r.team_id,p.name),'[]') INTO roster
 FROM league_seasons.season_roster r CROSS JOIN league_private.snapshot ss
 JOIN LATERAL (SELECT min(nullif(btrim(x->>'name'),'')) name FROM jsonb_array_elements(CASE WHEN jsonb_typeof(ss.state#>'{league,players}')='array' THEN ss.state#>'{league,players}' ELSE '[]' END) x WHERE x->>'id'=r.player_id AND x->>'status'='فعال' HAVING count(*)=1) p ON p.name IS NOT NULL
 WHERE ss.id=1 AND r.season_id=m.season_id AND r.team_id IN(home_id,m.away_team_id);
 roster:=coalesce(m.editor_roster,roster);
 IF op='read' THEN RETURN jsonb_build_object('roster',roster,'details',m.editor_details,'revision',m.revision); END IF;
 IF op<>'save' OR (args->>'expectedRevision')::bigint IS DISTINCT FROM m.revision THEN RAISE EXCEPTION 'Revision conflict' USING errcode='PT409'; END IF;
 IF jsonb_typeof(args->'homeScore') IS DISTINCT FROM 'number' OR jsonb_typeof(args->'awayScore') IS DISTINCT FROM 'number' OR args->>'homeScore' !~ '^[0-9]{1,2}$' OR args->>'awayScore' !~ '^[0-9]{1,2}$' THEN RAISE EXCEPTION 'Invalid score'; END IF;
 hs:=(args->>'homeScore')::int; aws:=(args->>'awayScore')::int;
 IF hs=aws THEN
 IF jsonb_typeof(args->'homePenalties') IS DISTINCT FROM 'number' OR jsonb_typeof(args->'awayPenalties') IS DISTINCT FROM 'number' OR args->>'homePenalties' !~ '^[0-9]{1,2}$' OR args->>'awayPenalties' !~ '^[0-9]{1,2}$' THEN RAISE EXCEPTION 'Distinct penalty scores required'; END IF;
 hp:=(args->>'homePenalties')::int; ap:=(args->>'awayPenalties')::int; IF hp=ap THEN RAISE EXCEPTION 'Distinct penalty scores required'; END IF;
 ELSIF args->>'homePenalties' IS NOT NULL OR args->>'awayPenalties' IS NOT NULL THEN RAISE EXCEPTION 'Penalty scores only for tied results'; END IF;
 win:=CASE WHEN hs>aws OR (hs=aws AND hp>ap) THEN home_id ELSE m.away_team_id END;
 IF m.kind='cup-final' AND win IS DISTINCT FROM m.winner_team_id AND EXISTS(SELECT 1 FROM league_seasons.special_final_v1 WHERE season_id=m.season_id AND kind='supercup' AND status='approved') THEN RAISE EXCEPTION 'Cannot change participant of completed supercup'; END IF;
 details:=coalesce(args->'details','{}');
 IF jsonb_typeof(details) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(details) x WHERE x NOT IN('goals','cards','bestDefender','bestGoalkeeper','bestPlayer')) THEN RAISE EXCEPTION 'Invalid details'; END IF;
 IF details ? 'goals' THEN
 IF jsonb_typeof(details->'goals') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid goals'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(details->'goals') a WHERE a->>'team'='home')>hs OR (SELECT count(*) FROM jsonb_array_elements(details->'goals') a WHERE a->>'team'='away')>aws THEN RAISE EXCEPTION 'Goals exceed score'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(details->'goals') LOOP
 team:=item->>'team'; player:=NULL; helper:=NULL;
 IF team NOT IN('home','away') OR team IS NULL THEN RAISE EXCEPTION 'Invalid goal team'; END IF;
 SELECT x INTO player FROM jsonb_array_elements(roster) x WHERE x->>'id'=item->>'scorer' AND x->>'team'=team;
 IF player IS NULL THEN RAISE EXCEPTION 'Invalid scorer'; END IF;
 IF nullif(item->>'assist','') IS NOT NULL AND item->>'assist'<>'none' THEN SELECT x INTO helper FROM jsonb_array_elements(roster) x WHERE x->>'id'=item->>'assist' AND x->>'team'=team AND x->>'id'<>player->>'id'; IF helper IS NULL THEN RAISE EXCEPTION 'Invalid assist'; END IF; END IF;
 g:=g||jsonb_build_array(jsonb_build_object('team',team,'scorerLabel',player->>'name','assistLabel',helper->>'name','assistStatus',CASE WHEN item->>'assist'='none' THEN 'none' ELSE NULL END));
 END LOOP;
 projected:=projected||jsonb_build_object('goals',g);
 END IF;
 IF details ? 'cards' THEN
 IF jsonb_typeof(details->'cards') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid cards'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(details->'cards'))<>(SELECT count(DISTINCT value->>'player') FROM jsonb_array_elements(details->'cards')) THEN RAISE EXCEPTION 'Duplicate card'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(details->'cards') LOOP
 SELECT x INTO player FROM jsonb_array_elements(roster) x WHERE x->>'id'=item->>'player';
 IF player IS NULL OR item->>'yellow' NOT IN('0','1','2') OR jsonb_typeof(item->'yellow') IS DISTINCT FROM 'number' OR jsonb_typeof(item->'red') IS DISTINCT FROM 'boolean' OR (item->>'yellow'='0' AND item->>'red'='false') THEN RAISE EXCEPTION 'Invalid card'; END IF;
 c:=c||jsonb_build_array(jsonb_build_object('playerLabel',player->>'name','yellow',(item->>'yellow')::int,'red',(item->>'red')::boolean));
 END LOOP; projected:=projected||jsonb_build_object('cards',c);
 END IF;
 FOREACH k IN ARRAY ARRAY['bestDefender','bestGoalkeeper','bestPlayer'] LOOP
 IF nullif(details->>k,'') IS NOT NULL THEN SELECT x INTO player FROM jsonb_array_elements(roster) x WHERE x->>'id'=details->>k; IF player IS NULL THEN RAISE EXCEPTION 'Invalid award'; END IF; projected:=projected||jsonb_build_object(k||'Label',player->>'name'); END IF;
 END LOOP;
 INSERT INTO league_seasons.special_final_revision_v1(season_id,kind,revision,actor,prior) VALUES(m.season_id,m.kind,m.revision,who,to_jsonb(m));
 UPDATE league_seasons.special_final_v1 SET home_score=hs,away_score=aws,home_penalties=hp,away_penalties=ap,winner_team_id=win,editor_details=details,public_details=projected,editor_roster=roster,revision=revision+1,updated_by=who,updated_at=now() WHERE season_id=m.season_id AND kind=m.kind;
 RETURN public.league_special_finals_v1_read();
END $edit$;
REVOKE ALL ON FUNCTION public.league_special_final_edit_v1(text,jsonb) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.league_special_final_edit_v1(text,jsonb) TO authenticated;
COMMIT;
