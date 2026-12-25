-- Restore the original manager result entry point without impersonating a referee.
ALTER TABLE league_seasons.match_report_v2 ALTER COLUMN referee_uid DROP NOT NULL;
ALTER TABLE league_seasons.match_report_v2 ADD CONSTRAINT manager_approved_report_without_referee CHECK (referee_uid IS NOT NULL OR (status='approved' AND reviewed_by IS NOT NULL AND COALESCE(length(reason),0)>=5));
CREATE OR REPLACE FUNCTION public.league_match_v2_action(op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare who uuid:=league_player_v1.active_uid(); mgr boolean:=league_seasons.is_admin(); sid text;fid text;expected bigint;
 m league_seasons.match_v2%rowtype; old_m jsonb; r league_seasons.match_report_v2%rowtype;
 why text; dt date;z integer;h text;a text;ref uuid; home_n integer;away_n integer;
 g jsonb; goals_n jsonb; cards_n jsonb; hg integer:=0;ag integer:=0; expected_team text; player_key text; state_target text; cfg jsonb; cup_policy jsonb; leg_n integer; tie_key text; hp integer; ap integer; first_leg league_seasons.match_v2%rowtype;
 lo date;hi date;selected jsonb:='[]';expected_set jsonb; private_report jsonb; draw_plan jsonb;draw_ref jsonb;
begin
 if who is null or who is distinct from auth.uid() then raise exception 'Authentication required' using errcode='42501';end if;
 if jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>50000 then raise exception 'Invalid payload' using errcode='22023';end if;
 sid:=args->>'seasonId';fid:=args->>'id';why:=nullif(btrim(coalesce(args->>'reason','')),'');
 if sid is null or length(sid)>40 then raise exception 'Invalid season' using errcode='22023';end if;
 -- All mutations for the active season are serialized. Lock the pointer before
 -- registry state so a concurrent activation cannot move writes into another season.
 perform 1 from league_seasons.current_pointer ptr where ptr.singleton and ptr.season_id=sid for update;
 if not found or not exists(select 1 from league_seasons.season_registry sr where sr.season_id=sid and sr.status='active') then raise exception 'Not active season' using errcode='22023';end if;
 if op in ('create','assign','postpone','cancel','reschedule','bulk-preview','bulk-apply','review','correct','referee-suggestions','points-adjust','bulk-create','draw-referee-preview','manager-result') and not coalesce(mgr,false) then raise exception 'Manager required' using errcode='42501';end if;
 if op in ('bulk-preview','bulk-apply') then
  lo:=(args->>'from')::date;hi:=(args->>'to')::date;state_target:=args->>'status';
  if lo is null or hi is null or lo>hi or hi-lo>90 or coalesce(state_target,'') not in ('cancelled','postponed') or length(coalesce(why,'')) not between 5 and 500 then raise exception 'Invalid bulk request' using errcode='22023';end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',v.fixture_id,'revision',v.revision) order by v.fixture_id),'[]') into selected from league_seasons.match_v2 v
   where v.season_id=sid and v.match_date between lo and hi and (v.status='scheduled' or (v.status='in_progress' and state_target='postponed'));
  if op='bulk-preview' then return jsonb_build_object('affected',selected);end if;
  expected_set:=args->'expected';
  if expected_set is distinct from selected then raise exception 'Bulk preview stale' using errcode='PT409';end if;
  insert into league_seasons.match_holiday_v2(season_id,day,reason,actor) select sid,lo+n,why,who from generate_series(0,hi-lo) n on conflict(season_id,day) do nothing;
  for m in select * from league_seasons.match_v2 v where v.season_id=sid and exists(select 1 from jsonb_array_elements(selected) e where e->>'id'=v.fixture_id) order by v.fixture_id loop
   old_m:=to_jsonb(m);
   update league_seasons.match_v2 v set status=state_target,revision=v.revision+1,updated_by=who,updated_at=now(),live_home_score=null,live_away_score=null where v.season_id=sid and v.fixture_id=m.fixture_id returning * into m;
   insert into league_seasons.match_history_v2(season_id,fixture_id,actor,op,reason,old_record,new_record) values(sid,m.fixture_id,who,op,why,old_m,to_jsonb(m));
  end loop;return jsonb_build_object('affected',selected);
 end if;
 if op in ('bulk-create','draw-referee-preview') then
  if jsonb_typeof(args->'fixtures') is distinct from 'array' or jsonb_array_length(args->'fixtures') not between 1 and 128 or length(coalesce(args->>'seed','')) not between 1 and 120 then raise exception 'Invalid draw batch' using errcode='22023';end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',v.fixture_id,'revision',v.revision) order by v.fixture_id collate "C"),'[]') into selected from league_seasons.match_v2 v where v.season_id=sid;
  if args->'expected' is distinct from selected then raise exception 'Draw preview stale' using errcode='PT409';end if;
  draw_plan:=league_seasons.draw_referee_plan_v1(sid,args->'fixtures',args->>'seed');
  if op='draw-referee-preview' then return jsonb_build_object('assignments',draw_plan,'planToken',md5(draw_plan::text));end if;
  if (args ? 'refereePlan' and args->'refereePlan' is distinct from draw_plan) or (args ? 'refereePlanToken' and args->>'refereePlanToken' is distinct from md5(draw_plan::text)) then raise exception 'Referee preview stale' using errcode='PT409';end if;
  for g in select value from jsonb_array_elements(args->'fixtures') loop
   if jsonb_typeof(g) is distinct from 'object' or g->>'competition' is distinct from 'league' then raise exception 'Draw supports league fixtures only' using errcode='22023';end if;
   perform public.league_match_v2_action('create',g||jsonb_build_object('seasonId',sid));
  end loop;
  for draw_ref in select value from jsonb_array_elements(draw_plan) loop
   if draw_ref->>'refereeUid' is not null then perform public.league_match_v2_action('assign',jsonb_build_object('seasonId',sid,'id',draw_ref->>'id','expectedRevision',0,'refereeUid',draw_ref->>'refereeUid','reason','Automatic weekly draw assignment'));end if;
  end loop;
  insert into league_seasons.match_draw_v2(season_id,request_id,seed,fixtures,actor) values(sid,(args->>'requestId')::uuid,args->>'seed',args->'fixtures',who);
  return public.league_match_v2_list(sid);
 end if;
 if op='points-adjust' then
  if coalesce(args->>'delta','')!~'^-?[0-9]{1,5}$' or length(coalesce(why,'')) not between 5 and 500 then raise exception 'Adjustment requires signed integer and reason' using errcode='22023';end if;
  insert into league_seasons.match_points_adjustment_v2(season_id,team_id,request_id,delta,reason,actor) values(sid,args->>'teamId',(args->>'requestId')::uuid,(args->>'delta')::integer,why,who);
  return public.league_match_v2_standings(sid);
 end if;
 if fid is null or length(fid) not between 1 and 120 then raise exception 'Invalid fixture id' using errcode='22023';end if;
 if op='create' then
  -- Legacy records use fixture ID alone. Preserve global identity across all seasons.
  if exists(select 1 from league_private.snapshot ss cross join lateral jsonb_array_elements(case when jsonb_typeof(ss.state#>'{league,weeklyFixtures}')='array' then ss.state#>'{league,weeklyFixtures}' else '[]'::jsonb end) f where f->>'id'=fid)
   or exists(select 1 from league_seasons.archives ar cross join lateral jsonb_array_elements(case when jsonb_typeof(ar.payload#>'{state,league,weeklyFixtures}')='array' then ar.payload#>'{state,league,weeklyFixtures}' else '[]'::jsonb end) f where f->>'id'=fid) then raise exception 'Fixture id already exists in legacy history' using errcode='22023';end if;
  h:=args->>'home';a:=args->>'away';dt:=(args->>'date')::date;z:=(args->>'slot')::integer;
  if dt is null or z is null or z not between 2 and 5 or h is null or a is null or h=a then raise exception 'Invalid fixture' using errcode='22023';end if;
  if not exists(select 1 from league_seasons.season_teams t where t.season_id=sid and t.team_id=h) or not exists(select 1 from league_seasons.season_teams t where t.season_id=sid and t.team_id=a) then raise exception 'Invalid teams' using errcode='22023';end if;
  perform league_seasons.match_schedule_guard_v2(sid,fid,h,a,dt,z);
  if args->>'competition'='league' then
   select rules into cfg from league_seasons.season_registry where season_id=sid;
   if cfg->'maxMeetings' is not null and cfg->'maxMeetings'<>'null'::jsonb then
    if coalesce(cfg->>'maxMeetings','')!~'^([1-9]|1[0-9]|20)$' then raise exception 'Invalid maximum meetings policy' using errcode='22023';end if;
    if (select count(*) from league_seasons.match_v2 v where v.season_id=sid and v.competition='league' and v.status<>'cancelled' and ((v.home_team_id=h and v.away_team_id=a) or (v.home_team_id=a and v.away_team_id=h))) >= (cfg->>'maxMeetings')::integer then raise exception 'Maximum meetings exceeded' using errcode='22023';end if;
   end if;
  end if;
  if args->>'competition'='cup' then
   select rules->'cupFormat' into cup_policy from league_seasons.season_registry where season_id=sid;
   if jsonb_typeof(cup_policy) is distinct from 'object' or coalesce(cup_policy->>'legs','') not in ('1','2') or coalesce(cup_policy->>'penaltyPolicy','') not in ('allowed','not-allowed') then raise exception 'Approved cup format required' using errcode='22023';end if;
   tie_key:=args->>'cupTieId';leg_n:=(args->>'cupLeg')::integer;
   if tie_key is null or length(tie_key) not between 1 and 120 or leg_n is null or leg_n not between 1 and (cup_policy->>'legs')::integer then raise exception 'Invalid cup tie' using errcode='22023';end if;
   if leg_n=2 then
    select * into first_leg from league_seasons.match_v2 v where v.season_id=sid and v.cup_tie_id=tie_key and v.cup_leg=1;
    if not found or first_leg.home_team_id<>a or first_leg.away_team_id<>h or first_leg.match_date>dt or (first_leg.match_date=dt and first_leg.slot>=z) then raise exception 'Invalid return leg' using errcode='22023';end if;
   end if;
  end if;
  insert into league_seasons.match_v2(season_id,fixture_id,home_team_id,away_team_id,match_date,slot,competition,cup_tie_id,cup_leg,updated_by) values(sid,fid,h,a,dt,z,args->>'competition',tie_key,leg_n,who) returning * into m;
  insert into league_seasons.match_history_v2(season_id,fixture_id,actor,op,new_record) values(sid,fid,who,op,to_jsonb(m));return league_seasons.match_projection_v2(m);
 end if;
 select * into m from league_seasons.match_v2 v where v.season_id=sid and v.fixture_id=fid;
 if not found then raise exception 'Fixture not found' using errcode='22023';end if;
 -- Read relevant report only to assigned active referee, or manager.
 if op='private-report' then
  if not coalesce(mgr,false) and (who is distinct from m.referee_uid or not league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id)) then raise exception 'Permission denied' using errcode='42501';end if;
  select to_jsonb(q) into private_report from (select report_revision,home_score,away_score,home_penalties,away_penalties,goals,cards,notes,status,reason,updated_at from league_seasons.match_report_v2 v where v.season_id=sid and v.fixture_id=fid order by report_revision desc limit 1) q;
  return jsonb_build_object('match',league_seasons.match_projection_v2(m),'report',private_report)||case when mgr then jsonb_build_object('homeRoster',m.home_roster,'awayRoster',m.away_roster) else '{}'::jsonb end;
 end if;
 if op='referee-suggestions' then
  return jsonb_build_object('referees',coalesce((select jsonb_agg(jsonb_build_object('id',ref.user_id,'label',ref.label,'assignmentCount',(select count(*) from league_seasons.match_v2 v where v.season_id=sid and v.referee_uid=ref.user_id and v.status not in ('cancelled','postponed'))) order by (select count(*) from league_seasons.match_v2 q where q.season_id=sid and q.referee_uid=ref.user_id and q.status not in ('cancelled','postponed')),ref.user_id) from league_ops.referees ref where league_seasons.match_referee_v2(sid,ref.user_id,m.home_team_id,m.away_team_id) and not exists(select 1 from league_seasons.match_v2 v where v.season_id=sid and v.fixture_id<>fid and v.match_date=m.match_date and v.slot=m.slot and v.referee_uid=ref.user_id and v.status not in ('cancelled','postponed'))),'[]'));
 end if;
 expected:=(args->>'expectedRevision')::bigint;
 if expected is distinct from m.revision then raise exception 'Revision conflict' using errcode='PT409';end if;
 old_m:=to_jsonb(m);
 if op='assign' then
  ref:=(args->>'refereeUid')::uuid;
  if m.status<>'scheduled' or ref is null or not league_seasons.match_referee_v2(sid,ref,m.home_team_id,m.away_team_id) then raise exception 'Ineligible referee' using errcode='22023';end if;
  if m.referee_uid is not null and m.referee_uid<>ref and length(coalesce(why,'')) not between 5 and 500 then raise exception 'Change reason required' using errcode='22023';end if;
  if exists(select 1 from league_seasons.match_v2 v where v.season_id=sid and v.fixture_id<>fid and v.match_date=m.match_date and v.slot=m.slot and v.referee_uid=ref and v.status not in ('cancelled','postponed')) then raise exception 'Referee unavailable' using errcode='22023';end if;
  m.referee_uid:=ref;
 elsif op in ('start','live-score','submit','save-draft','correct','manager-result') then
  if not coalesce(mgr,false) and (who is distinct from m.referee_uid or not league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id)) then raise exception 'Assigned referee required' using errcode='42501';end if;
  if op='start' then
   if m.status<>'scheduled' or m.referee_uid is null or not league_seasons.match_referee_v2(sid,m.referee_uid,m.home_team_id,m.away_team_id) or m.match_date<>(now() at time zone 'Asia/Tehran')::date then raise exception 'Match not ready' using errcode='22023';end if;
   select coalesce(jsonb_agg(srp.player_id order by srp.player_id),'[]') into m.home_roster from league_seasons.season_roster srp where srp.season_id=sid and srp.team_id=m.home_team_id;
   select coalesce(jsonb_agg(srp.player_id order by srp.player_id),'[]') into m.away_roster from league_seasons.season_roster srp where srp.season_id=sid and srp.team_id=m.away_team_id;
   m.status:='in_progress';
  elsif op='live-score' then
   if m.status<>'in_progress' then raise exception 'Match not live' using errcode='22023';end if;
   home_n:=(args->>'homeScore')::integer;away_n:=(args->>'awayScore')::integer;
   if home_n is null or away_n is null or home_n not between 0 and 99 or away_n not between 0 and 99 then raise exception 'Invalid score' using errcode='22023';end if;
   m.live_home_score:=home_n;m.live_away_score:=away_n;
  else
   if op='manager-result' then
    if not coalesce(mgr,false) or m.status not in ('scheduled','in_progress','pending_review','approved') then raise exception 'Manager result not permitted' using errcode='42501';end if;
    if m.status in ('pending_review','approved') and length(coalesce(why,'')) not between 5 and 500 then raise exception 'Correction reason required' using errcode='22023';end if;
    if m.status='scheduled' then
     select coalesce(jsonb_agg(srp.player_id order by srp.player_id),'[]') into m.home_roster from league_seasons.season_roster srp where srp.season_id=sid and srp.team_id=m.home_team_id;
     select coalesce(jsonb_agg(srp.player_id order by srp.player_id),'[]') into m.away_roster from league_seasons.season_roster srp where srp.season_id=sid and srp.team_id=m.away_team_id;
    end if;
    why:=coalesce(why,'Direct official result recorded by league manager');
   end if;
   if op in ('submit','save-draft') and (who is distinct from m.referee_uid or not league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id) or m.status<>'in_progress') then raise exception 'Assigned referee and live match required' using errcode='42501';
   elsif op='correct' and (m.status<>'approved' or length(coalesce(why,'')) not between 5 and 500 or m.referee_uid is null) then raise exception 'Approved match and correction reason required' using errcode='22023';end if;
   if (op='correct' or (op='manager-result' and m.status='approved')) and m.competition='cup' and m.cup_leg=1 and exists(select 1 from league_seasons.match_v2 other_leg where other_leg.season_id=sid and other_leg.cup_tie_id=m.cup_tie_id and other_leg.cup_leg=2 and other_leg.status='approved') then raise exception 'Completed two-leg tie requires joint reviewed correction' using errcode='22023';end if;
   home_n:=(args->>'homeScore')::integer;away_n:=(args->>'awayScore')::integer;goals_n:=args->'goals';cards_n:=args->'cards';
   if home_n is null or away_n is null or home_n not between 0 and 99 or away_n not between 0 and 99 or jsonb_typeof(goals_n) is distinct from 'array' or jsonb_typeof(cards_n) is distinct from 'array' or jsonb_array_length(goals_n)>198 or jsonb_array_length(cards_n)>100 then raise exception 'Invalid report' using errcode='22023';end if;
   for g in select value from jsonb_array_elements(goals_n) loop
    if jsonb_typeof(g) is distinct from 'object' or coalesce(g->>'team','') not in ('home','away') then raise exception 'Invalid goal' using errcode='22023';end if;
    if g->>'team'='home' then hg:=hg+1;expected_team:=case when g->'ownGoal'='true' then m.away_team_id else m.home_team_id end;else ag:=ag+1;expected_team:=case when g->'ownGoal'='true' then m.home_team_id else m.away_team_id end;end if;
    player_key:=g->>'scorerId';
    if player_key is not null and not (case when expected_team=m.home_team_id then m.home_roster else m.away_roster end @> jsonb_build_array(player_key)) then raise exception 'Invalid scorer' using errcode='22023';end if;
   end loop;
   if hg<>home_n or ag<>away_n then raise exception 'Goal total mismatch' using errcode='22023';end if;
   for g in select value from jsonb_array_elements(cards_n) loop
    if jsonb_typeof(g) is distinct from 'object' or coalesce(g->>'type','') not in ('yellow','red') or not ((m.home_roster||m.away_roster) @> jsonb_build_array(g->>'playerId')) then raise exception 'Invalid card' using errcode='22023';end if;
   end loop;
   hp:=(args->>'homePenalties')::integer;ap:=(args->>'awayPenalties')::integer;
   if hp is not null or ap is not null then
    select rules->'cupFormat' into cup_policy from league_seasons.season_registry where season_id=sid;
    if m.competition<>'cup' or hp is null or ap is null or hp not between 0 and 99 or ap not between 0 and 99 or hp=ap or cup_policy->>'penaltyPolicy' is distinct from 'allowed' or m.cup_leg is distinct from (cup_policy->>'legs')::integer then raise exception 'Invalid penalties' using errcode='22023';end if;
    if m.cup_leg=2 then
     select * into first_leg from league_seasons.match_v2 v where v.season_id=sid and v.cup_tie_id=m.cup_tie_id and v.cup_leg=1;
     if not found or first_leg.status<>'approved' or home_n+first_leg.away_score<>away_n+first_leg.home_score then raise exception 'Aggregate not tied' using errcode='22023';end if;
    elsif home_n<>away_n then raise exception 'Score not tied' using errcode='22023';end if;
   end if;
   -- Store only allowed event fields (arbitrary client event properties are dropped).
   select coalesce(jsonb_agg(jsonb_build_object('team',ev.value->>'team','scorerId',ev.value->>'scorerId','ownGoal',coalesce(ev.value->'ownGoal'='true',false))),'[]') into goals_n from jsonb_array_elements(goals_n) ev;
   select coalesce(jsonb_agg(jsonb_build_object('type',ev.value->>'type','playerId',ev.value->>'playerId')),'[]') into cards_n from jsonb_array_elements(cards_n) ev;
   if op='manager-result' and m.status='pending_review' then
    update league_seasons.match_report_v2 v set status='changes-requested',reason=why,reviewed_by=who,updated_at=now() where v.season_id=sid and v.fixture_id=fid and v.status='submitted';
   end if;
   insert into league_seasons.match_report_v2(season_id,fixture_id,report_revision,referee_uid,home_score,away_score,home_penalties,away_penalties,goals,cards,notes,status,reason,reviewed_by) values(sid,fid,m.revision+1,m.referee_uid,home_n,away_n,hp,ap,goals_n,cards_n,coalesce(args->>'notes',''),case when op in ('correct','manager-result') then 'approved' when op='save-draft' then 'draft' else 'submitted' end,case when op in ('correct','manager-result') then why end,case when op in ('correct','manager-result') then who end);
   if op in ('correct','manager-result') then m.status:='approved';m.home_score:=home_n;m.away_score:=away_n;m.home_penalties:=hp;m.away_penalties:=ap;
   elsif op='submit' then m.status:='pending_review';end if;
   m.live_home_score:=null;m.live_away_score:=null;
  end if;
 elsif op='review' then
  if m.status<>'pending_review' or length(coalesce(why,'')) not between 5 and 500 or coalesce(args->>'decision','') not in ('approved','rejected','changes-requested') then raise exception 'Invalid review' using errcode='22023';end if;
  select * into r from league_seasons.match_report_v2 v where v.season_id=sid and v.fixture_id=fid and v.status='submitted' order by report_revision desc limit 1 for update;
  if not found or r.referee_uid is distinct from m.referee_uid then raise exception 'Report stale' using errcode='PT409';end if;
  if args->>'decision'='approved' and r.home_penalties is not null and m.cup_leg=2 then
   select * into first_leg from league_seasons.match_v2 v where v.season_id=sid and v.cup_tie_id=m.cup_tie_id and v.cup_leg=1;
   if not found or first_leg.status<>'approved' or r.home_score+first_leg.away_score<>r.away_score+first_leg.home_score then raise exception 'Aggregate changed before approval' using errcode='PT409';end if;
  end if;
  update league_seasons.match_report_v2 v set status=args->>'decision',reason=why,reviewed_by=who,updated_at=now() where v.season_id=sid and v.fixture_id=fid and v.report_revision=r.report_revision;
  if args->>'decision'='approved' then m.status:='approved';m.home_score:=r.home_score;m.away_score:=r.away_score;m.home_penalties:=r.home_penalties;m.away_penalties:=r.away_penalties;else m.status:='in_progress';end if;
 elsif op in ('postpone','cancel','reschedule') then
  if length(coalesce(why,'')) not between 5 and 500 then raise exception 'Reason required' using errcode='22023';end if;
  if op='postpone' and m.status in ('scheduled','in_progress') then m.status:='postponed';m.live_home_score:=null;m.live_away_score:=null;
  elsif op='cancel' and m.status in ('scheduled','postponed') then m.status:='cancelled';m.live_home_score:=null;m.live_away_score:=null;
  elsif op='reschedule' and m.status='postponed' then
   dt:=(args->>'date')::date;z:=(args->>'slot')::integer;
   if dt is null or z is null or z not between 2 and 5 then raise exception 'Invalid schedule' using errcode='22023';end if;
   perform league_seasons.match_schedule_guard_v2(sid,fid,m.home_team_id,m.away_team_id,dt,z);
   if m.competition='cup' then
    if exists(select 1 from league_seasons.match_v2 v where v.season_id=sid and v.cup_tie_id=m.cup_tie_id and v.cup_leg<>m.cup_leg and ((m.cup_leg=2 and (v.match_date,v.slot)>=(dt,z)) or (m.cup_leg=1 and (v.match_date,v.slot)<=(dt,z)))) then raise exception 'Invalid cup leg order' using errcode='22023';end if;
   end if;
   m.match_date:=dt;m.slot:=z;m.status:='scheduled';m.referee_uid:=null;
  else raise exception 'Invalid transition' using errcode='22023';end if;
 else raise exception 'Unknown operation' using errcode='22023';end if;
 update league_seasons.match_v2 v set status=m.status,match_date=m.match_date,slot=m.slot,referee_uid=m.referee_uid,home_roster=m.home_roster,away_roster=m.away_roster,home_score=m.home_score,away_score=m.away_score,home_penalties=m.home_penalties,away_penalties=m.away_penalties,live_home_score=m.live_home_score,live_away_score=m.live_away_score,revision=v.revision+1,updated_by=who,updated_at=now() where v.season_id=sid and v.fixture_id=fid returning * into m;
 insert into league_seasons.match_history_v2(season_id,fixture_id,actor,op,reason,old_record,new_record) values(sid,fid,who,op,why,old_m,to_jsonb(m));
 return league_seasons.match_projection_v2(m);
end $function$
;
CREATE OR REPLACE FUNCTION public.league_match_stats_v2_action(op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare who uuid:=league_player_v1.active_uid();result jsonb; m league_seasons.match_v2%rowtype;r league_seasons.match_report_v2%rowtype;sid text:=args->>'seasonId';fid text:=args->>'id';
begin
 if who is null or who is distinct from auth.uid() or not coalesce(league_seasons.is_admin(),false) then raise exception 'Verified manager required' using errcode='42501';end if;
 if op not in ('correct','review','manager-result') or (op='review' and args->>'decision'<>'approved') or not(args?'matchStats') then raise exception 'Official result stats required' using errcode='22023';end if;
 result:=public.league_match_v2_action(op,args-'matchStats');
 select * into m from league_seasons.match_v2 x where x.season_id=sid and x.fixture_id=fid;
 if m.status<>'approved' then raise exception 'Official result required' using errcode='22023';end if;
 select * into r from league_seasons.match_report_v2 x where x.season_id=sid and x.fixture_id=fid and x.status='approved' order by x.report_revision desc limit 1 for update;
 if not found then raise exception 'Approved report missing' using errcode='22023';end if;
 perform league_seasons.validate_match_stats_v3(args->'matchStats',r.goals,m.home_roster,m.away_roster,m.home_team_id,m.away_team_id);
 update league_seasons.match_report_v2 x set match_stats=args->'matchStats',cards=case when args->'matchStats'?'cards' then coalesce((select jsonb_agg(event) from (select jsonb_build_object('playerId',c->>'playerId','type','yellow') event from jsonb_array_elements(args#>'{matchStats,cards}') c cross join lateral generate_series(1,(c->>'yellow')::int) union all select jsonb_build_object('playerId',c->>'playerId','type','red') from jsonb_array_elements(args#>'{matchStats,cards}') c where c->'red'='true') events),'[]') else x.cards end where x.season_id=sid and x.fixture_id=fid and x.report_revision=r.report_revision;
 return result;
end $function$
;

-- A verified manager result with an unassigned referee still supplies player performance evidence.
CREATE OR REPLACE FUNCTION league_monthly.official_fixture_input(sid text)
 RETURNS TABLE(fixture_id text, revision bigint, item jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 select m.fixture_id,m.revision,jsonb_build_object(
 'fixtureId',m.fixture_id,'seasonId',m.season_id,'date',m.match_date,'revision',m.revision,'official',true,'status',m.status,
 'homeTeamId',m.home_team_id,'awayTeamId',m.away_team_id,'homeScore',m.home_score,'awayScore',m.away_score,'refereeId',m.referee_uid,
 'assignmentVerified',m.referee_uid is not null,
 'participantCoverage',coalesce(r.match_stats#>'{completeness,participants}'='true'::jsonb,false),
 'findingCoverage',m.referee_uid is not null,
 'participants',coalesce(part.items,'[]'::jsonb),
 'findings',coalesce(fault.items,'[]'::jsonb),
 -- Include content fingerprint of authoritative approved report and independently changing fault set.
 'evidenceRevision',md5(coalesce(r.report_revision::text,'')||coalesce(r.match_stats::text,'')||coalesce(r.goals::text,'')||coalesce(r.cards::text,'')||coalesce(fault.items::text,'')))
 from league_seasons.match_v2 m
 left join lateral (select rr.report_revision,rr.goals,rr.cards,rr.match_stats from league_seasons.match_report_v2 rr
 where rr.season_id=m.season_id and rr.fixture_id=m.fixture_id and rr.status='approved' and rr.reviewed_by is not null
 and rr.home_score=m.home_score and rr.away_score=m.away_score and rr.referee_uid is not distinct from m.referee_uid order by rr.report_revision desc limit 1) r on true
 left join lateral (
 select coalesce(jsonb_agg(jsonb_build_object('playerId',p->>'playerId','teamId',p->>'teamId','role',p->>'role','minutes',p->'minutes','verifiedAppearance',true,
 'metrics',jsonb_build_object(
 'goals',(select count(*) from jsonb_array_elements(coalesce(r.goals,'[]')) g where g->>'scorerId'=p->>'playerId' and coalesce(g->'ownGoal'='true',false)=false),
 'assists',(select count(*) from jsonb_array_elements(coalesce(r.match_stats->'assists','[]')) a where a->>'playerId'=p->>'playerId'),
 'bestDefender',case when r.match_stats->>'bestDefenderId'=p->>'playerId' then 1 else 0 end,
 'bestGoalkeeper',case when r.match_stats->>'bestGoalkeeperId'=p->>'playerId' then 1 else 0 end,
 'bestPlayer',case when r.match_stats->>'bestPlayerId'=p->>'playerId' then 1 else 0 end),
 'coverage',jsonb_build_object('goals',coalesce(r.match_stats#>'{completeness,goals}'='true',false),'assists',coalesce(r.match_stats#>'{completeness,assists}'='true',false),
 'bestPlayer',coalesce(r.match_stats#>'{completeness,awards}'='true',false),'bestDefender',coalesce(r.match_stats#>'{completeness,awards}'='true',false),'bestGoalkeeper',coalesce(r.match_stats#>'{completeness,awards}'='true',false)),
 'discipline',jsonb_build_object('coverage',coalesce(r.match_stats#>'{completeness,cards}'='true',false),'ordinaryYellows',coalesce((select case when c->>'yellow'='2' then 0 else (c->>'yellow')::int end from jsonb_array_elements(coalesce(r.match_stats->'cards','[]')) c where c->>'playerId'=p->>'playerId' limit 1),0),
 'dismissals',coalesce((select case when c->>'yellow'='2' or c->'red'='true' then 1 else 0 end from jsonb_array_elements(coalesce(r.match_stats->'cards','[]')) c where c->>'playerId'=p->>'playerId' limit 1),0))) order by p->>'playerId'),'[]'::jsonb) items
 from jsonb_array_elements(coalesce(r.match_stats->'participants','[]')) p
 where p->>'teamId' in (m.home_team_id,m.away_team_id)
 ) part on true
 left join lateral (
 select coalesce(jsonb_agg(jsonb_build_object('findingId',z.incident_id::text,'incidentId',z.incident_id::text,'revision',z.revision,'seasonId',m.season_id,'fixtureId',m.fixture_id,'refereeId',m.referee_uid,'status','approved','managerUpheld',true,'faultConfirmed',true) order by z.incident_id),'[]') items
 from (select f.incident_id,max(f.revision) revision from league_season2_accounts.referee_fault_findings f join league_seasons.match_appeal_v2 a on a.id=f.appeal_id and a.season_id=f.season_id and a.fixture_id=f.fixture_id and a.status='approved' and a.revision=f.revision
 where f.source='normalized' and f.season_id=m.season_id and f.fixture_id=m.fixture_id and f.referee_uid=m.referee_uid and f.incident_id is not null group by f.incident_id) z
 ) fault on true
 where m.season_id=sid and m.status='approved'
$function$
;
