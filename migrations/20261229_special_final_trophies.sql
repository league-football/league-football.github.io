BEGIN;
-- The approved final and its frozen roster are the canonical award ledger.
-- No counters are incremented in mutable legacy profiles or standings.
CREATE OR REPLACE FUNCTION league_seasons.capture_trophy_roster_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog' AS $$
DECLARE home_id text; frozen jsonb; expected integer;
BEGIN
 IF NEW.status IS DISTINCT FROM 'approved' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.editor_roster IS NOT NULL THEN
  NEW.editor_roster:=OLD.editor_roster; RETURN NEW;
 END IF;
 IF NEW.editor_roster IS NOT NULL THEN RETURN NEW; END IF;
 home_id:=NEW.home_team_id;
 IF NEW.kind='supercup' THEN
  SELECT winner_team_id INTO home_id FROM league_seasons.special_final_v1
  WHERE season_id=NEW.season_id AND kind='cup-final' AND status='approved';
 END IF;
 IF home_id IS NULL OR NEW.away_team_id IS NULL THEN RAISE EXCEPTION 'Cannot freeze final roster without both teams'; END IF;
 SELECT count(*) INTO expected FROM league_seasons.season_roster r
 WHERE r.season_id=NEW.season_id AND r.team_id IN(home_id,NEW.away_team_id);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.player_id,'name',p.name,'team',CASE WHEN r.team_id=home_id THEN 'home' ELSE 'away' END) ORDER BY r.team_id,r.player_id),'[]') INTO frozen
 FROM league_seasons.season_roster r CROSS JOIN league_private.snapshot ss
 JOIN LATERAL (SELECT min(nullif(btrim(x->>'name'),'')) name FROM jsonb_array_elements(COALESCE(ss.state#>'{league,players}','[]')) x WHERE x->>'id'=r.player_id HAVING count(*)=1) p ON p.name IS NOT NULL
 WHERE ss.id=1 AND r.season_id=NEW.season_id AND r.team_id IN(home_id,NEW.away_team_id);
 IF expected=0 OR jsonb_array_length(frozen)<>expected OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(frozen) e WHERE e->>'team'='home') OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(frozen) e WHERE e->>'team'='away') THEN
  RAISE EXCEPTION 'Cannot verify final roster';
 END IF;
 NEW.editor_roster:=frozen; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION league_seasons.capture_trophy_roster_v1() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS freeze_special_trophy_roster ON league_seasons.special_final_v1;
CREATE TRIGGER freeze_special_trophy_roster BEFORE INSERT OR UPDATE ON league_seasons.special_final_v1
FOR EACH ROW EXECUTE FUNCTION league_seasons.capture_trophy_roster_v1();

CREATE OR REPLACE FUNCTION league_seasons.special_trophy_rows_v1()
RETURNS TABLE(id text,kind text,team_id text,team_name text,match_date date,player_ids jsonb)
LANGUAGE sql STABLE SET search_path TO 'pg_catalog' AS $$
 SELECT m.season_id||':'||m.kind,m.kind,m.winner_team_id,t.name,m.match_date,
  CASE WHEN jsonb_typeof(m.editor_roster)='array' THEN
   (SELECT coalesce(jsonb_agg(DISTINCT e->>'id' ORDER BY e->>'id'),'[]') FROM jsonb_array_elements(m.editor_roster) e
    WHERE nullif(e->>'id','') IS NOT NULL AND e->>'team'=CASE WHEN m.winner_team_id=m.away_team_id THEN 'away' ELSE 'home' END)
   ELSE '[]'::jsonb END
 FROM league_seasons.special_final_v1 m
 JOIN league_seasons.season_teams t ON t.season_id=m.season_id AND t.team_id=m.winner_team_id
 LEFT JOIN league_seasons.special_final_v1 f ON f.season_id=m.season_id AND f.kind='cup-final' AND f.status='approved'
 WHERE m.kind IN('cup-final','supercup') AND m.status='approved' AND m.winner_team_id IN(m.away_team_id,CASE WHEN m.kind='cup-final' THEN m.home_team_id ELSE f.winner_team_id END)
 AND m.home_score IS NOT NULL AND m.away_score IS NOT NULL
 AND m.winner_team_id=CASE WHEN m.home_score>m.away_score OR (m.home_score=m.away_score AND m.home_penalties>m.away_penalties) THEN CASE WHEN m.kind='cup-final' THEN m.home_team_id ELSE f.winner_team_id END WHEN m.away_score>m.home_score OR (m.home_score=m.away_score AND m.away_penalties>m.home_penalties) THEN m.away_team_id END
$$;
REVOKE ALL ON FUNCTION league_seasons.special_trophy_rows_v1() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION league_seasons.public_special_trophies_v1()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',h.id,'kind',h.kind,'teamId',h.team_id,'teamName',h.team_name,'date',h.match_date,'playerIds',
  CASE WHEN league_seasons.core_manager() THEN h.player_ids ELSE (SELECT coalesce(jsonb_agg(DISTINCT p->>'id' ORDER BY p->>'id'),'[]') FROM league_private.snapshot s
   CROSS JOIN LATERAL jsonb_array_elements(coalesce(s.state#>'{league,players}','[]')) p
   WHERE s.id=1 AND s.state->'publishPlayers'='true'::jsonb AND p->>'status'='فعال' AND h.player_ids ? (p->>'id')) END) ORDER BY h.match_date,h.id),'[]')
 FROM league_seasons.special_trophy_rows_v1() h
$$;
REVOKE ALL ON FUNCTION league_seasons.public_special_trophies_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION league_seasons.public_special_trophies_v1() TO anon,authenticated;

CREATE OR REPLACE FUNCTION public.league_season_core_view(id_arg text DEFAULT NULL::text)
RETURNS jsonb LANGUAGE sql STABLE SET search_path TO 'pg_catalog' AS $$
 SELECT CASE WHEN v->'current'='true'::jsonb THEN v||jsonb_build_object('specialHonors',league_seasons.public_special_trophies_v1()) ELSE v END
 FROM (SELECT league_seasons.core_view(id_arg,false) v) s
$$;

-- Same authorized view path; other operations are unchanged. Only the bound
-- player's own trophies are returned, even when public players are hidden.
CREATE OR REPLACE FUNCTION public.league_player_account_v1(op text, args jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog' AS $$
DECLARE v jsonb; pid text; awards jsonb; base text; total numeric;
BEGIN
 v:=league_player_v1.run(op,args);
 IF op<>'view' OR v->'linked' IS DISTINCT FROM 'true'::jsonb THEN RETURN v; END IF;
 SELECT player_id INTO pid FROM league_player_v1.bindings WHERE uid=league_player_v1.active_uid();
 IF pid IS NULL OR jsonb_typeof(v->'profile') IS DISTINCT FROM 'object' THEN RETURN v; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',h.id,'kind',h.kind,'teamId',h.team_id,'teamName',h.team_name,'date',h.match_date) ORDER BY h.match_date,h.id),'[]') INTO awards
 FROM league_seasons.special_trophy_rows_v1() h WHERE h.player_ids ? pid;
 base:=translate(coalesce(v#>>'{profile,cups}',''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789');
 IF base~'^[0-9]{1,9}$' THEN total:=base::numeric+jsonb_array_length(awards);
 ELSIF jsonb_array_length(awards)>0 THEN total:=jsonb_array_length(awards); END IF;
 IF total IS NOT NULL THEN v:=jsonb_set(v,'{profile,cups}',to_jsonb(total)); END IF;
 RETURN jsonb_set(v,'{profile,specialHonors}',awards);
END $$;
COMMIT;
