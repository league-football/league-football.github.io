-- Issue authorization only. Password recovery itself uses Supabase Auth's native
-- one-time token and password update API; no direct auth-table writes.
CREATE OR REPLACE FUNCTION public.league_player_password_recovery_target_v1(player_id_arg text, consent_arg boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $function$
DECLARE who uuid:=league_player_v1.active_uid(); target uuid; nm text;
BEGIN
 IF who IS NULL OR consent_arg IS DISTINCT FROM true OR NOT EXISTS(
   SELECT 1 FROM league_contracts.approval_settings s JOIN auth.users u ON u.id=s.primary_user
   WHERE s.primary_user=who AND u.raw_app_meta_data->>'league_admin'='true'
 ) OR coalesce(auth.jwt()->'app_metadata'->>'league_admin','false')<>'true'
 THEN RAISE EXCEPTION 'primary manager confirmation required' USING ERRCODE='42501'; END IF;
 IF player_id_arg IS NULL OR length(player_id_arg) NOT BETWEEN 1 AND 128 THEN
   RAISE EXCEPTION 'invalid player' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(734211,hashtext(who::text));
 SELECT b.uid,coalesce(s.state->'profiles'->b.player_id->>'name',x->>'name') INTO target,nm
 FROM league_player_v1.bindings b JOIN auth.users u ON u.id=b.uid
 CROSS JOIN league_private.snapshot s
 CROSS JOIN LATERAL jsonb_array_elements(s.state#>'{league,players}') x
 WHERE s.id=1 AND x->>'id'=b.player_id AND b.player_id=player_id_arg
 AND b.uid<>who AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
 AND (u.banned_until IS NULL OR u.banned_until<=now())
 AND coalesce(u.raw_app_meta_data->>'league_admin','false')<>'true'
 AND u.raw_app_meta_data->>'league_player_alias'='true'
 AND u.email LIKE '%@league-player.example.com'
 AND NOT EXISTS(SELECT 1 FROM league_player_v1.account_restrictions r WHERE r.uid=b.uid)
 AND NOT EXISTS(SELECT 1 FROM league_player_v1.school_authorizers a WHERE a.uid=b.uid)
 AND league_ops.player_team(s.state,b.player_id) IS NOT NULL
 FOR UPDATE OF b;
 IF target IS NULL OR nm IS NULL OR length(nm) NOT BETWEEN 2 AND 60
 THEN RAISE EXCEPTION 'eligible verified player required' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM league_player_v1.account_management_log l WHERE l.target_uid=target
 AND l.operation='password_recovery_authorized' AND l.created_at>now()-interval '1 minute') OR
 (SELECT count(*) FROM league_player_v1.account_management_log l WHERE l.actor_uid=who
 AND l.operation='password_recovery_authorized' AND l.created_at>now()-interval '1 hour')>=5
 THEN RAISE EXCEPTION 'recovery rate limited' USING ERRCODE='P0001'; END IF;
 INSERT INTO league_player_v1.account_management_log(target_uid,actor_uid,operation,reason)
 VALUES(target,who,'password_recovery_authorized','Manager confirmed player identity, recovery consent and private handoff; authorization only.');
 RETURN jsonb_build_object('uid',target,'player_name',nm);
END $function$;
REVOKE ALL ON FUNCTION public.league_player_password_recovery_target_v1(text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.league_player_password_recovery_target_v1(text,boolean) TO authenticated;
